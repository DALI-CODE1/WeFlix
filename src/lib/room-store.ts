import {
  MAX_MOOD_TAGS,
  MAX_TEXT_INPUT_LENGTH,
  MOOD_TAG_MAP,
} from '@/features/room/constants'
import { generateDemoRecommendations } from '@/features/room/demo-movies'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type {
  ActiveMembership,
  DbGroupVibe,
  GroupVibe,
  MoodTag,
  MovieRecommendation,
  Participant,
  ParticipantInput,
  RoomSession,
  RoomStatus,
} from '@/types/room'

const ROOMS_STORAGE_KEY = 'weflix:rooms:v1'
const LOCAL_MEMBERSHIP_KEY = 'weflix:membership:v1'
const SUPABASE_MEMBERSHIP_KEY = 'weflix:supabase-membership:v1'
const SYNC_CHANNEL_NAME = 'weflix:room-sync:v1'
const SAME_TAB_EVENT = 'weflix:rooms-updated'

export const MAX_RECOMMENDATION_GENERATIONS = 5

// Excludes visually ambiguous characters (0/O, 1/I/L) for easy group code sharing.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

const UI_TO_DB_GROUP_VIBE: Record<GroupVibe, DbGroupVibe> = {
  friends: 'friends',
  partner: 'partner-date',
  family: 'family',
  mixed: 'mixed-group',
}

const DB_TO_UI_GROUP_VIBE: Record<DbGroupVibe, GroupVibe> = {
  friends: 'friends',
  'partner-date': 'partner',
  family: 'family',
  'mixed-group': 'mixed',
}

interface RoomRow {
  id: string
  code: string
  group_vibe: DbGroupVibe
  host_id: string
  status: RoomStatus
  recommendation_generation: number | null
  revealed_at: string | null
  created_at: string
  expires_at: string
  updated_at: string
}

interface ParticipantRow {
  id: string
  room_id: string
  user_id: string
  nickname: string
  is_host: boolean
  mood_tags: string[] | null
  craving: string | null
  veto: string | null
  locked_at: string | null
  joined_at: string
  updated_at: string
}

interface RecommendationRow {
  id: string
  room_id: string
  generation: number
  rank: number
  tmdb_id: number
  title: string
  release_year: number | null
  poster_url: string | null
  rating: number | string | null
  runtime_minutes: number | null
  genres: string[] | null
  match_score: number
  why_it_fits: string
  created_at: string
}

interface RoomRpcResult {
  roomId: string
  code: string
  groupVibe: DbGroupVibe
  participantId: string
}

interface LocalStoredRoom extends RoomSession {
  revealedHistoryTmdbIds?: number[]
}

export type StoreResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string }

export function generateRoomCode(): string {
  let code = ''
  for (let i = 0; i < 4; i += 1) {
    const index = Math.floor(Math.random() * CODE_ALPHABET.length)
    code += CODE_ALPHABET[index]
  }
  return code
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
}

export function buildInviteLink(roomCode: string, vibe: GroupVibe): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('room', normalizeRoomCode(roomCode))
  if (!isSupabaseConfigured) {
    url.searchParams.set('vibe', vibe)
  }
  return url.toString()
}

function mapGroupVibeFromDb(dbVibe: string): GroupVibe {
  if (dbVibe in DB_TO_UI_GROUP_VIBE) {
    return DB_TO_UI_GROUP_VIBE[dbVibe as DbGroupVibe]
  }
  return 'friends'
}

function sanitizeMoodTags(rawTags: string[] | null | undefined): MoodTag[] {
  if (!Array.isArray(rawTags)) return []
  const valid = rawTags.filter((tag): tag is MoodTag => tag in MOOD_TAG_MAP)
  return Array.from(new Set(valid)).slice(0, MAX_MOOD_TAGS)
}

function mapRecommendationRow(row: RecommendationRow): MovieRecommendation {
  const numericRating =
    row.rating === null || row.rating === undefined
      ? null
      : Number(row.rating)

  return {
    id: row.id,
    roomId: row.room_id,
    generation: row.generation,
    rank: row.rank,
    tmdbId: row.tmdb_id,
    title: row.title,
    releaseYear: row.release_year,
    posterUrl: row.poster_url,
    rating:
      numericRating !== null && Number.isFinite(numericRating)
        ? numericRating
        : null,
    runtimeMinutes: row.runtime_minutes,
    genres: Array.isArray(row.genres) ? row.genres : [],
    matchScore: row.match_score,
    whyItFits: row.why_it_fits,
  }
}

