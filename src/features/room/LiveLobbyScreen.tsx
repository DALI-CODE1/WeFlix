import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Film,
  PartyPopper,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { GROUP_VIBE_MAP, MOOD_TAG_MAP } from '@/features/room/constants'
import { LobbyStepper } from '@/features/room/LobbyStepper'
import { MOOD_TAG_ICONS } from '@/features/room/mood-icons'
import {
  MovieRevealSection,
  RevealLoadingCard,
} from '@/features/room/MovieRevealSection'
import {
  getLobbyMascotQuip,
  getMovieMascotQuip,
} from '@/features/room/mascot-quips'
import {
  RoomMascot,
  type MascotReaction,
  type RoomMascotState,
} from '@/features/room/RoomMascot'
import {
  YourVibeCard,
  type MascotDraftSignal,
} from '@/features/room/YourVibeCard'
import {
  MAX_RECOMMENDATION_GENERATIONS,
  buildInviteLink,
} from '@/lib/room-store'
import { cn } from '@/lib/utils'
import {
  getParticipantStatus,
  type ParticipantInput,
  type RoomSession,
} from '@/types/room'

interface LiveLobbyScreenProps {
  room: RoomSession
  currentParticipantId: string
  isSyncingVibe?: boolean
  isRevealing?: boolean
  isLeaving?: boolean
  vibeError?: string | null
  revealError?: string | null
  syncError?: string | null
  onRetrySync?: () => Promise<void>
  onLockInVibe: (input: Omit<ParticipantInput, 'lockedAt'>) => Promise<void>
  onUnlockVibe: () => Promise<void>
  onRevealMovies: (regenerate?: boolean) => Promise<void>
}

async function copyTextToClipboard(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fall back to execCommand below when Clipboard API is restricted.
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    return copied
  } catch {
    return false
  }
}

