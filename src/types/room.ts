export type GroupVibe = 'friends' | 'partner' | 'family' | 'mixed'

export type DbGroupVibe =
  | 'friends'
  | 'partner-date'
  | 'family'
  | 'mixed-group'

export type ParticipantStatus = 'waiting' | 'ready'

export type MoodTag =
  | 'make-me-laugh'
  | 'mind-bending-twist'
  | 'pure-action'
  | 'chill-and-easy'
  | 'edge-of-my-seat'
  | 'emotional'

export interface ParticipantInput {
  moodTags: MoodTag[]
  craving: string
  veto: string
  lockedAt: string
}

export interface Participant {
  id: string
  nickname: string
  isHost: boolean
  joinedAt: number
  input: ParticipantInput | null
}

export interface RoomSession {
  id: string
  code: string
  vibe: GroupVibe
  createdAt: number
  updatedAt: number
  participants: Participant[]
}

export interface ActiveMembership {
  roomId: string
  roomCode: string
  participantId: string
}

export function getParticipantStatus(
  participant: Pick<Participant, 'input'>,
): ParticipantStatus {
  return participant.input !== null ? 'ready' : 'waiting'
}