function mapRoomRowsToSession(
  roomRow: RoomRow,
  participantRows: ParticipantRow[],
  recommendationRows: RecommendationRow[] = [],
): RoomSession {
  const participants: Participant[] = participantRows
    .slice()
    .sort((a, b) => Date.parse(a.joined_at) - Date.parse(b.joined_at))
    .map((row) => ({
      id: row.id,
      nickname: row.nickname,
      isHost: row.is_host,
      joinedAt: Date.parse(row.joined_at) || Date.now(),
      input: row.locked_at
        ? {
            moodTags: sanitizeMoodTags(row.mood_tags),
            craving: (row.craving ?? '').trim(),
            veto: (row.veto ?? '').trim(),
            lockedAt: row.locked_at,
          }
        : null,
    }))

  const recommendations = recommendationRows
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .map(mapRecommendationRow)

  return {
    id: roomRow.id,
    code: roomRow.code,
    vibe: mapGroupVibeFromDb(roomRow.group_vibe),
    status: roomRow.status,
    recommendationGeneration: roomRow.recommendation_generation ?? 0,
    revealedAt: roomRow.revealed_at ?? null,
    createdAt: Date.parse(roomRow.created_at) || Date.now(),
    updatedAt: Date.parse(roomRow.updated_at) || Date.now(),
    participants,
    recommendations,
  }
}

function getMembershipStorage(): Storage {
  return isSupabaseConfigured ? window.localStorage : window.sessionStorage
}

function getMembershipKey(): string {
  return isSupabaseConfigured ? SUPABASE_MEMBERSHIP_KEY : LOCAL_MEMBERSHIP_KEY
}

export function getSavedMembership(): ActiveMembership | null {
  try {
    const raw = getMembershipStorage().getItem(getMembershipKey())
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ActiveMembership>
    if (!parsed?.roomCode || !parsed?.participantId) return null
    return {
      roomId: parsed.roomId ?? parsed.roomCode,
      roomCode: parsed.roomCode,
      participantId: parsed.participantId,
    }
  } catch {
    return null
  }
}

export function saveMembership(membership: ActiveMembership | null): void {
  const storage = getMembershipStorage()
  const key = getMembershipKey()
  if (!membership) {
    storage.removeItem(key)
    return
  }
  storage.setItem(key, JSON.stringify(membership))
}

function mapSupabaseError(
  error: { message?: string; code?: string } | null | undefined,
  fallback: string,
): string {
  const message = error?.message ?? ''
  const upper = message.toUpperCase()

  if (upper.includes('ROOM_NOT_FOUND')) {
    return 'We could not find that room. Check the code.'
  }
  if (upper.includes('ROOM_FULL')) {
    return 'This room is full (12 people max).'
  }
  if (upper.includes('INVALID_NICKNAME') || upper.includes('NICKNAME')) {
    return 'Enter a nickname between 1 and 24 characters.'
  }
  if (upper.includes('AUTH_REQUIRED')) {
    return 'Could not verify your guest session. Please try again.'
  }
  if (
    upper.includes('FAILED TO FETCH') ||
    upper.includes('NETWORK') ||
    upper.includes('FETCHERROR')
  ) {
    return 'Connection issue — check your internet and try again.'
  }

  return fallback
}

