import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MAX_GENERATIONS_PER_ROOM = 5
const COOLDOWN_SECONDS = 10
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500'

const MOOD_LABELS: Record<string, string> = {
  'make-me-laugh': 'Make me laugh',
  'mind-bending-twist': 'Mind-bending twist',
  'pure-action': 'Pure action',
  'chill-and-easy': 'Chill & easy',
  'edge-of-my-seat': 'Edge of my seat',
  emotional: 'Emotional',
}

const VETO_GENRE_RULES: Array<{ patterns: RegExp[]; genres: string[] }> = [
  {
    patterns: [/\bhorror\b/i, /\bscary\b/i, /\bslasher\b/i, /\bgore\b/i, /\bzombie\b/i],
    genres: ['Horror'],
  },
  {
    patterns: [/\bthriller\b/i, /\bsuspense\b/i],
    genres: ['Thriller'],
  },
  {
    patterns: [/\brom-?com\b/i],
    genres: ['Romance', 'Comedy'],
  },
  {
    patterns: [/\bromance\b/i, /\bromantic\b/i],
    genres: ['Romance'],
  },
  {
    patterns: [/\bcomedy\b/i, /\bcomedies\b/i],
    genres: ['Comedy'],
  },
  {
    patterns: [/\bsci-?fi\b/i, /\bscience fiction\b/i],
    genres: ['Science Fiction'],
  },
  {
    patterns: [/\banimation\b/i, /\banimated\b/i, /\bcartoon\b/i, /\banime\b/i],
    genres: ['Animation'],
  },
  {
    patterns: [/\bdocumentary\b/i, /\bdocumentaries\b/i, /\bdocs?\b/i],
    genres: ['Documentary'],
  },
  {
    patterns: [/\baction\b/i],
    genres: ['Action'],
  },
  {
    patterns: [/\bdrama\b/i],
    genres: ['Drama'],
  },
  {
    patterns: [/\bfantasy\b/i],
    genres: ['Fantasy'],
  },
  {
    patterns: [/\bmystery\b/i],
    genres: ['Mystery'],
  },
  {
    patterns: [/\bcrime\b/i],
    genres: ['Crime'],
  },
  {
    patterns: [/\bmusical\b/i, /\bmusic\b/i],
    genres: ['Music'],
  },
  {
    patterns: [/\bwar\b/i],
    genres: ['War'],
  },
  {
    patterns: [/\bwestern\b/i],
    genres: ['Western'],
  },
  {
    patterns: [/\bfamily\b/i, /\bkids\b/i],
    genres: ['Family'],
  },
]

interface RoomRecord {
  id: string
  code: string
  group_vibe: string
  host_id: string
  status: 'lobby' | 'revealed' | 'closed'
  expires_at: string
  recommendation_generation: number
  revealed_at: string | null
}

interface ParticipantRecord {
  id: string
  room_id: string
  user_id: string
  nickname: string
  is_host: boolean
  mood_tags: string[]
  craving: string
  veto: string
  locked_at: string | null
}

interface PreviousRecommendationRecord {
  tmdb_id: number
  title: string
}

interface GeminiCandidate {
  title: string
  releaseYear: number
  matchScore: number
  whyItFits: string
}

interface TmdbSearchResult {
  id: number
  title: string
  original_title?: string
  release_date?: string
  popularity?: number
}

interface TmdbDetailsResult {
  id: number
  title: string
  original_title?: string
  release_date?: string
  poster_path?: string | null
  vote_average?: number
  runtime?: number | null
  genres?: Array<{ id: number; name: string }>
}

interface VerifiedCandidate {
  tmdb_id: number
  title: string
  release_year: number
  poster_url: string | null
  rating: number | null
  runtime_minutes: number | null
  genres: string[]
  match_score: number
  why_it_fits: string
}

interface StoredGeneration {
  generation: number
  revealedAt: string
  recommendations: Record<string, unknown>[]
}

