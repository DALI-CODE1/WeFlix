import { MOOD_TAG_MAP } from '@/features/room/constants'
import type {
  MoodTag,
  MovieRecommendation,
  Participant,
} from '@/types/room'

interface CuratedDemoMovie {
  tmdbId: number
  title: string
  releaseYear: number
  genres: string[]
  moods: MoodTag[]
  runtimeApproxMinutes: number
  blurb: string
}

const CURATED_DEMO_MOVIES: CuratedDemoMovie[] = [
  {
    tmdbId: 546554,
    title: 'Knives Out',
    releaseYear: 2019,
    genres: ['Comedy', 'Crime', 'Mystery'],
    moods: ['make-me-laugh', 'mind-bending-twist'],
    runtimeApproxMinutes: 130,
    blurb: 'Sharp whodunit energy with playful laughs and clever twists.',
  },
  {
    tmdbId: 545611,
    title: 'Everything Everywhere All at Once',
    releaseYear: 2022,
    genres: ['Action', 'Adventure', 'Science Fiction'],
    moods: ['mind-bending-twist', 'emotional', 'pure-action'],
    runtimeApproxMinutes: 139,
    blurb: 'Wildly inventive, heartfelt, and packed with kinetic momentum.',
  },
  {
    tmdbId: 324857,
    title: 'Spider-Man: Into the Spider-Verse',
    releaseYear: 2018,
    genres: ['Animation', 'Action', 'Adventure'],
    moods: ['pure-action', 'make-me-laugh', 'emotional'],
    runtimeApproxMinutes: 117,
    blurb: 'Crowd-pleasing animation with upbeat humor and electric action.',
  },
  {
    tmdbId: 27205,
    title: 'Inception',
    releaseYear: 2010,
    genres: ['Action', 'Science Fiction', 'Adventure'],
    moods: ['mind-bending-twist', 'edge-of-my-seat', 'pure-action'],
    runtimeApproxMinutes: 148,
    blurb: 'High-stakes heist puzzle built for group theories afterward.',
  },
  {
    tmdbId: 120467,
    title: 'The Grand Budapest Hotel',
    releaseYear: 2014,
    genres: ['Comedy', 'Drama'],
    moods: ['make-me-laugh', 'chill-and-easy'],
    runtimeApproxMinutes: 100,
    blurb: 'Breezy, stylish caper that keeps the pace light and charming.',
  },
  {
    tmdbId: 376867,
    title: 'Moonlight',
    releaseYear: 2016,
    genres: ['Drama'],
    moods: ['emotional', 'chill-and-easy'],
    runtimeApproxMinutes: 111,
    blurb: 'Intimate, deeply resonant storytelling for a thoughtful night.',
  },
  {
    tmdbId: 508442,
    title: 'Soul',
    releaseYear: 2020,
    genres: ['Animation', 'Comedy', 'Drama'],
    moods: ['chill-and-easy', 'emotional', 'make-me-laugh'],
    runtimeApproxMinutes: 100,
    blurb: 'Warm, funny, and easy to settle into without feeling heavy.',
  },
  {
    tmdbId: 496243,
    title: 'Parasite',
    releaseYear: 2019,
    genres: ['Comedy', 'Thriller', 'Drama'],
    moods: ['mind-bending-twist', 'edge-of-my-seat'],
    runtimeApproxMinutes: 132,
    blurb: 'Unpredictable tension with razor-sharp dark humor.',
  },
  {
    tmdbId: 361743,
    title: 'Top Gun: Maverick',
    releaseYear: 2022,
    genres: ['Action', 'Drama'],
    moods: ['pure-action', 'edge-of-my-seat'],
    runtimeApproxMinutes: 131,
    blurb: 'Pure big-screen spectacle with crowd-pleasing adrenaline.',
  },
  {
    tmdbId: 354912,
    title: 'Coco',
    releaseYear: 2017,
    genres: ['Family', 'Animation', 'Music'],
    moods: ['emotional', 'chill-and-easy'],
    runtimeApproxMinutes: 105,
    blurb: 'Heartfelt family-friendly favorite with vivid music and warmth.',
  },
  {
    tmdbId: 475557,
    title: 'Edge of Tomorrow',
    releaseYear: 2014,
    genres: ['Action', 'Science Fiction'],
    moods: ['pure-action', 'mind-bending-twist'],
    runtimeApproxMinutes: 113,
    blurb: 'Fast, clever time-loop action that keeps momentum tight.',
  },
  {
    tmdbId: 122906,
    title: 'About Time',
    releaseYear: 2013,
    genres: ['Comedy', 'Drama', 'Romance'],
    moods: ['emotional', 'chill-and-easy', 'make-me-laugh'],
    runtimeApproxMinutes: 123,
    blurb: 'Tender, funny, and comforting without dragging the pace.',
  },
]