function mapEdgeFunctionError(
  code: string | undefined,
  serverMessage: string | undefined,
): string {
  switch (code) {
    case 'CONFIG_MISSING':
      return 'Movie recommendations are not configured yet on the server. Ask the host to verify Edge Function secrets.'
    case 'QUOTA_EXCEEDED':
      return 'AI movie quota is temporarily busy. Please wait a moment and tap retry.'
    case 'GENERATION_LIMIT_REACHED':
      return `This room reached the maximum of ${MAX_RECOMMENDATION_GENERATIONS} movie reveals.`
    case 'COOLDOWN_ACTIVE':
      return serverMessage || 'Please wait a few seconds before regenerating.'
    case 'NOT_ALL_LOCKED':
      return 'Everyone in the room must lock in their vibe before revealing.'
    case 'HOST_ONLY':
      return 'Only the room host can reveal or regenerate movie picks.'
    case 'ROOM_EXPIRED':
    case 'ROOM_NOT_FOUND':
      return serverMessage || 'This room is no longer available.'
    case 'INSUFFICIENT_VERIFIED_MATCHES':
      return 'Could not verify 3 real movies matching every veto. Try retrying or softening a dealbreaker.'
    case 'UNAUTHORIZED':
      return 'Your guest session expired. Please refresh and try again.'
    default:
      return (
        serverMessage ||
        'Could not generate movie picks right now. Please try again.'
      )
  }
}

async function ensureAnonymousSession(): Promise<StoreResult<{ userId: string }>> {
  if (!supabase) {
    return { ok: false, error: 'Supabase is not configured.' }
  }

  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession()
    if (sessionError) {
      return {
        ok: false,
        error: 'Could not start a guest session. Check your connection and try again.',
      }
    }

    if (sessionData.session?.user) {
      return { ok: true, data: { userId: sessionData.session.user.id } }
    }

    const { data: anonData, error: anonError } =
      await supabase.auth.signInAnonymously()

    if (anonError || !anonData.user) {
      return {
        ok: false,
        error:
          anonError?.message ||
          'Could not start an anonymous session. Check your connection and try again.',
      }
    }

    return { ok: true, data: { userId: anonData.user.id } }
  } catch {
    return {
      ok: false,
      error: 'Connection issue while starting your guest session. Please try again.',
    }
  }
}

export async function fetchRoomById(
  roomId: string,
): Promise<StoreResult<RoomSession | null>> {
  if (!supabase) {
    return { ok: true, data: getLocalRoom(roomId) }
  }

  try {
    const [{ data: roomData, error: roomError }, { data: partData, error: partError }] =
      await Promise.all([
        supabase
          .from('rooms')
          .select('*')
          .eq('id', roomId)
          .maybeSingle<RoomRow>(),
        supabase
          .from('participants')
          .select('*')
          .eq('room_id', roomId)
          .order('joined_at', { ascending: true })
          .returns<ParticipantRow[]>(),
      ])

    if (roomError) {
      return {
        ok: false,
        error: mapSupabaseError(roomError, 'Could not load room details. Please retry.'),
      }
    }
    if (partError) {
      return {
        ok: false,
        error: mapSupabaseError(partError, 'Could not load participants. Please retry.'),
      }
    }

    if (!roomData || roomData.status === 'closed') {
      return { ok: true, data: null }
    }

    const currentGeneration = roomData.recommendation_generation ?? 0
    let recRows: RecommendationRow[] = []

    if (currentGeneration > 0) {
      const { data: recsData, error: recsError } = await supabase
        .from('recommendations')
        .select('*')
        .eq('room_id', roomId)
        .eq('generation', currentGeneration)
        .order('rank', { ascending: true })
        .returns<RecommendationRow[]>()

      if (recsError) {
        return {
          ok: false,
          error: mapSupabaseError(recsError, 'Could not load movie recommendations. Please retry.'),
        }
      }

      recRows = recsData ?? []
    }

    return {
      ok: true,
      data: mapRoomRowsToSession(roomData, partData ?? [], recRows),
    }
  } catch {
    return {
      ok: false,
      error: 'Connection issue while syncing the room. Please retry.',
    }
  }
}

// ============================================================================
// Local fallback storage (used when Supabase env vars are not configured)
// ============================================================================

function normalizeLocalParticipant(raw: Participant): Participant {
  return {
    id: raw.id,
    nickname: raw.nickname,
    isHost: Boolean(raw.isHost),
    joinedAt: raw.joinedAt,
    input: raw.input ?? null,
  }
}