interface ParsedVetoFilters {
  excludedGenres: Set<string>
  maxRuntimeMinutes: number | null
  minReleaseYear: number | null
  maxReleaseYear: number | null
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  })
}

function errorResponse(
  status: number,
  error: string,
  message: string,
  extra?: Record<string, unknown>,
): Response {
  return jsonResponse(status, { error, message, ...extra })
}

function isStoredGeneration(value: unknown): value is StoredGeneration {
  if (!value || typeof value !== 'object') return false
  const result = value as Record<string, unknown>
  return (
    typeof result.generation === 'number' &&
    typeof result.revealedAt === 'string' &&
    Array.isArray(result.recommendations) &&
    result.recommendations.every(
      (recommendation) =>
        Boolean(recommendation) && typeof recommendation === 'object',
    )
  )
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isConfidentTitleMatch(
  candidateTitle: string,
  tmdbTitle: string,
  tmdbOriginalTitle?: string,
): boolean {
  const target = normalizeTitle(candidateTitle)
  if (!target) return false

  const candidates = [tmdbTitle, tmdbOriginalTitle ?? '']
    .map(normalizeTitle)
    .filter(Boolean)

  for (const actual of candidates) {
    if (actual === target) return true
    const targetNoArticle = target.replace(/^the\s+/, '')
    const actualNoArticle = actual.replace(/^the\s+/, '')
    if (actualNoArticle === targetNoArticle) return true

    const targetTokens = new Set(targetNoArticle.split(' ').filter(Boolean))
    const actualTokens = new Set(actualNoArticle.split(' ').filter(Boolean))
    if (targetTokens.size >= 2 && actualTokens.size >= 2) {
      let overlap = 0
      for (const token of targetTokens) {
        if (actualTokens.has(token)) overlap += 1
      }
      const ratio = overlap / Math.max(targetTokens.size, actualTokens.size)
      if (ratio >= 0.8) return true
    }
  }

  return false
}

function parseReleaseYear(releaseDate?: string): number | null {
  if (!releaseDate || releaseDate.length < 4) return null
  const year = Number.parseInt(releaseDate.slice(0, 4), 10)
  return Number.isFinite(year) ? year : null
}

function parseVetoFilters(vetoes: string[]): ParsedVetoFilters {
  const excludedGenres = new Set<string>()
  let maxRuntimeMinutes: number | null = null
  let minReleaseYear: number | null = null
  let maxReleaseYear: number | null = null

  for (const rawVeto of vetoes) {
    const veto = rawVeto.trim()
    if (!veto) continue

    for (const rule of VETO_GENRE_RULES) {
      if (rule.patterns.some((pattern) => pattern.test(veto))) {
        for (const genre of rule.genres) {
          excludedGenres.add(genre.toLowerCase())
        }
      }
    }

    // Parse runtime limits like "nothing over 2h 15m", "under 2 hours", "max 110 min", "< 1.5h"
    const hmMatch = veto.match(
      /(?:over|under|max|below|less than|<|<=|longer than|shorter than|at most|not over)?\s*(\d+)\s*(?:h|hr|hrs|hour|hours)\s*(?:(\d{1,2})\s*(?:m|min|mins|minutes?)?)?/i,
    )
    if (hmMatch) {
      const hours = Number.parseInt(hmMatch[1], 10)
      const mins = hmMatch[2] ? Number.parseInt(hmMatch[2], 10) : 0
      if (Number.isFinite(hours) && hours >= 1 && hours <= 6) {
        const total = hours * 60 + (Number.isFinite(mins) ? mins : 0)
        maxRuntimeMinutes =
          maxRuntimeMinutes === null ? total : Math.min(maxRuntimeMinutes, total)
      }
    } else {
      const decimalHoursMatch = veto.match(
        /(?:over|under|max|below|less than|<|<=|longer than|at most)?\s*(\d+\.\d+)\s*(?:h|hr|hrs|hour|hours)/i,
      )
      if (decimalHoursMatch) {
        const total = Math.round(Number.parseFloat(decimalHoursMatch[1]) * 60)
        if (Number.isFinite(total) && total >= 30 && total <= 360) {
          maxRuntimeMinutes =
            maxRuntimeMinutes === null ? total : Math.min(maxRuntimeMinutes, total)
        }
      } else {
        const minsOnlyMatch = veto.match(
          /(?:over|under|max|below|less than|<|<=|longer than|at most)\s*(\d{2,3})\s*(?:m|min|mins|minutes?)\b/i,
        )
        if (minsOnlyMatch) {
          const total = Number.parseInt(minsOnlyMatch[1], 10)
          if (Number.isFinite(total) && total >= 30 && total <= 360) {
            maxRuntimeMinutes =
              maxRuntimeMinutes === null ? total : Math.min(maxRuntimeMinutes, total)
          }
        }
      }
    }

    // Parse release year cutoffs like "nothing before 2000", "no movies from before 1995"
    const beforeYearMatch = veto.match(
      /(?:before|older than|pre-?)\s*((?:19|20)\d{2})\b/i,
    )
    if (beforeYearMatch) {
      const yr = Number.parseInt(beforeYearMatch[1], 10)
      if (Number.isFinite(yr)) {
        minReleaseYear = minReleaseYear === null ? yr : Math.max(minReleaseYear, yr)
      }
    }

    const afterYearMatch = veto.match(
      /(?:after|newer than)\s*((?:19|20)\d{2})\b/i,
    )
    if (afterYearMatch) {
      const yr = Number.parseInt(afterYearMatch[1], 10)
      if (Number.isFinite(yr)) {
        maxReleaseYear = maxReleaseYear === null ? yr : Math.min(maxReleaseYear, yr)
      }
    }
  }

  return {
    excludedGenres,
    maxRuntimeMinutes,
    minReleaseYear,
    maxReleaseYear,
  }
}

async function callGeminiCandidates(params: {
  apiKey: string
  model: string
  groupVibe: string
  participants: ParticipantRecord[]
  excludedTitles: string[]
}): Promise<{ ok: true; candidates: GeminiCandidate[] } | { ok: false; status: number; code: string; message: string }> {
  const participantSummary = params.participants.map((p) => {
    const moods = (p.mood_tags ?? []).map((id) => MOOD_LABELS[id] ?? id)
    return {
      moods,
      craving: p.craving?.trim() || 'none',
      veto: p.veto?.trim() || 'none',
    }
  })

  const excludedBlock =
    params.excludedTitles.length > 0
      ? `\nPreviously recommended titles to STRICTLY EXCLUDE (do not repeat any of these): ${params.excludedTitles.join(', ')}.`
      : ''

  const prompt = `You are WeFlix, an expert film curator helping a group agree on one great movie tonight.

Room group vibe: ${params.groupVibe}
Locked participant inputs:
${JSON.stringify(participantSummary, null, 2)}
${excludedBlock}

Return exactly 8 real, widely released feature films as structured JSON.
Rules:
1. Every veto from every participant is a HARD EXCLUSION for the entire group. Never pick a movie that violates any veto (genre, runtime limit, tone, era, etc.).
2. Balance every participant's moods and cravings, tailored to the group vibe (${params.groupVibe}).
3. Only suggest real, verifiable feature films with their accurate original theatrical title and release year.
4. matchScore must be an integer 0-100 reflecting how well the movie satisfies the whole group.
5. whyItFits must be <= 220 characters, reference the group's actual moods and cravings, and confirm vetoes are respected without inventing plot facts.`

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(params.model)}:generateContent`

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': params.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            required: ['candidates'],
            properties: {
              candidates: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  required: ['title', 'releaseYear', 'matchScore', 'whyItFits'],
                  properties: {
                    title: { type: 'STRING' },
                    releaseYear: { type: 'INTEGER' },
                    matchScore: { type: 'INTEGER' },
                    whyItFits: { type: 'STRING' },
                  },
                },
              },
            },
          },
        },
      }),
    })
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'AI_UNAVAILABLE',
      message: 'Could not reach the recommendation engine. Please try again.',
    }
  }

  if (response.status === 429) {
    return {
      ok: false,
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'Movie recommendation quota is temporarily busy. Please wait a moment and retry.',
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      status: 502,
      code: 'AI_UNAVAILABLE',
      message: 'The recommendation engine could not generate picks right now. Please retry.',
    }
  }

  try {
    const payload = await response.json()
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return {
        ok: false,
        status: 502,
        code: 'AI_INVALID_RESPONSE',
        message: 'Received an unexpected response from the recommendation engine. Please retry.',
      }
    }

    const parsed = JSON.parse(rawText) as { candidates?: unknown[] }
    if (!Array.isArray(parsed.candidates) || parsed.candidates.length !== 8) {
      return {
        ok: false,
        status: 502,
        code: 'AI_INVALID_RESPONSE',
        message: 'The recommendation engine returned an invalid candidate list. Please retry.',
      }
    }

    const candidates: GeminiCandidate[] = []
    for (const item of parsed.candidates) {
      if (!item || typeof item !== 'object') {
        return {
          ok: false,
          status: 502,
          code: 'AI_INVALID_RESPONSE',
          message: 'The recommendation engine returned an invalid candidate. Please retry.',
        }
      }

      const candidate = item as Record<string, unknown>
      if (
        typeof candidate.title !== 'string' ||
        !candidate.title.trim() ||
        typeof candidate.releaseYear !== 'number' ||
        !Number.isInteger(candidate.releaseYear) ||
        typeof candidate.matchScore !== 'number' ||
        !Number.isInteger(candidate.matchScore) ||
        candidate.matchScore < 0 ||
        candidate.matchScore > 100 ||
        typeof candidate.whyItFits !== 'string'
      ) {
        return {
          ok: false,
          status: 502,
          code: 'AI_INVALID_RESPONSE',
          message: 'The recommendation engine returned invalid movie details. Please retry.',
        }
      }

      candidates.push({
        title: candidate.title.trim(),
        releaseYear: candidate.releaseYear,
        matchScore: candidate.matchScore,
        whyItFits: candidate.whyItFits.trim().slice(0, 240),
      })
    }

    return { ok: true, candidates }
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'AI_INVALID_RESPONSE',
      message: 'Could not parse recommendation candidates. Please retry.',
    }
  }
}

async function verifyCandidateOnTmdb(params: {
  candidate: GeminiCandidate
  tmdbToken: string
}): Promise<TmdbDetailsResult | null> {
  const headers = {
    Authorization: `Bearer ${params.tmdbToken}`,
    Accept: 'application/json',
  }

  const runSearch = async (includeYear: boolean): Promise<TmdbSearchResult[]> => {
    const url = new URL('https://api.themoviedb.org/3/search/movie')
    url.searchParams.set('query', params.candidate.title)
    url.searchParams.set('include_adult', 'false')
    url.searchParams.set('language', 'en-US')
    if (includeYear && params.candidate.releaseYear > 1880) {
      url.searchParams.set('year', String(params.candidate.releaseYear))
    }

    const res = await fetch(url.toString(), { headers })
    if (!res.ok) return []
    const json = (await res.json()) as { results?: TmdbSearchResult[] }
    return Array.isArray(json.results) ? json.results : []
  }

  let results = await runSearch(true)
  if (results.length === 0) {
    results = await runSearch(false)
  }

  const matched = results.find((item) => {
    const year = parseReleaseYear(item.release_date)
    if (!year) return false
    const yearMatches =
      params.candidate.releaseYear > 1880
        ? year === params.candidate.releaseYear
        : true
    return (
      yearMatches &&
      isConfidentTitleMatch(
        params.candidate.title,
        item.title,
        item.original_title,
      )
    )
  })

  if (!matched) return null

  const detailsRes = await fetch(
    `https://api.themoviedb.org/3/movie/${matched.id}?language=en-US`,
    { headers },
  )
  if (!detailsRes.ok) return null
  const details = (await detailsRes.json()) as TmdbDetailsResult
  if (
    details.id !== matched.id ||
    !isConfidentTitleMatch(
      params.candidate.title,
      details.title,
      details.original_title,
    ) ||
    parseReleaseYear(details.release_date) !==
      params.candidate.releaseYear
  ) {
    return null
  }
  return details
}