function buildWhyItFits(
  movie: CuratedDemoMovie,
  participants: Participant[],
): string {
  const moodSet = new Set<MoodTag>()
  const cravings: string[] = []
  let hasVetoes = false

  for (const participant of participants) {
    if (!participant.input) continue
    for (const tag of participant.input.moodTags) {
      moodSet.add(tag)
    }
    if (participant.input.craving.trim()) {
      cravings.push(participant.input.craving.trim())
    }
    if (participant.input.veto.trim()) {
      hasVetoes = true
    }
  }

  const matchedMoodLabels = movie.moods
    .filter((m) => moodSet.has(m))
    .map((m) => MOOD_TAG_MAP[m]?.label)
    .filter(Boolean)

  const parts: string[] = [movie.blurb]
  if (matchedMoodLabels.length > 0) {
    parts.push(`Hits ${matchedMoodLabels.slice(0, 2).join(' + ')}.`)
  }
  if (cravings.length > 0) {
    parts.push(`Nods toward ${cravings[0]}.`)
  }
  if (hasVetoes) {
    parts.push('Respects your group vetoes.')
  }

  return parts.join(' ').slice(0, 235)
}

function violatesDemoVeto(movie: CuratedDemoMovie, vetoes: string[]): boolean {
  const combined = vetoes.join(' ').toLowerCase()
  if (!combined.trim()) return false

  const genreChecks: Array<[RegExp, string]> = [
    [/\b(horror|scary|gore)\b/, 'Horror'],
    [/\b(thriller|suspense)\b/, 'Thriller'],
    [/\b(action)\b/, 'Action'],
    [/\b(animation|animated|cartoon)\b/, 'Animation'],
    [/\b(sci-?fi|science fiction)\b/, 'Science Fiction'],
    [/\b(romance|romantic)\b/, 'Romance'],
    [/\b(comedy)\b/, 'Comedy'],
    [/\b(drama)\b/, 'Drama'],
  ]

  for (const [pattern, genre] of genreChecks) {
    if (pattern.test(combined) && movie.genres.includes(genre)) {
      return true
    }
  }

  const hourMatch = combined.match(/(\d+)\s*(?:h|hr|hours?)\s*(\d{1,2})?/)
  if (hourMatch) {
    const maxMins =
      Number.parseInt(hourMatch[1], 10) * 60 +
      (hourMatch[2] ? Number.parseInt(hourMatch[2], 10) : 0)
    if (movie.runtimeApproxMinutes > maxMins) {
      return true
    }
  }

  return false
}

export function generateDemoRecommendations(params: {
  roomId: string
  generation: number
  participants: Participant[]
  excludedTmdbIds: Set<number>
}): MovieRecommendation[] {
  const vetoes = params.participants
    .map((p) => p.input?.veto ?? '')
    .filter(Boolean)

  const moodCounts = new Map<MoodTag, number>()
  const cravingTokens = params.participants
    .flatMap((p) => (p.input?.craving ?? '').toLowerCase().split(/\s+/))
    .filter((t) => t.length >= 3)

  for (const participant of params.participants) {
    for (const tag of participant.input?.moodTags ?? []) {
      moodCounts.set(tag, (moodCounts.get(tag) ?? 0) + 1)
    }
  }

  const eligible = CURATED_DEMO_MOVIES.filter(
    (movie) =>
      !params.excludedTmdbIds.has(movie.tmdbId) &&
      !violatesDemoVeto(movie, vetoes),
  )

  const pool =
    eligible.length >= 3
      ? eligible
      : CURATED_DEMO_MOVIES.filter(
          (movie) => !params.excludedTmdbIds.has(movie.tmdbId),
        )

  const scored = pool.map((movie) => {
    let score = 74
    for (const mood of movie.moods) {
      score += (moodCounts.get(mood) ?? 0) * 8
    }
    const searchable = `${movie.title} ${movie.genres.join(' ')}`.toLowerCase()
    for (const token of cravingTokens) {
      if (searchable.includes(token)) {
        score += 9
      }
    }
    return {
      movie,
      score: Math.min(98, Math.max(70, score)),
    }
  })

  scored.sort((a, b) => b.score - a.score)
  const top3 = scored.slice(0, 3)

  return top3.map((entry, index) => ({
    id: `demo_${params.roomId}_${params.generation}_${index + 1}`,
    roomId: params.roomId,
    generation: params.generation,
    rank: index + 1,
    tmdbId: entry.movie.tmdbId,
    title: entry.movie.title,
    releaseYear: entry.movie.releaseYear,
    posterUrl: null,
    rating: null,
    runtimeMinutes: null,
    genres: entry.movie.genres,
    matchScore: entry.score,
    whyItFits: buildWhyItFits(entry.movie, params.participants),
    isDemo: true,
  }))
}