function readLocalRoomsMap(): Record<string, LocalStoredRoom> {
  try {
    const raw = window.localStorage.getItem(ROOMS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, LocalStoredRoom>
    if (!parsed || typeof parsed !== 'object') return {}

    const normalized: Record<string, LocalStoredRoom> = {}
    for (const [code, room] of Object.entries(parsed)) {
      if (!room || !Array.isArray(room.participants)) continue
      normalized[code] = {
        ...room,
        id: room.id ?? code,
        status: room.status ?? 'lobby',
        recommendationGeneration: room.recommendationGeneration ?? 0,
        revealedAt: room.revealedAt ?? null,
        participants: room.participants.map(normalizeLocalParticipant),
        recommendations: Array.isArray(room.recommendations)
          ? room.recommendations
          : [],
        revealedHistoryTmdbIds: Array.isArray(room.revealedHistoryTmdbIds)
          ? room.revealedHistoryTmdbIds
          : [],
      }
    }
    return normalized
  } catch {
    return {}
  }
}

function broadcastLocalRoomUpdate(roomCode: string): void {
  window.dispatchEvent(
    new CustomEvent(SAME_TAB_EVENT, { detail: { roomCode } }),
  )

  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME)
    channel.postMessage({ roomCode, timestamp: Date.now() })
    channel.close()
  }
}

function writeLocalRoomsMap(
  rooms: Record<string, LocalStoredRoom>,
  changedRoomCode: string,
): void {
  window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms))
  broadcastLocalRoomUpdate(changedRoomCode)
}

function createLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function getLocalRoom(code: string): RoomSession | null {
  const normalized = normalizeRoomCode(code)
  if (normalized.length !== 4) return null
  const rooms = readLocalRoomsMap()
  return rooms[normalized] ?? null
}

function findLocalRoomForParticipant(
  rooms: Record<string, LocalStoredRoom>,
  participantId: string,
): LocalStoredRoom | null {
  const saved = getSavedMembership()
  if (saved?.participantId === participantId) {
    const candidate = rooms[normalizeRoomCode(saved.roomCode)]
    if (candidate?.participants.some((member) => member.id === participantId)) {
      return candidate
    }
  }

  for (const room of Object.values(rooms)) {
    if (room.participants.some((member) => member.id === participantId)) {
      return room
    }
  }

  return null
}

function sanitizeInput(
  input: Omit<ParticipantInput, 'lockedAt'> & { lockedAt?: string },
): ParticipantInput {
  return {
    moodTags: sanitizeMoodTags(input.moodTags),
    craving: input.craving.trim().slice(0, MAX_TEXT_INPUT_LENGTH),
    veto: input.veto.trim().slice(0, MAX_TEXT_INPUT_LENGTH),
    lockedAt: input.lockedAt ?? new Date().toISOString(),
  }
}

// ============================================================================
// Unified Store API (Supabase realtime when configured, local fallback otherwise)
// ============================================================================

export async function restoreSession(
  inviteRoomCode?: string,
): Promise<{ room: RoomSession; participantId: string } | null> {
  const saved = getSavedMembership()
  if (!saved) return null

  const normalizedInvite = inviteRoomCode ? normalizeRoomCode(inviteRoomCode) : ''
  if (normalizedInvite && normalizedInvite !== normalizeRoomCode(saved.roomCode)) {
    return null
  }

  if (!supabase) {
    const room = getLocalRoom(saved.roomCode)
    if (!room) {
      saveMembership(null)
      return null
    }
    const stillMember = room.participants.some(
      (participant) => participant.id === saved.participantId,
    )
    if (!stillMember) {
      saveMembership(null)
      return null
    }
    return { room, participantId: saved.participantId }
  }

  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession()
    if (sessionError || !sessionData.session?.user) {
      saveMembership(null)
      return null
    }

    const userId = sessionData.session.user.id
    const { data: ownRow, error: ownError } = await supabase
      .from('participants')
      .select('id, room_id')
      .eq('id', saved.participantId)
      .eq('room_id', saved.roomId)
      .eq('user_id', userId)
      .maybeSingle<{ id: string; room_id: string }>()

    if (ownError || !ownRow) {
      saveMembership(null)
      return null
    }

    const roomResult = await fetchRoomById(ownRow.room_id)
    if (!roomResult.ok || !roomResult.data) {
      if (roomResult.ok && !roomResult.data) {
        saveMembership(null)
      }
      return null
    }

    return { room: roomResult.data, participantId: ownRow.id }
  } catch {
    return null
  }
}