function passesVetoFilters(
  details: TmdbDetailsResult,
  filters: ParsedVetoFilters,
): boolean {
  const releaseYear = parseReleaseYear(details.release_date)
  if (!releaseYear) return false

  if (filters.minReleaseYear !== null && releaseYear < filters.minReleaseYear) {
    return false
  }
  if (filters.maxReleaseYear !== null && releaseYear > filters.maxReleaseYear) {
    return false
  }

  if (filters.maxRuntimeMinutes !== null) {
    const runtime = typeof details.runtime === 'number' ? details.runtime : null
    if (!runtime || runtime <= 0 || runtime > filters.maxRuntimeMinutes) {
      return false
    }
  }

  if (filters.excludedGenres.size > 0) {
    const movieGenres = (details.genres ?? []).map((g) => g.name.toLowerCase())
    if (movieGenres.some((genre) => filters.excludedGenres.has(genre))) {
      return false
    }
  }

  return true
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  if (req.method !== 'POST') {
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Use POST for recommendations.')
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim() ?? ''
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ?? ''
  const tmdbToken = Deno.env.get('TMDB_READ_ACCESS_TOKEN')?.trim() ?? ''
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? ''
  const geminiModel = Deno.env.get('GEMINI_MODEL')?.trim() ?? ''

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    !tmdbToken ||
    !geminiApiKey ||
    !geminiModel
  ) {
    return errorResponse(
      500,
      'CONFIG_MISSING',
      'Movie recommendation secrets are not configured on the server yet.',
    )
  }

  const authHeader = req.headers.get('Authorization') ?? ''
  const jwt = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : ''
  if (!jwt) {
    return errorResponse(
      401,
      'UNAUTHORIZED',
      'Missing guest session token. Please refresh and try again.',
    )
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: userData, error: userError } = await admin.auth.getUser(jwt)
  if (userError || !userData.user) {
    return errorResponse(
      401,
      'UNAUTHORIZED',
      'Your guest session expired. Please refresh and try again.',
    )
  }
  if (userData.user.is_anonymous !== true) {
    return errorResponse(
      403,
      'ANONYMOUS_SESSION_REQUIRED',
      'Use a guest session to reveal movies in this room.',
    )
  }

  let body: { roomId?: unknown; regenerate?: unknown }
  try {
    body = (await req.json()) as { roomId?: unknown; regenerate?: unknown }
  } catch {
    return errorResponse(400, 'INVALID_REQUEST', 'Invalid JSON request body.')
  }

  const roomId = typeof body.roomId === 'string' ? body.roomId.trim() : ''
  if (body.regenerate !== undefined && typeof body.regenerate !== 'boolean') {
    return errorResponse(
      400,
      'INVALID_REQUEST',
      'regenerate must be a boolean when provided.',
    )
  }
  const regenerate = body.regenerate === true
  if (!roomId) {
    return errorResponse(400, 'INVALID_REQUEST', 'roomId is required.')
  }

  const { data: room, error: roomError } = await admin
    .from('rooms')
    .select(
      'id, code, group_vibe, host_id, status, expires_at, recommendation_generation, revealed_at',
    )
    .eq('id', roomId)
    .maybeSingle<RoomRecord>()

  if (roomError) {
    return errorResponse(
      500,
      'DB_ERROR',
      'Could not load the room right now. Please try again.',
    )
  }
  if (!room) {
    return errorResponse(404, 'ROOM_NOT_FOUND', 'We could not find that room.')
  }
  if (room.status === 'closed' || Date.parse(room.expires_at) <= Date.now()) {
    return errorResponse(
      410,
      'ROOM_EXPIRED',
      'This room has expired or closed. Start a fresh room to pick movies.',
    )
  }

  const { data: participants, error: partError } = await admin
    .from('participants')
    .select(
      'id, room_id, user_id, nickname, is_host, mood_tags, craving, veto, locked_at',
    )
    .eq('room_id', roomId)
    .order('joined_at', { ascending: true })
    .returns<ParticipantRecord[]>()

  if (partError || !participants) {
    return errorResponse(
      500,
      'DB_ERROR',
      'Could not load room participants. Please try again.',
    )
  }

  const caller = participants.find((p) => p.user_id === userData.user.id)
  if (!caller) {
    return errorResponse(
      403,
      'NOT_ROOM_MEMBER',
      'You are not a participant in this room.',
    )
  }

  if (room.host_id !== userData.user.id || !caller.is_host) {
    return errorResponse(
      403,
      'HOST_ONLY',
      'Only the room host can reveal or regenerate movies.',
    )
  }

  const allLocked =
    participants.length > 0 && participants.every((p) => p.locked_at !== null)
  if (!allLocked) {
    return errorResponse(
      409,
      'NOT_ALL_LOCKED',
      'Everyone in the room needs to lock in their vibe first.',
    )
  }

  // Idempotent return if reveal was already completed and regenerate wasn't requested
  if (!regenerate && room.status === 'revealed' && room.recommendation_generation > 0) {
    const { data: existingRows } = await admin
      .from('recommendations')
      .select('*')
      .eq('room_id', roomId)
      .eq('generation', room.recommendation_generation)
      .order('rank', { ascending: true })

    if (existingRows && existingRows.length > 0) {
      return jsonResponse(200, {
        generation: room.recommendation_generation,
        revealedAt: room.revealed_at,
        recommendations: existingRows,
      })
    }
  }

  if (room.recommendation_generation >= MAX_GENERATIONS_PER_ROOM) {
    return errorResponse(
      429,
      'GENERATION_LIMIT_REACHED',
      `You've reached the limit of ${MAX_GENERATIONS_PER_ROOM} movie reveals for this room.`,
    )
  }

  if (room.recommendation_generation > 0 && room.revealed_at) {
    const elapsedSeconds = Math.floor(
      (Date.now() - Date.parse(room.revealed_at)) / 1000,
    )
    if (elapsedSeconds >= 0 && elapsedSeconds < COOLDOWN_SECONDS) {
      const retryAfterSeconds = COOLDOWN_SECONDS - elapsedSeconds
      return errorResponse(
        429,
        'COOLDOWN_ACTIVE',
        `Wait ${retryAfterSeconds}s before regenerating another batch.`,
        { retryAfterSeconds },
      )
    }
  }

  const { data: previousRecs } = await admin
    .from('recommendations')
    .select('tmdb_id, title')
    .eq('room_id', roomId)
    .returns<PreviousRecommendationRecord[]>()

  const previousTmdbIds = new Set((previousRecs ?? []).map((r) => r.tmdb_id))
  const previousTitles = (previousRecs ?? []).map((r) => r.title)
  const previousNormalizedTitles = new Set(previousTitles.map(normalizeTitle))

  const aiResult = await callGeminiCandidates({
    apiKey: geminiApiKey,
    model: geminiModel,
    groupVibe: room.group_vibe,
    participants,
    excludedTitles: regenerate || room.recommendation_generation > 0 ? previousTitles : [],
  })

  if (!aiResult.ok) {
    return errorResponse(aiResult.status, aiResult.code, aiResult.message)
  }

  const vetoFilters = parseVetoFilters(participants.map((p) => p.veto ?? ''))

  const verifiedResults = await Promise.all(
    aiResult.candidates.map(async (candidate) => {
      try {
        const details = await verifyCandidateOnTmdb({
          candidate,
          tmdbToken,
        })
        return { candidate, details }
      } catch {
        return { candidate, details: null }
      }
    }),
  )

  const seenTmdbIds = new Set<number>()
  const verifiedPool: VerifiedCandidate[] = []

  for (const { candidate, details } of verifiedResults) {
    if (!details) continue
    if (seenTmdbIds.has(details.id)) continue
    if (previousTmdbIds.has(details.id)) continue
    if (previousNormalizedTitles.has(normalizeTitle(details.title))) continue
    if (!passesVetoFilters(details, vetoFilters)) continue

    const releaseYear = parseReleaseYear(details.release_date)
    if (!releaseYear) continue

    seenTmdbIds.add(details.id)
    verifiedPool.push({
      tmdb_id: details.id,
      title: details.title,
      release_year: releaseYear,
      poster_url: details.poster_path
        ? `${TMDB_IMAGE_BASE}${details.poster_path}`
        : null,
      rating:
        typeof details.vote_average === 'number' && details.vote_average > 0
          ? Math.round(details.vote_average * 10) / 10
          : null,
      runtime_minutes:
        typeof details.runtime === 'number' && details.runtime > 0
          ? details.runtime
          : null,
      genres: (details.genres ?? [])
        .map((g) => g.name)
        .filter(Boolean)
        .slice(0, 3),
      match_score: candidate.matchScore,
      why_it_fits:
        candidate.whyItFits ||
        'Fits your group mood and respects every veto.',
    })
  }

  verifiedPool.sort((a, b) => b.match_score - a.match_score)
  const top3 = verifiedPool.slice(0, 3)

  if (top3.length < 3) {
    return errorResponse(
      422,
      'INSUFFICIENT_VERIFIED_MATCHES',
      'Could not verify 3 real movies matching all your vetoes. Tap retry or soften a dealbreaker.',
    )
  }

  const nextGeneration = (room.recommendation_generation ?? 0) + 1
  const recommendationsToStore = top3.map((movie, index) => ({
    rank: index + 1,
    tmdb_id: movie.tmdb_id,
    title: movie.title,
    release_year: movie.release_year,
    poster_url: movie.poster_url,
    rating: movie.rating,
    runtime_minutes: movie.runtime_minutes,
    genres: movie.genres,
    match_score: movie.match_score,
    why_it_fits: movie.why_it_fits,
  }))

  const { data: storedGeneration, error: storeError } = await admin.rpc(
    'store_recommendation_generation',
    {
      p_room_id: roomId,
      p_expected_generation: room.recommendation_generation ?? 0,
      p_recommendations: recommendationsToStore,
    },
  )

  if (storeError) {
    const message = storeError.message.toUpperCase()
    if (message.includes('GENERATION_LIMIT_REACHED')) {
      return errorResponse(
        429,
        'GENERATION_LIMIT_REACHED',
        `You've reached the limit of ${MAX_GENERATIONS_PER_ROOM} movie reveals for this room.`,
      )
    }
    if (message.includes('COOLDOWN_ACTIVE')) {
      return errorResponse(
        429,
        'COOLDOWN_ACTIVE',
        'Please wait a few seconds before regenerating another batch.',
      )
    }
    if (message.includes('GENERATION_CONFLICT')) {
      return errorResponse(
        409,
        'GENERATION_CONFLICT',
        'Another reveal just completed. Refresh the room and try again.',
      )
    }
    if (message.includes('ROOM_EXPIRED') || message.includes('ROOM_NOT_FOUND')) {
      return errorResponse(
        410,
        'ROOM_EXPIRED',
        'This room is no longer available.',
      )
    }
    return errorResponse(
      500,
      'DB_ERROR',
      'Could not save the Top 3 picks. Please try again.',
    )
  }

  if (!isStoredGeneration(storedGeneration)) {
    return errorResponse(
      500,
      'DB_ERROR',
      'The Top 3 picks were saved but could not be returned. Refresh the room to load them.',
    )
  }

  return jsonResponse(200, storedGeneration)
})
