import { useEffect, useState } from 'react'
import { Loader2, LogOut } from 'lucide-react'
import { WeFlixLogo } from '@/components/WeFlixLogo'
import { ArcIntroScreen } from '@/features/onboarding/ArcIntroScreen'
import { GuestWizardScreen } from '@/features/onboarding/GuestWizardScreen'
import { HostWizardScreen } from '@/features/onboarding/HostWizardScreen'
import { IntroSplash } from '@/features/onboarding/IntroSplash'
import { RoleChoiceScreen } from '@/features/onboarding/RoleChoiceScreen'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { GROUP_VIBE_MAP } from '@/features/room/constants'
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

const ONBOARDING_SEEN_KEY = 'weflix:onboarding-seen'

function hasSeenOnboarding(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_SEEN_KEY) === 'true'
  } catch {
    return false
  }
}

export function App() {
  const [inviteParams, setInviteParams] = useState(() => readInviteParams())
  const [session, setSession] = useState<ActiveSessionState | null>(null)
  const [isRestoring, setIsRestoring] = useState(true)
  const [showSplash, setShowSplash] = useState(false)
  const [splashWithSound, setSplashWithSound] = useState(false)
  const [showArcIntro, setShowArcIntro] = useState(false)
  const [entryView, setEntryView] = useState<'role' | 'host' | 'guest'>(() =>
    inviteParams.roomCode.length === 4 ? 'guest' : 'role',
  )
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
      } else if (!inviteParams.roomCode && !hasSeenOnboarding()) {
        setShowSplash(true)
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
    setInviteParams({ roomCode: '', vibe: undefined })
    setEntryView('role')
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

  const finishOnboarding = () => {
    try {
      window.localStorage.setItem(ONBOARDING_SEEN_KEY, 'true')
    } catch {
      // Ignore storage quota errors.
    }
    setShowSplash(false)
    setShowArcIntro(false)
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden bg-background text-foreground">
      {showSplash && (
        <IntroSplash
          withSound={splashWithSound}
          onComplete={() => {
            setShowSplash(false)
            setSplashWithSound(false)
            setShowArcIntro(true)
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 left-1/2 h-80 w-[34rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute right-0 bottom-0 h-64 w-72 rounded-full bg-amber-500/8 blur-3xl" />
      </div>

      <header className="relative z-10 border-b border-white/8 bg-background/45 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <a
            href="/"
            className="flex min-h-11 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="WeFlix home"
          >
            <WeFlixLogo variant="full" size="sm" />
          </a>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Badge
              variant="outline"
              className={
                isSupabaseConfigured
                  ? 'gap-1.5 border-emerald-500/30 bg-emerald-500/8 text-emerald-300'
                  : 'border-white/10 bg-white/5 text-muted-foreground'
              }
            >
              {isSupabaseConfigured && (
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
              )}
              {isSupabaseConfigured ? 'Live' : 'Demo'}
            </Badge>
            {session && (
              <>
                <Badge
                  variant="outline"
                  className="gap-1.5 border-white/10 bg-white/5 font-normal text-muted-foreground"
                >
                  <span className="hidden sm:inline">Room</span>
                  <span className="font-mono font-semibold tracking-wider text-foreground">
                    {session.room.code}
                  </span>
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Leave room"
                  title="Leave room"
                  disabled={isLeaving || isRevealing}
                  onClick={() => void handleLeaveRoom()}
                  className="min-h-11 min-w-11 px-2.5 text-muted-foreground hover:text-foreground sm:w-auto sm:px-3"
                >
                  {isLeaving ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <LogOut className="size-4" />
                  )}
                  <span className="hidden sm:inline">
                    {isLeaving ? 'Leaving...' : 'Leave'}
                  </span>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        {isRestoring ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <WeFlixLogo variant="icon" size="lg" />
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-primary" />
              Loading your room...
            </div>
          </div>
        ) : session ? (
          <LiveLobbyScreen
            room={session.room}
            currentParticipantId={session.participantId}
            isLeaving={isLeaving}
            isRevealing={isRevealing}
            vibeError={vibeError}
            revealError={revealError}
            syncError={syncError}
            onRetrySync={handleRetrySync}
            onLockInVibe={handleLockInVibe}
            onUnlockVibe={handleUnlockVibe}
            onRevealMovies={handleRevealMovies}
            isSyncingVibe={isSyncingVibe}
          />
        ) : showArcIntro ? (
          <ArcIntroScreen
            onContinue={finishOnboarding}
            onSkip={finishOnboarding}
            onReplayWithSound={() => {
              setSplashWithSound(true)
              setShowSplash(true)
            }}
          />
        ) : entryView === 'role' ? (
          <RoleChoiceScreen
            isRealtimeMode={isSupabaseConfigured}
            onSelectHost={() => setEntryView('host')}
            onSelectGuest={() => setEntryView('guest')}
            onBackToIntro={() => setShowArcIntro(true)}
            onReplayIntro={() => {
              setSplashWithSound(false)
              setShowSplash(true)
            }}
          />
        ) : entryView === 'host' ? (
          <HostWizardScreen
            onBackToRoleChoice={() => setEntryView('role')}
            onCreateRoom={handleCreateRoom}
          />
        ) : (
          <GuestWizardScreen
            initialRoomCode={inviteParams.roomCode}
            initialInviteVibe={inviteParams.vibe}
            onBackToRoleChoice={() => setEntryView('role')}
            onJoinRoom={handleJoinRoom}
          />
        )}
      </main>

      <footer className="relative z-10 border-t border-white/8">
        <div className="mx-auto w-full max-w-7xl px-4 py-4 text-center text-[11px] text-muted-foreground/75 sm:px-6 lg:px-8">
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </div>
      </footer>
    </div>
  )
}

export default App