export async function createRoom(params: {
  nickname: string
  vibe: GroupVibe
}): Promise<StoreResult<{ room: RoomSession; participantId: string }>> {
  const trimmedNickname = params.nickname.trim()
  if (trimmedNickname.length < 1 || trimmedNickname.length > 24) {
    return { ok: false, error: 'Enter a nickname between 1 and 24 characters.' }
  }

  if (!supabase) {
    const rooms = readLocalRoomsMap()
    let code = generateRoomCode()
    while (rooms[code]) {
      code = generateRoomCode()
    }

    const now = Date.now()
    const participant: Participant = {
      id: createLocalId(),
      nickname: trimmedNickname,
      isHost: true,
      joinedAt: now,
      input: null,
    }

    const room: LocalStoredRoom = {
      id: code,
      code,
      vibe: params.vibe,
      status: 'lobby',
      recommendationGeneration: 0,
      revealedAt: null,
      createdAt: now,
      updatedAt: now,
      participants: [participant],
      recommendations: [],
      revealedHistoryTmdbIds: [],
    }

    rooms[code] = room
    writeLocalRoomsMap(rooms, code)
    saveMembership({
      roomId: room.id,
      roomCode: code,
      participantId: participant.id,
    })

    return { ok: true, data: { room, participantId: participant.id } }
  }

  const authResult = await ensureAnonymousSession()
  if (!authResult.ok) return authResult

  try {
    const { data, error } = await supabase
      .rpc('create_room', {
        p_group_vibe: UI_TO_DB_GROUP_VIBE[params.vibe],
        p_nickname: trimmedNickname,
      })
      .single<RoomRpcResult>()

    if (error || !data) {
      return {
        ok: false,
        error: mapSupabaseError(error, 'Could not create the room. Please try again.'),
      }
    }

    saveMembership({
      roomId: data.roomId,
      roomCode: data.code,
      participantId: data.participantId,
    })

    const roomResult = await fetchRoomById(data.roomId)
    if (!roomResult.ok || !roomResult.data) {
      saveMembership(null)
      return {
        ok: false,
        error: roomResult.ok
          ? 'Room was created but could not be loaded. Please try again.'
          : roomResult.error,
      }
    }

    return {
      ok: true,
      data: { room: roomResult.data, participantId: data.participantId },
    }
  } catch {
    return {
      ok: false,
      error: 'Connection issue while creating the room. Please try again.',
    }
  }
}

export async function joinRoom(params: {
  code: string
  nickname: string
  fallbackVibe?: GroupVibe
}): Promise<StoreResult<{ room: RoomSession; participantId: string }>> {
  const normalizedCode = normalizeRoomCode(params.code)
  if (normalizedCode.length !== 4) {
    return { ok: false, error: 'Enter a valid 4-character room code.' }
  }

  const trimmedNickname = params.nickname.trim()
  if (trimmedNickname.length < 1 || trimmedNickname.length > 24) {
    return { ok: false, error: 'Enter a nickname between 1 and 24 characters.' }
  }

  if (!supabase) {
    const rooms = readLocalRoomsMap()
    const existing = rooms[normalizedCode]
    const now = Date.now()

    if (!existing) {
      if (!params.fallbackVibe) {
        return {
          ok: false,
          error: 'We could not find that room. Check the code.',
        }
      }

      const participant: Participant = {
        id: createLocalId(),
        nickname: trimmedNickname,
        isHost: false,
        joinedAt: now,
        input: null,
      }

      const hydratedRoom: LocalStoredRoom = {
        id: normalizedCode,
        code: normalizedCode,
        vibe: params.fallbackVibe,
        status: 'lobby',
        recommendationGeneration: 0,
        revealedAt: null,
        createdAt: now,
        updatedAt: now,
        participants: [participant],
        recommendations: [],
        revealedHistoryTmdbIds: [],
      }

      rooms[normalizedCode] = hydratedRoom
      writeLocalRoomsMap(rooms, normalizedCode)
      saveMembership({
        roomId: hydratedRoom.id,
        roomCode: normalizedCode,
        participantId: participant.id,
      })
      return { ok: true, data: { room: hydratedRoom, participantId: participant.id } }
    }

    const participant: Participant = {
      id: createLocalId(),
      nickname: trimmedNickname,
      isHost: false,
      joinedAt: now,
      input: null,
    }

    const updatedRoom: LocalStoredRoom = {
      ...existing,
      updatedAt: now,
      participants: [...existing.participants, participant],
    }

    rooms[normalizedCode] = updatedRoom
    writeLocalRoomsMap(rooms, normalizedCode)
    saveMembership({
      roomId: updatedRoom.id,
      roomCode: normalizedCode,
      participantId: participant.id,
    })

    return { ok: true, data: { room: updatedRoom, participantId: participant.id } }
  }

  const authResult = await ensureAnonymousSession()
  if (!authResult.ok) return authResult

  try {
    const { data, error } = await supabase
      .rpc('join_room', {
        p_code: normalizedCode,
        p_nickname: trimmedNickname,
      })
      .single<RoomRpcResult>()

    if (error || !data) {
      return {
        ok: false,
        error: mapSupabaseError(error, 'Could not join that room. Please try again.'),
      }
    }

    saveMembership({
      roomId: data.roomId,
      roomCode: data.code,
      participantId: data.participantId,
    })

    const roomResult = await fetchRoomById(data.roomId)
    if (!roomResult.ok || !roomResult.data) {
      saveMembership(null)
      return {
        ok: false,
        error: roomResult.ok
          ? 'We could not find that room. Check the code.'
          : roomResult.error,
      }
    }

    return {
      ok: true,
      data: { room: roomResult.data, participantId: data.participantId },
    }
  } catch {
    return {
      ok: false,
      error: 'Connection issue while joining the room. Please try again.',
    }
  }
}

