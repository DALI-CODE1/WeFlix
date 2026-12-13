import { MAX_MOOD_TAGS, MAX_TEXT_INPUT_LENGTH } from '@/features/room/constants'
import type {
  ActiveMembership,
  GroupVibe,
  Participant,
  ParticipantInput,
  RoomSession,
} from '@/types/room'

const ROOMS_STORAGE_KEY = 'weflix:rooms:v1'
const MEMBERSHIP_STORAGE_KEY = 'weflix:membership:v1'
const SYNC_CHANNEL_NAME = 'weflix:room-sync:v1'
const SAME_TAB_EVENT = 'weflix:rooms-updated'

// Excludes visually ambiguous characters (0/O, 1/I/L) for easy group code sharing.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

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
  url.searchParams.set('vibe', vibe)
  return url.toString()
}

function normalizeParticipant(raw: Participant): Participant {
  return {
    id: raw.id,
    nickname: raw.nickname,
    isHost: Boolean(raw.isHost),
    joinedAt: raw.joinedAt,
    input: raw.input ?? null,
  }
}

function readRoomsMap(): Record<string, RoomSession> {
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
        participants: room.participants.map(normalizeParticipant),
      }
    }
    return normalized
  } catch {
    return {}
  }
}

function broadcastRoomUpdate(roomCode: string): void {
  window.dispatchEvent(
    new CustomEvent(SAME_TAB_EVENT, { detail: { roomCode } }),
  )

  if (typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME)
    channel.postMessage({ roomCode, timestamp: Date.now() })
    channel.close()
  }
}

