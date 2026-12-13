import {
  MAX_MOOD_TAGS,
  MAX_TEXT_INPUT_LENGTH,
  MOOD_TAG_MAP,
} from '@/features/room/constants'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import type {
  ActiveMembership,
  DbGroupVibe,
  GroupVibe,
  MoodTag,
  Participant,
  ParticipantInput,
  RoomSession,
} from '@/types/room'

const ROOMS_STORAGE_KEY = 'weflix:rooms:v1'
const LOCAL_MEMBERSHIP_KEY = 'weflix:membership:v1'
const SUPABASE_MEMBERSHIP_KEY = 'weflix:supabase-membership:v1'
const SYNC_CHANNEL_NAME = 'weflix:room-sync:v1'
const SAME_TAB_EVENT = 'weflix:rooms-updated'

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
  status: 'lobby' | 'revealed' | 'closed'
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

interface RoomRpcResult {
  roomId: string
  code: string
  groupVibe: DbGroupVibe
  participantId: string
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

function mapRoomRowsToSession(
  roomRow: RoomRow,
  participantRows: ParticipantRow[],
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

  return {
    id: roomRow.id,
    code: roomRow.code,
    vibe: mapGroupVibeFromDb(roomRow.group_vibe),
    createdAt: Date.parse(roomRow.created_at) || Date.now(),
    updatedAt: Date.parse(roomRow.updated_at) || Date.now(),
    participants,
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

    return {
      ok: true,
      data: mapRoomRowsToSession(roomData, partData ?? []),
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

function readLocalRoomsMap(): Record<string, RoomSession> {
  try {
    const raw = window.localStorage.getItem(ROOMS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, RoomSession>
    if (!parsed || typeof parsed !== 'object') return {}

    const normalized: Record<string, RoomSession> = {}
    for (const [code, room] of Object.entries(parsed)) {
      if (!room || !Array.isArray(room.participants)) continue
      normalized[code] = {
        ...room,
        id: room.id ?? code,
        participants: room.participants.map(normalizeLocalParticipant),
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
  rooms: Record<string, RoomSession>,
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
  rooms: Record<string, RoomSession>,
  participantId: string,
): RoomSession | null {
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

    const room: RoomSession = {
      id: code,
      code,
      vibe: params.vibe,
      createdAt: now,
      updatedAt: now,
      participants: [participant],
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

      const hydratedRoom: RoomSession = {
        id: normalizedCode,
        code: normalizedCode,
        vibe: params.fallbackVibe,
        createdAt: now,
        updatedAt: now,
        participants: [participant],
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

    const updatedRoom: RoomSession = {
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

    const updatedRoom: RoomSession = {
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

    const updatedRoom: RoomSession = {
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