export async function lockInVibe(
  participantId: string,
  input: Omit<ParticipantInput, 'lockedAt'> & { lockedAt?: string },
  roomId?: string,
): Promise<StoreResult<RoomSession>> {
  const sanitized = sanitizeInput(input)
  if (sanitized.moodTags.length === 0) {
    return { ok: false, error: 'Pick at least 1 mood tonight before locking in.' }
  }

  if (!supabase) {
    const rooms = readLocalRoomsMap()
    const room = findLocalRoomForParticipant(rooms, participantId)
    if (!room) {
      return { ok: false, error: 'Room session no longer exists.' }
    }
    if (room.status === 'revealed') {
      return { ok: false, error: 'Vibes are read-only once movies are revealed.' }
    }

    const updatedRoom: LocalStoredRoom = {
      ...room,
      updatedAt: Date.now(),
      participants: room.participants.map((member) =>
        member.id === participantId ? { ...member, input: sanitized } : member,
      ),
    }

    rooms[room.code] = updatedRoom
    writeLocalRoomsMap(rooms, room.code)
    return { ok: true, data: updatedRoom }
  }

  const targetRoomId = roomId ?? getSavedMembership()?.roomId
  if (!targetRoomId) {
    return { ok: false, error: 'Missing active room session.' }
  }

  try {
    const { error } = await supabase
      .from('participants')
      .update({
        mood_tags: sanitized.moodTags,
        craving: sanitized.craving,
        veto: sanitized.veto,
        locked_at: sanitized.lockedAt,
      })
      .eq('id', participantId)

    if (error) {
      return {
        ok: false,
        error: mapSupabaseError(error, 'Could not lock in your vibe. Please try again.'),
      }
    }

    const roomResult = await fetchRoomById(targetRoomId)
    if (!roomResult.ok || !roomResult.data) {
      return {
        ok: false,
        error: roomResult.ok
          ? 'This room is no longer available.'
          : roomResult.error,
      }
    }

    return { ok: true, data: roomResult.data }
  } catch {
    return {
      ok: false,
      error: 'Connection issue while locking in. Please try again.',
    }
  }
}