function writeRoomsMap(
  rooms: Record<string, RoomSession>,
  changedRoomCode: string,
): void {
  window.localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(rooms))
  broadcastRoomUpdate(changedRoomCode)
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export function getSavedMembership(): ActiveMembership | null {
  try {
    const raw = window.sessionStorage.getItem(MEMBERSHIP_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ActiveMembership
    if (!parsed?.roomCode || !parsed?.participantId) return null
    return parsed
  } catch {
    return null
  }
}

export function saveMembership(membership: ActiveMembership | null): void {
  if (!membership) {
    window.sessionStorage.removeItem(MEMBERSHIP_STORAGE_KEY)
    return
  }
  window.sessionStorage.setItem(
    MEMBERSHIP_STORAGE_KEY,
    JSON.stringify(membership),
  )
}

export function getRoom(code: string): RoomSession | null {
  const normalized = normalizeRoomCode(code)
  if (normalized.length !== 4) return null
  const rooms = readRoomsMap()
  return rooms[normalized] ?? null
}

export function createRoom(params: {
  nickname: string
  vibe: GroupVibe
}): { room: RoomSession; participant: Participant } {
  const rooms = readRoomsMap()
  let code = generateRoomCode()
  while (rooms[code]) {
    code = generateRoomCode()
  }

  const now = Date.now()
  const participant: Participant = {
    id: createId(),
    nickname: params.nickname.trim(),
    isHost: true,
    joinedAt: now,
    input: null,
  }

  const room: RoomSession = {
    code,
    vibe: params.vibe,
    createdAt: now,
    updatedAt: now,
    participants: [participant],
  }

  rooms[code] = room
  writeRoomsMap(rooms, code)
  saveMembership({ roomCode: code, participantId: participant.id })

  return { room, participant }
}

export function joinRoom(params: {
  code: string
  nickname: string
  fallbackVibe?: GroupVibe
}):
  | { ok: true; room: RoomSession; participant: Participant }
  | { ok: false; error: string } {
  const normalizedCode = normalizeRoomCode(params.code)
  if (normalizedCode.length !== 4) {
    return { ok: false, error: 'Enter a valid 4-character room code.' }
  }

  const trimmedNickname = params.nickname.trim()
  if (!trimmedNickname) {
    return { ok: false, error: 'Enter a nickname so your group knows you.' }
  }

  const rooms = readRoomsMap()
  const existing = rooms[normalizedCode]
  const now = Date.now()

  if (!existing) {
    if (!params.fallbackVibe) {
      return {
        ok: false,
        error: `Room ${normalizedCode} was not found. Double-check the code or start a new room.`,
      }
    }

    const participant: Participant = {
      id: createId(),
      nickname: trimmedNickname,
      isHost: false,
      joinedAt: now,
      input: null,
    }

    const hydratedRoom: RoomSession = {
      code: normalizedCode,
      vibe: params.fallbackVibe,
      createdAt: now,
      updatedAt: now,
      participants: [participant],
    }

    rooms[normalizedCode] = hydratedRoom
    writeRoomsMap(rooms, normalizedCode)
    saveMembership({ roomCode: normalizedCode, participantId: participant.id })
    return { ok: true, room: hydratedRoom, participant }
  }

  const participant: Participant = {
    id: createId(),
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
  writeRoomsMap(rooms, normalizedCode)
  saveMembership({ roomCode: normalizedCode, participantId: participant.id })

  return { ok: true, room: updatedRoom, participant }
}

function findRoomForParticipant(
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
  const uniqueMoods = Array.from(new Set(input.moodTags)).slice(0, MAX_MOOD_TAGS)
  return {
    moodTags: uniqueMoods,
    craving: input.craving.trim().slice(0, MAX_TEXT_INPUT_LENGTH),
    veto: input.veto.trim().slice(0, MAX_TEXT_INPUT_LENGTH),
    lockedAt: input.lockedAt ?? new Date().toISOString(),
  }
}

export function lockInVibe(
  participantId: string,
  input: Omit<ParticipantInput, 'lockedAt'> & { lockedAt?: string },
): RoomSession | null {
  const rooms = readRoomsMap()
  const room = findRoomForParticipant(rooms, participantId)
  if (!room) return null

  const lockedInput = sanitizeInput(input)
  if (lockedInput.moodTags.length === 0) return null

  const updatedRoom: RoomSession = {
    ...room,
    updatedAt: Date.now(),
    participants: room.participants.map((member) =>
      member.id === participantId ? { ...member, input: lockedInput } : member,
    ),
  }

  rooms[room.code] = updatedRoom
  writeRoomsMap(rooms, room.code)
  return updatedRoom
}

export function unlockVibe(participantId: string): RoomSession | null {
  const rooms = readRoomsMap()
  const room = findRoomForParticipant(rooms, participantId)
  if (!room) return null

  const updatedRoom: RoomSession = {
    ...room,
    updatedAt: Date.now(),
    participants: room.participants.map((member) =>
      member.id === participantId ? { ...member, input: null } : member,
    ),
  }

  rooms[room.code] = updatedRoom
  writeRoomsMap(rooms, room.code)
  return updatedRoom
}

export function leaveRoom(params: {
  roomCode: string
  participantId: string
}): void {
  const normalizedCode = normalizeRoomCode(params.roomCode)
  const rooms = readRoomsMap()
  const room = rooms[normalizedCode]
  saveMembership(null)

  if (!room) return

  const remaining = room.participants.filter(
    (member) => member.id !== params.participantId,
  )

  if (remaining.length === 0) {
    delete rooms[normalizedCode]
    writeRoomsMap(rooms, normalizedCode)
    return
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
  writeRoomsMap(rooms, normalizedCode)
}

export function subscribeToRoom(
  roomCode: string,
  onChange: (room: RoomSession | null) => void,
): () => void {
  const normalizedCode = normalizeRoomCode(roomCode)

  const emitLatest = () => {
    onChange(getRoom(normalizedCode))
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === ROOMS_STORAGE_KEY || event.key === null) {
      emitLatest()
    }
  }

  const handleSameTab = (event: Event) => {
    const customEvent = event as CustomEvent<{ roomCode?: string }>
    if (!customEvent.detail?.roomCode || customEvent.detail.roomCode === normalizedCode) {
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
