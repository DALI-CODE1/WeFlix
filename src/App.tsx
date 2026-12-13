import { useEffect, useState } from 'react'
import { GROUP_VIBE_MAP } from '@/features/room/constants'
import { HomeSetupScreen } from '@/features/room/HomeSetupScreen'
import { LiveLobbyScreen } from '@/features/room/LiveLobbyScreen'
import {
  createRoom,
  getRoom,
  getSavedMembership,
  joinRoom,
  leaveRoom,
  lockInVibe,
  normalizeRoomCode,
  subscribeToRoom,
  unlockVibe,
} from '@/lib/room-store'
import type { GroupVibe, ParticipantInput, RoomSession } from '@/types/room'

function readInviteParams(): { roomCode: string; vibe?: GroupVibe } {
  const params = new URLSearchParams(window.location.search)
  const roomCode = normalizeRoomCode(params.get('room') ?? '')
  const rawVibe = params.get('vibe') as GroupVibe | null
  const vibe = rawVibe && rawVibe in GROUP_VIBE_MAP ? rawVibe : undefined
  return { roomCode, vibe }
}

function updateUrlRoomParam(roomCode: string | null, vibe?: GroupVibe): void {
  const url = new URL(window.location.href)
  if (!roomCode) {
    url.searchParams.delete('room')
    url.searchParams.delete('vibe')
  } else {
    url.searchParams.set('room', roomCode)
    if (vibe) {
      url.searchParams.set('vibe', vibe)
    }
  }
  window.history.replaceState({}, '', url.toString())
}

interface ActiveSessionState {
  room: RoomSession
  participantId: string
}

function restoreInitialSession(): ActiveSessionState | null {
  const saved = getSavedMembership()
  if (!saved) return null
  const room = getRoom(saved.roomCode)
  if (!room) return null
  const stillMember = room.participants.some(
    (participant) => participant.id === saved.participantId,
  )
  if (!stillMember) return null
  return { room, participantId: saved.participantId }
}

export function App() {
  const [inviteParams] = useState(() => readInviteParams())
  const [session, setSession] = useState<ActiveSessionState | null>(() =>
    restoreInitialSession(),
  )

  const activeRoomCode = session?.room.code ?? null

  useEffect(() => {
    if (!activeRoomCode) return undefined

    return subscribeToRoom(activeRoomCode, (updatedRoom) => {
      setSession((prev) => {
        if (!prev || !updatedRoom) return null
        const stillExists = updatedRoom.participants.some(
          (participant) => participant.id === prev.participantId,
        )
        if (!stillExists) return null
        return { ...prev, room: updatedRoom }
      })
    })
  }, [activeRoomCode])

  const handleCreateRoom = (params: { nickname: string; vibe: GroupVibe }) => {
    const { room, participant } = createRoom(params)
    updateUrlRoomParam(room.code, room.vibe)
    setSession({ room, participantId: participant.id })
  }

  const handleJoinRoom = (params: {
    code: string
    nickname: string
    fallbackVibe?: GroupVibe
  }): string | null => {
    const result = joinRoom(params)
    if (!result.ok) {
      return result.error
    }
    updateUrlRoomParam(result.room.code, result.room.vibe)
    setSession({ room: result.room, participantId: result.participant.id })
    return null
  }

  const handleLockInVibe = (input: Omit<ParticipantInput, 'lockedAt'>) => {
    if (!session) return
    const updated = lockInVibe(session.participantId, input)
    if (updated) {
      setSession({ ...session, room: updated })
    }
  }

  const handleUnlockVibe = () => {
    if (!session) return
    const updated = unlockVibe(session.participantId)
    if (updated) {
      setSession({ ...session, room: updated })
    }
  }

  const handleLeaveRoom = () => {
    if (!session) return
    leaveRoom({
      roomCode: session.room.code,
      participantId: session.participantId,
    })
    updateUrlRoomParam(null)
    setSession(null)
  }

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-background text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 left-1/2 h-80 w-[34rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute right-0 bottom-0 h-64 w-72 rounded-full bg-amber-500/8 blur-3xl" />
      </div>

      <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8 sm:px-6">
        {session ? (
          <LiveLobbyScreen
            room={session.room}
            currentParticipantId={session.participantId}
            onLockInVibe={handleLockInVibe}
            onUnlockVibe={handleUnlockVibe}
            onLeaveRoom={handleLeaveRoom}
          />
        ) : (
          <HomeSetupScreen
            initialRoomCode={inviteParams.roomCode}
            initialInviteVibe={inviteParams.vibe}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
          />
        )}
      </main>
    </div>
  )
}

export default App