export async function unlockVibe(
  participantId: string,
  roomId?: string,
): Promise<StoreResult<RoomSession>> {
  if (!supabase) {
    const rooms = readLocalRoomsMap()
    const room = findLocalRoomForParticipant(rooms, participantId)
    if (!room) {
      return { ok: false, error: 'Room session no longer exists.' }
    }
    if (room.status === 'revealed') {
      return { ok: false, error: 'Vibes are read-only once movies are revealed.' }
    }

    const updatedRoom: LocalStoredRoom = {
      ...room,
      updatedAt: Date.now(),
      participants: room.participants.map((member) =>
        member.id === participantId ? { ...member, input: null } : member,
      ),
    }

    rooms[room.code] = updatedRoom
    writeLocalRoomsMap(rooms, room.code)
    return { ok: true, data: updatedRoom }
  }

  const targetRoomId = roomId ?? getSavedMembership()?.roomId
  if (!targetRoomId) {
    return { ok: false, error: 'Missing active room session.' }
  }

  try {
    const { error } = await supabase
      .from('participants')
      .update({ locked_at: null })
      .eq('id', participantId)

    if (error) {
      return {
        ok: false,
        error: mapSupabaseError(error, 'Could not unlock your vibe. Please try again.'),
      }
    }

    const roomResult = await fetchRoomById(targetRoomId)
    if (!roomResult.ok || !roomResult.data) {
      return {
        ok: false,
        error: roomResult.ok
          ? 'This room is no longer available.'
          : roomResult.error,
      }
    }

    return { ok: true, data: roomResult.data }
  } catch {
    return {
      ok: false,
      error: 'Connection issue while unlocking. Please try again.',
    }
  }
}

export async function revealMovies(params: {
  roomId: string
  roomCode: string
  participantId: string
  regenerate?: boolean
}): Promise<StoreResult<RoomSession>> {
  if (!supabase) {
    const normalizedCode = normalizeRoomCode(params.roomCode)
    const rooms = readLocalRoomsMap()
    const room = rooms[normalizedCode]
    if (!room) {
      return { ok: false, error: 'We could not find that room.' }
    }

    const caller = room.participants.find((p) => p.id === params.participantId)
    if (!caller?.isHost) {
      return { ok: false, error: 'Only the room host can reveal or regenerate movies.' }
    }

    const allLocked =
      room.participants.length > 0 &&
      room.participants.every((p) => p.input !== null)
    if (!allLocked) {
      return {
        ok: false,
        error: 'Everyone in the room must lock in their vibe before revealing.',
      }
    }

    if (room.recommendationGeneration >= MAX_RECOMMENDATION_GENERATIONS) {
      return {
        ok: false,
        error: `This room reached the maximum of ${MAX_RECOMMENDATION_GENERATIONS} movie reveals.`,
      }
    }

    const nextGeneration = room.recommendationGeneration + 1
    const excluded = new Set(room.revealedHistoryTmdbIds ?? [])
    const recommendations = generateDemoRecommendations({
      roomId: room.id,
      generation: nextGeneration,
      participants: room.participants,
      excludedTmdbIds: excluded,
    })

    if (recommendations.length < 3) {
      return {
        ok: false,
        error:
          'Could not find 3 demo movies that respect every veto. Try softening a dealbreaker.',
      }
    }

    for (const rec of recommendations) {
      excluded.add(rec.tmdbId)
    }

    const nowIso = new Date().toISOString()
    const updatedRoom: LocalStoredRoom = {
      ...room,
      status: 'revealed',
      recommendationGeneration: nextGeneration,
      revealedAt: nowIso,
      updatedAt: Date.now(),
      recommendations,
      revealedHistoryTmdbIds: Array.from(excluded),
    }

    rooms[normalizedCode] = updatedRoom
    writeLocalRoomsMap(rooms, normalizedCode)
    return { ok: true, data: updatedRoom }
  }

  try {
    const { error } = await supabase.functions.invoke('recommend-movies', {
      body: {
        roomId: params.roomId,
        regenerate: Boolean(params.regenerate),
      },
    })

    if (error) {
      let code: string | undefined
      let message: string | undefined
      const maybeContext = (error as { context?: Response }).context
      if (maybeContext && typeof maybeContext.json === 'function') {
        try {
          const errBody = (await maybeContext.json()) as {
            error?: string
            message?: string
          }
          code = errBody?.error
          message = errBody?.message
        } catch {
          // Ignore JSON parse failures on non-JSON error responses.
        }
      }
      return {
        ok: false,
        error: mapEdgeFunctionError(code, message ?? error.message),
      }
    }

    const roomResult = await fetchRoomById(params.roomId)
    if (!roomResult.ok || !roomResult.data) {
      return {
        ok: false,
        error: roomResult.ok
          ? 'This room is no longer available.'
          : roomResult.error,
      }
    }

    return { ok: true, data: roomResult.data }
  } catch {
    return {
      ok: false,
      error: 'Connection issue while revealing movies. Please retry.',
    }
  }
}

