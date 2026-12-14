export type GroupVibe = 'friends' | 'partner' | 'family' | 'mixed'

export type DbGroupVibe =
  | 'friends'
  | 'partner-date'
  | 'family'
  | 'mixed-group'

export type RoomStatus = 'lobby' | 'revealed' | 'closed'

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

export interface MovieRecommendation {
  id: string
  roomId: string
  generation: number
  rank: number
  tmdbId: number
  title: string
  releaseYear: number | null
  posterUrl: string | null
  rating: number | null
  runtimeMinutes: number | null
  genres: string[]
  matchScore: number
  whyItFits: string
  isDemo?: boolean
}

export interface RoomSession {
  id: string
  code: string
  vibe: GroupVibe
  status: RoomStatus
  recommendationGeneration: number
  revealedAt: string | null
  createdAt: number
  updatedAt: number
  participants: Participant[]
  recommendations: MovieRecommendation[]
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