export function LiveLobbyScreen({
  room,
  currentParticipantId,
  isSyncingVibe = false,
  isRevealing = false,
  isLeaving = false,
  vibeError = null,
  revealError = null,
  syncError = null,
  onRetrySync,
  onLockInVibe,
  onUnlockVibe,
  onRevealMovies,
}: LiveLobbyScreenProps) {
  const [copied, setCopied] = useState(false)
  const [isRetrying, setIsRetrying] = useState(false)
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true
    return window.matchMedia('(min-width: 1024px)').matches
  })
  const [draftReaction, setDraftReaction] = useState<{
    state: RoomMascotState
    reaction: MascotReaction | null
    message?: string
  } | null>(null)
  const reactionTimerRef = useRef<number>(0)
  const [isSleeping, setIsSleeping] = useState(false)
  const [isCelebratingReveal, setIsCelebratingReveal] = useState(false)
  const sleepTimerRef = useRef<number>(0)
  const prevRevealedRef = useRef(
    room.status === 'revealed' && room.recommendations.length > 0,
  )
  const prevGenerationRef = useRef(room.recommendationGeneration)
  const vibeMeta = GROUP_VIBE_MAP[room.vibe]

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    return () => window.clearTimeout(reactionTimerRef.current)
  }, [])

  const currentParticipant = room.participants.find(
    (participant) => participant.id === currentParticipantId,
  )
  const hostParticipant = room.participants.find(
    (participant) => participant.isHost,
  )
  const isHost = Boolean(currentParticipant?.isHost)
  const isRevealed =
    room.status === 'revealed' && room.recommendations.length > 0

  const lockedCount = room.participants.filter(
    (participant) => getParticipantStatus(participant) === 'ready',
  ).length
  const totalCount = room.participants.length
  const progressPercent =
    totalCount > 0 ? Math.round((lockedCount / totalCount) * 100) : 0
  const allLockedIn = totalCount > 0 && lockedCount === totalCount
  const lobbyQuip = getLobbyMascotQuip(room)

  const resetSleepTimer = useCallback(() => {
    setIsSleeping(false)
    window.clearTimeout(sleepTimerRef.current)
    if (isRevealed || isRevealing) return
    sleepTimerRef.current = window.setTimeout(() => {
      setIsSleeping(true)
    }, 60_000)
  }, [isRevealed, isRevealing])

  useEffect(() => {
    resetSleepTimer()
    return () => window.clearTimeout(sleepTimerRef.current)
  }, [resetSleepTimer, totalCount, lockedCount, room.updatedAt])

  // Brief celebratory handover (~950ms) when a new reveal or regeneration lands.
  useEffect(() => {
    const didNewlyReveal = !prevRevealedRef.current && isRevealed
    const didAdvanceGeneration =
      isRevealed && room.recommendationGeneration > prevGenerationRef.current

    prevRevealedRef.current = isRevealed
    prevGenerationRef.current = room.recommendationGeneration

    if (!didNewlyReveal && !didAdvanceGeneration) return undefined

    setIsCelebratingReveal(true)
    const timer = window.setTimeout(() => {
      setIsCelebratingReveal(false)
    }, 950)
    return () => window.clearTimeout(timer)
  }, [isRevealed, room.recommendationGeneration])

  const handleMascotSignal = useCallback(
    (signal: MascotDraftSignal) => {
      window.clearTimeout(reactionTimerRef.current)
      resetSleepTimer()

      if (signal.kind === 'cleared' || signal.kind === 'unlocked') {
        setDraftReaction(null)
        return
      }

      if (signal.kind === 'locked') {
        const wouldCompleteGroup =
          !currentParticipant?.input && lockedCount + 1 >= totalCount
        setDraftReaction({
          state: 'celebrating',
          reaction: 'celebrate',
          message: wouldCompleteGroup
            ? "Everyone's in!"
            : 'Locked in. Now we wait for the others.',
        })
        reactionTimerRef.current = window.setTimeout(() => {
          setDraftReaction(null)
        }, 1600)
        return
      }

      if (signal.kind === 'craving-typed') {
        setDraftReaction({
          state: 'thinking',
          reaction: 'tilt',
          message: 'Ooh, noted.',
        })
      } else if (signal.kind === 'veto-typed') {
        setDraftReaction({
          state: 'watching',
          reaction: 'nod',
          message: 'Got it. Never that one.',
        })
      } else if (signal.kind === 'mood-select') {
        switch (signal.mood) {
          case 'make-me-laugh':
            setDraftReaction({
              state: 'watching',
              reaction: 'bounce',
              message: 'Haha, love a good laugh.',
            })
            break
          case 'pure-action':
          case 'edge-of-my-seat':
            setDraftReaction({
              state: 'watching',
              reaction: 'shake',
              message: 'Ooh, turning up the tension!',
            })
            break
          case 'chill-and-easy':
            setDraftReaction({
              state: 'watching',
              reaction: 'sway',
              message: 'Cozy mode activated.',
            })
            break
          case 'mind-bending-twist':
            setDraftReaction({
              state: 'thinking',
              reaction: 'tilt',
              message: 'Ooh, plot twists...',
            })
            break
          case 'emotional':
            setDraftReaction({
              state: 'watching',
              reaction: 'blink',
              message: 'Bringing the feels tonight.',
            })
            break
        }
      }

      reactionTimerRef.current = window.setTimeout(() => {
        setDraftReaction(null)
      }, 650)
    },
    [currentParticipant?.input, lockedCount, totalCount, resetSleepTimer],
  )

  const groupMascotStatus: { state: RoomMascotState; message: string } = (() => {
    if (revealError) {
      return {
        state: 'sleeping',
        message: 'Oops — hit a snag finding movies. Try hitting retry below.',
      }
    }
    if (isSleeping) {
      return {
        state: 'sleeping',
        message: 'Snoozing while we wait — move closer to wake me.',
      }
    }
    if (allLockedIn) {
      return {
        state: 'celebrating',
        message: isHost
          ? "Everyone's in. Hit reveal when ready."
          : "Everyone's in. Waiting for the host…",
      }
    }
    if (totalCount <= 1) {
      return {
        state: 'idle',
        message: `Invite your people — I'm lonely. (Code: ${room.code})`,
      }
    }
    return {
      state: 'watching',
      message: `${lockedCount} of ${totalCount} locked in…`,
    }
  })()
  const mascotState: RoomMascotState = isRevealing
    ? 'working'
    : isCelebratingReveal
      ? 'celebrating'
      : revealError
        ? 'sleeping'
        : draftReaction?.state ??
          (isRevealed ? 'watching' : groupMascotStatus.state)
  const mascotMessage =
    isRevealing
      ? "Working through everyone's picks…"
      : isCelebratingReveal
        ? room.recommendationGeneration > 1
          ? 'Fresh Top 3 ready — enjoy the show!'
          : 'Ta-da! Here are your Top 3 picks!'
        : revealError
          ? groupMascotStatus.message
          : draftReaction?.message ??
            (isRevealed
              ? getMovieMascotQuip(room.recommendations)
              : `${groupMascotStatus.message} ${lobbyQuip}`)
  const mascotReaction = isRevealing
    ? null
    : isCelebratingReveal
      ? 'celebrate'
      : draftReaction?.reaction ?? null

  useEffect(() => {
    if (!copied) return undefined
    const timer = window.setTimeout(() => setCopied(false), 2200)
    return () => window.clearTimeout(timer)
  }, [copied])

  const handleCopyInvite = async () => {
    const inviteUrl = buildInviteLink(room.code, room.vibe)
    const didCopy = await copyTextToClipboard(inviteUrl)
    if (didCopy) {
      setCopied(true)
    }
  }

  const handleRetry = async () => {
    if (!onRetrySync || isRetrying) return
    setIsRetrying(true)
    await onRetrySync()
    setIsRetrying(false)
  }

  return (
    <div className="space-y-5">
      {isDesktop && (
        <RoomMascot
          state={mascotState}
          reaction={mascotReaction}
          message={mascotMessage}
          roamAcrossViewport
          onWake={resetSleepTimer}
        />
      )}

      <LobbyStepper
        participantCount={totalCount}
        isCurrentUserLocked={Boolean(currentParticipant?.input)}
        allLockedIn={allLockedIn}
        isRevealed={isRevealed}
      />

      {syncError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{syncError}</span>
          </div>
          {onRetrySync && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRetrying}
              onClick={handleRetry}
              className="min-h-[36px] shrink-0 border-destructive/40 bg-background/50 text-foreground hover:bg-background"
            >
              <RefreshCw
                className={cn('size-3.5', isRetrying && 'animate-spin')}
              />
              Retry
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6">
      <aside className="contents lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-5 lg:self-start">
      <Card className="order-1 relative overflow-hidden border-white/10 bg-gradient-to-b from-card to-card/70 shadow-2xl shadow-black/50 lg:order-none">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />

        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              Room Code
            </span>
            <Badge
              variant="outline"
              className={cn('border font-medium', vibeMeta.badgeTone)}
            >
              {vibeMeta.label}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-background/60 px-4 py-4 text-center">
            <div
              data-testid="room-code"
              className="pl-[0.3em] font-mono text-4xl font-bold tracking-[0.3em] text-foreground select-all"
            >
              {room.code}
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {vibeMeta.description}
            </p>
          </div>

          <Button
            type="button"
            variant={copied ? 'secondary' : 'default'}
            size="lg"
            onClick={handleCopyInvite}
            className={cn(
              'min-h-[44px] w-full font-semibold transition-all',
              copied &&
                'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20',
            )}
          >
            {copied ? (
              <>
                <Check className="size-4" />
                Invite Link Copied
              </>
            ) : (
              <>
                <Copy className="size-4" />
                Copy Invite Link
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      <Card className="order-4 border-white/10 bg-card/85 backdrop-blur-xl lg:order-none">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Users className="size-4 text-primary" />
              Who&apos;s In
            </CardTitle>
            <Badge variant="secondary" className="font-mono text-xs">
              {lockedCount} of {totalCount} locked in
            </Badge>
          </div>
          <CardDescription>
            Share the invite link so others can join — vibes sync live as people lock in.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Progress
              value={progressPercent}
              aria-label="Group lock-in progress"
              className="h-2 bg-white/10"
            />
          </div>

          <ul className="space-y-2.5" aria-label="Room participants">
            {room.participants.map((participant) => {
              const isSelf = participant.id === currentParticipantId
              const status = getParticipantStatus(participant)
              const participantReady = status === 'ready'
              const initial = participant.nickname.charAt(0).toUpperCase() || '?'
              const locked = participant.input

              return (
                <li
                  key={participant.id}
                  className={cn(
                    'space-y-2.5 rounded-xl border px-3 py-3 transition-colors',
                    isSelf
                      ? 'border-primary/35 bg-primary/8'
                      : 'border-white/8 bg-background/45',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                          participantReady
                            ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                            : 'bg-white/10 text-foreground ring-1 ring-white/15',
                        )}
                      >
                        {initial}
                      </span>

                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {participant.nickname}
                        </span>
                        {isSelf && (
                          <Badge
                            variant="outline"
                            className="border-primary/40 bg-primary/10 px-1.5 text-[10px] text-primary"
                          >
                            You
                          </Badge>
                        )}
                        {participant.isHost && (
                          <Badge
                            variant="outline"
                            className="gap-1 border-amber-500/35 bg-amber-500/10 px-1.5 text-[10px] text-amber-300"
                          >
                            <Crown className="size-2.5" />
                            Host
                          </Badge>
                        )}
                      </div>
                    </div>

                    <Badge
                      variant="outline"
                      className={cn(
                        'shrink-0 gap-1 border px-2.5 py-0.5 text-[11px] font-medium',
                        participantReady
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-300',
                      )}
                    >
                      {participantReady ? (
                        <>
                          <CheckCircle2 className="size-3" />
                          Ready
                        </>
                      ) : (
                        <>
                          <Clock className="size-3" />
                          Waiting
                        </>
                      )}
                    </Badge>
                  </div>

                  {locked && (
                    <div className="space-y-2 border-t border-white/8 pt-2">
                      <div className="flex flex-wrap gap-1.5">
                        {locked.moodTags.map((tagId) => {
                          const option = MOOD_TAG_MAP[tagId]
                          const Icon = MOOD_TAG_ICONS[tagId]
                          if (!option) return null
                          return (
                            <Badge
                              key={tagId}
                              variant="secondary"
                              className="gap-1 border border-white/10 bg-white/6 px-2 text-[11px] font-normal text-foreground"
                            >
                              <Icon className="size-3 text-primary" />
                              {option.label}
                            </Badge>
                          )
                        })}
                      </div>

                      {locked.craving && (
                        <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                          <Film className="mt-0.5 size-3.5 shrink-0 text-primary/80" />
                          <span className="break-words text-foreground/90">
                            {locked.craving}
                          </span>
                        </div>
                      )}

                      {locked.veto && (
                        <div className="flex items-start gap-1.5 text-xs text-amber-200/90">
                          <Ban className="mt-0.5 size-3.5 shrink-0 text-amber-400" />
                          <span className="break-words">{locked.veto}</span>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </CardContent>
      </Card>
      </aside>

      {currentParticipant && (
        <div className="order-3 lg:col-start-1 lg:row-start-1 lg:order-none">
          <YourVibeCard
            lockedInput={currentParticipant.input}
            isReadOnly={isRevealed}
            isSubmitting={isSyncingVibe || isLeaving || isRevealing}
            errorMessage={vibeError}
            onMascotSignal={handleMascotSignal}
            onLockIn={onLockInVibe}
            onUnlock={onUnlockVibe}
          />
        </div>
      )}

      <div className="order-2 space-y-4 lg:col-start-1 lg:row-start-2 lg:order-none">
        {isRevealed ? (
          <>
            {!isDesktop && (
              <RoomMascot
                state={mascotState}
                reaction={mascotReaction}
                message={mascotMessage}
                compact
              />
            )}
            <MovieRevealSection
              recommendations={room.recommendations}
              generation={room.recommendationGeneration}
              maxGenerations={MAX_RECOMMENDATION_GENERATIONS}
              isHost={isHost}
              isRegenerating={isRevealing}
              errorMessage={revealError}
              onRegenerate={() => onRevealMovies(true)}
            />
          </>
        ) : (
          <>
            {!isDesktop && (
              <RoomMascot
                state={mascotState}
                reaction={mascotReaction}
                compact
                onWake={resetSleepTimer}
                message={mascotMessage}
              />
            )}

            {allLockedIn &&
              (isRevealing ? (
                <RevealLoadingCard />
              ) : (
                <Card className="border-emerald-500/35 bg-gradient-to-br from-emerald-500/15 via-card/90 to-primary/10 shadow-xl shadow-black/40">
                  <CardContent className="space-y-3 pt-4">
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/20 text-emerald-300">
                        <PartyPopper className="size-4" />
                      </span>
                      <div className="space-y-0.5">
                        <h2 className="text-sm font-semibold text-foreground">
                          Everyone is locked in
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          {isHost
                            ? `All ${totalCount} ${totalCount === 1 ? 'person has' : 'people have'} shared their moods and vetoes. Ready to reveal.`
                            : `Waiting for ${hostParticipant?.nickname ?? 'the host'} to reveal your Top 3 movies...`}
                        </p>
                      </div>
                    </div>

                    {revealError && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                      >
                        <AlertCircle className="size-4 shrink-0" />
                        <span>{revealError}</span>
                      </div>
                    )}

                    {isHost && (
                      <Button
                        type="button"
                        size="lg"
                        disabled={isRevealing || isLeaving}
                        onClick={() => void onRevealMovies(false)}
                        className="min-h-[44px] w-full font-semibold"
                      >
                        <Sparkles className="size-4" />
                        {revealError ? 'Retry reveal' : 'Reveal our movies'}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
          </>
        )}
      </div>
      </div>
    </div>
  )
}