export async function leaveRoom(params: {
  roomId: string
  roomCode: string
  participantId: string
}): Promise<StoreResult<null>> {
  if (!supabase) {
    const normalizedCode = normalizeRoomCode(params.roomCode)
    const rooms = readLocalRoomsMap()
    const room = rooms[normalizedCode]
    saveMembership(null)

    if (!room) return { ok: true, data: null }

    const remaining = room.participants.filter(
      (member) => member.id !== params.participantId,
    )

    if (remaining.length === 0) {
      delete rooms[normalizedCode]
      writeLocalRoomsMap(rooms, normalizedCode)
      return { ok: true, data: null }
    }

    const hasHost = remaining.some((member) => member.isHost)
    const normalizedRemaining = hasHost
      ? remaining
      : remaining.map((member, index) =>
          index === 0 ? { ...member, isHost: true } : member,
        )

    rooms[normalizedCode] = {
      ...room,
      updatedAt: Date.now(),
      participants: normalizedRemaining,
    }
    writeLocalRoomsMap(rooms, normalizedCode)
    return { ok: true, data: null }
  }

  try {
    const { error } = await supabase
      .from('participants')
      .delete()
      .eq('id', params.participantId)

    if (error) {
      return {
        ok: false,
        error: mapSupabaseError(error, 'Could not leave the room cleanly. Please try again.'),
      }
    }

    saveMembership(null)
    return { ok: true, data: null }
  } catch {
    return {
      ok: false,
      error: 'Connection issue while leaving the room. Please try again.',
    }
  }
}

export function subscribeToRoom(params: {
  roomId: string
  roomCode: string
  onChange: (room: RoomSession | null) => void
  onError?: (error: string | null) => void
}): () => void {
  const { roomId, roomCode, onChange, onError } = params

  if (!supabase) {
    const normalizedCode = normalizeRoomCode(roomCode)

    const emitLatest = () => {
      onChange(getLocalRoom(normalizedCode))
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === ROOMS_STORAGE_KEY || event.key === null) {
        emitLatest()
      }
    }

    const handleSameTab = (event: Event) => {
      const customEvent = event as CustomEvent<{ roomCode?: string }>
      if (
        !customEvent.detail?.roomCode ||
        customEvent.detail.roomCode === normalizedCode
      ) {
        emitLatest()
      }
    }

    window.addEventListener('storage', handleStorage)
    window.addEventListener(SAME_TAB_EVENT, handleSameTab)

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME)
      channel.onmessage = (event: MessageEvent<{ roomCode?: string }>) => {
        if (!event.data?.roomCode || event.data.roomCode === normalizedCode) {
          emitLatest()
        }
      }
    }

    return () => {
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener(SAME_TAB_EVENT, handleSameTab)
      channel?.close()
    }
  }

  const client = supabase
  let active = true

  const refetch = async () => {
    const result = await fetchRoomById(roomId)
    if (!active) return
    if (!result.ok) {
      onError?.(result.error)
      return
    }
    onError?.(null)
    onChange(result.data)
  }

  const handleFocusOrOnline = () => {
    void refetch()
  }

  window.addEventListener('focus', handleFocusOrOnline)
  window.addEventListener('online', handleFocusOrOnline)

  const channel = client
    .channel(`weflix-room:${roomId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'participants',
        filter: `room_id=eq.${roomId}`,
      },
      () => {
        void refetch()
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'rooms',
        filter: `id=eq.${roomId}`,
      },
      () => {
        void refetch()
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'recommendations',
        filter: `room_id=eq.${roomId}`,
      },
      () => {
        void refetch()
      },
    )
    .subscribe((status) => {
      if (!active) return
      if (status === 'SUBSCRIBED') {
        onError?.(null)
        void refetch()
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        onError?.('Live sync interrupted. Tap retry to refresh room state.')
      }
    })

  return () => {
    active = false
    window.removeEventListener('focus', handleFocusOrOnline)
    window.removeEventListener('online', handleFocusOrOnline)
    void client.removeChannel(channel)
  }
}
