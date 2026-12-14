import { useEffect, useState } from 'react'
import { Clapperboard, Loader2 } from 'lucide-react'
import { GROUP_VIBE_MAP } from '@/features/room/constants'
import { HomeSetupScreen } from '@/features/room/HomeSetupScreen'
import { LiveLobbyScreen } from '@/features/room/LiveLobbyScreen'
import {
  createRoom,
  fetchRoomById,
  joinRoom,
  leaveRoom,
  lockInVibe,
  normalizeRoomCode,
  restoreSession,
  revealMovies,
  saveMembership,
  subscribeToRoom,
  unlockVibe,
} from '@/lib/room-store'
import { isSupabaseConfigured } from '@/lib/supabase'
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
    if (!isSupabaseConfigured && vibe) {
      url.searchParams.set('vibe', vibe)
    } else {
      url.searchParams.delete('vibe')
    }
  }
  window.history.replaceState({}, '', url.toString())
}

interface ActiveSessionState {
  room: RoomSession
  participantId: string
}

export function App() {
  const [inviteParams] = useState(() => readInviteParams())
  const [session, setSession] = useState<ActiveSessionState | null>(null)
  const [isRestoring, setIsRestoring] = useState(true)
  const [isSyncingVibe, setIsSyncingVibe] = useState(false)
  const [isRevealing, setIsRevealing] = useState(false)
  const [isLeaving, setIsLeaving] = useState(false)
  const [vibeError, setVibeError] = useState<string | null>(null)
  const [revealError, setRevealError] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    const init = async () => {
      const restored = await restoreSession(inviteParams.roomCode || undefined)
      if (!active) return
      if (restored) {
        updateUrlRoomParam(restored.room.code, restored.room.vibe)
        setSession(restored)
      }
      setIsRestoring(false)
    }

    void init()
    return () => {
      active = false
    }
  }, [inviteParams.roomCode])

  const activeRoomId = session?.room.id ?? null
  const activeRoomCode = session?.room.code ?? null

  useEffect(() => {
    if (!activeRoomId || !activeRoomCode) return undefined

    return subscribeToRoom({
      roomId: activeRoomId,
      roomCode: activeRoomCode,
      onChange: (updatedRoom) => {
        setSession((prev) => {
          if (!prev) return null
          if (!updatedRoom) {
            saveMembership(null)
            updateUrlRoomParam(null)
            return null
          }
          const stillExists = updatedRoom.participants.some(
            (participant) => participant.id === prev.participantId,
          )
          if (!stillExists) {
            saveMembership(null)
            updateUrlRoomParam(null)
            return null
          }
          return { ...prev, room: updatedRoom }
        })
      },
      onError: (err) => {
        setSyncError(err)
      },
    })
  }, [activeRoomId, activeRoomCode])

  const handleCreateRoom = async (params: {
    nickname: string
    vibe: GroupVibe
  }): Promise<string | null> => {
    const result = await createRoom(params)
    if (!result.ok) {
      return result.error
    }

    setVibeError(null)
    setRevealError(null)
    setSyncError(null)
    updateUrlRoomParam(result.data.room.code, result.data.room.vibe)
    setSession(result.data)
    return null
  }

  const handleJoinRoom = async (params: {
    code: string
    nickname: string
    fallbackVibe?: GroupVibe
  }): Promise<string | null> => {
    const result = await joinRoom({
      code: params.code,
      nickname: params.nickname,
      fallbackVibe: isSupabaseConfigured ? undefined : params.fallbackVibe,
    })
    if (!result.ok) {
      return result.error
    }

    setVibeError(null)
    setRevealError(null)
    setSyncError(null)
    updateUrlRoomParam(result.data.room.code, result.data.room.vibe)
    setSession(result.data)
    return null
  }

  const handleLockInVibe = async (
    input: Omit<ParticipantInput, 'lockedAt'>,
  ): Promise<void> => {
    if (!session || isSyncingVibe) return
    setVibeError(null)
    setIsSyncingVibe(true)
    const result = await lockInVibe(
      session.participantId,
      input,
      session.room.id,
    )
    setIsSyncingVibe(false)

    if (!result.ok) {
      setVibeError(result.error)
      return
    }
    setSyncError(null)
    setSession({ ...session, room: result.data })
  }

  const handleUnlockVibe = async (): Promise<void> => {
    if (!session || isSyncingVibe) return
    setVibeError(null)
    setIsSyncingVibe(true)
    const result = await unlockVibe(session.participantId, session.room.id)
    setIsSyncingVibe(false)

    if (!result.ok) {
      setVibeError(result.error)
      return
    }
    setSyncError(null)
    setSession({ ...session, room: result.data })
  }

  const handleRevealMovies = async (regenerate = false): Promise<void> => {
    if (!session || isRevealing) return
    setRevealError(null)
    setIsRevealing(true)
    const result = await revealMovies({
      roomId: session.room.id,
      roomCode: session.room.code,
      participantId: session.participantId,
      regenerate,
    })
    setIsRevealing(false)

    if (!result.ok) {
      setRevealError(result.error)
      return
    }

    setSyncError(null)
    setRevealError(null)
    setSession({ ...session, room: result.data })
  }

  const handleLeaveRoom = async (): Promise<void> => {
    if (!session || isLeaving) return
    setSyncError(null)
    setVibeError(null)
    setRevealError(null)
    setIsLeaving(true)
    const result = await leaveRoom({
      roomId: session.room.id,
      roomCode: session.room.code,
      participantId: session.participantId,
    })
    setIsLeaving(false)

    if (!result.ok) {
      setSyncError(result.error)
      return
    }

    updateUrlRoomParam(null)
    setSession(null)
  }

  const handleRetrySync = async (): Promise<void> => {
    if (!session) return
    const result = await fetchRoomById(session.room.id)
    if (!result.ok) {
      setSyncError(result.error)
      return
    }
    setSyncError(null)
    if (!result.data) {
      saveMembership(null)
      updateUrlRoomParam(null)
      setSession(null)
      return
    }
    setSession({ ...session, room: result.data })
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
        {isRestoring ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30">
              <Clapperboard className="size-5" />
            </span>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-primary" />
              Loading your room...
            </div>
          </div>
        ) : session ? (
          <LiveLobbyScreen
            room={session.room}
            currentParticipantId={session.participantId}
            isRealtimeMode={isSupabaseConfigured}
            isSyncingVibe={isSyncingVibe}
            isRevealing={isRevealing}
            isLeaving={isLeaving}
            vibeError={vibeError}
            revealError={revealError}
            syncError={syncError}
            onRetrySync={handleRetrySync}
            onLockInVibe={handleLockInVibe}
            onUnlockVibe={handleUnlockVibe}
            onRevealMovies={handleRevealMovies}
            onLeaveRoom={handleLeaveRoom}
          />
        ) : (
          <HomeSetupScreen
            initialRoomCode={inviteParams.roomCode}
            initialInviteVibe={inviteParams.vibe}
            isRealtimeMode={isSupabaseConfigured}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
          />
        )}
      </main>
    </div>
  )
}

export default App
