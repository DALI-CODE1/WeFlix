export type GroupVibe = 'friends' | 'partner' | 'family' | 'mixed'

export type ParticipantStatus = 'waiting' | 'ready'

export interface Participant {
  id: string
  nickname: string
  isHost: boolean
  status: ParticipantStatus
  joinedAt: number
}

export interface RoomSession {
  code: string
  vibe: GroupVibe
  createdAt: number
  updatedAt: number
  participants: Participant[]
}

export interface ActiveMembership {
  roomCode: string
  participantId: string
}
