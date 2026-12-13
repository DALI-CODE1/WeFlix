import { useEffect, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Clapperboard,
  Clock,
  Copy,
  Crown,
  Flame,
  LogOut,
  ShieldBan,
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
import { Separator } from '@/components/ui/separator'
import { GROUP_VIBE_MAP } from '@/features/room/constants'
import { buildInviteLink } from '@/lib/room-store'
import { cn } from '@/lib/utils'
import type { ParticipantStatus, RoomSession } from '@/types/room'

interface LiveLobbyScreenProps {
  room: RoomSession
  currentParticipantId: string
  onToggleStatus: (nextStatus: ParticipantStatus) => void
  onLeaveRoom: () => void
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
  onToggleStatus,
  onLeaveRoom,
}: LiveLobbyScreenProps) {
  const [copied, setCopied] = useState(false)
  const vibeMeta = GROUP_VIBE_MAP[room.vibe]

  const currentParticipant = room.participants.find(
    (participant) => participant.id === currentParticipantId,
  )
  const readyCount = room.participants.filter(
    (participant) => participant.status === 'ready',
  ).length
  const totalCount = room.participants.length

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

  const isReady = currentParticipant?.status === 'ready'

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-xl bg-primary/15 text-primary ring-1 ring-primary/30">
            <Clapperboard className="size-4" />
          </span>
          <div>
            <div className="text-sm font-semibold tracking-tight text-foreground">
              WeFlix Lobby
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
              Live room sync
            </div>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onLeaveRoom}
          className="text-muted-foreground hover:text-foreground"
        >
          <LogOut className="size-3.5" />
          Leave
        </Button>
      </header>

      <Card className="relative overflow-hidden border-white/10 bg-gradient-to-b from-card to-card/70 shadow-2xl shadow-black/50">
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
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/10 bg-background/60 px-4 py-5 text-center">
            <div
              data-testid="room-code"
              className="font-mono text-4xl font-bold tracking-[0.3em] text-foreground pl-[0.3em] select-all"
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
              'h-11 w-full font-semibold transition-all',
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

      <Card className="border-white/10 bg-card/85 backdrop-blur-xl">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Users className="size-4 text-primary" />
              Who&apos;s In
            </CardTitle>
            <Badge variant="secondary" className="font-mono text-xs">
              {readyCount}/{totalCount} Ready
            </Badge>
          </div>
          <CardDescription>
            Share the invite link so others can join — status updates in real time.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3">
          <ul className="space-y-2" aria-label="Room participants">
            {room.participants.map((participant) => {
              const isSelf = participant.id === currentParticipantId
              const participantReady = participant.status === 'ready'
              const initial = participant.nickname.charAt(0).toUpperCase() || '?'

              return (
                <li
                  key={participant.id}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors',
                    isSelf
                      ? 'border-primary/35 bg-primary/8'
                      : 'border-white/8 bg-background/45',
                  )}
                >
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

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {participant.nickname}
                        </span>
                        {isSelf && (
                          <span className="text-[11px] font-medium text-muted-foreground">
                            (You)
                          </span>
                        )}
                        {participant.isHost && (
                          <Crown
                            className="size-3.5 shrink-0 text-amber-400"
                            aria-label="Room host"
                          />
                        )}
                      </div>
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
                </li>
              )
            })}
          </ul>

          {currentParticipant && (
            <>
              <Separator className="bg-white/10" />
              <Button
                type="button"
                variant={isReady ? 'outline' : 'default'}
                size="lg"
                onClick={() => onToggleStatus(isReady ? 'waiting' : 'ready')}
                className={cn(
                  'h-10 w-full font-semibold',
                  isReady &&
                    'border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20',
                )}
              >
                {isReady ? 'Marked Ready — Tap to Switch to Waiting' : "I'm Ready to Pick"}
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card className="border-dashed border-white/15 bg-card/45">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Flame className="size-4 text-amber-400" />
                Mood Tonight
              </CardTitle>
              <Badge variant="secondary" className="text-[10px]">
                Milestone 2
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Pick the vibe, pacing, and runtime everyone is craving.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5 opacity-60">
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-muted-foreground">
                Cozy &amp; Smart
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-muted-foreground">
                Fast Thriller
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-muted-foreground">
                Under 110m
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-dashed border-white/15 bg-card/45">
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <ShieldBan className="size-4 text-rose-400" />
                Pick or Veto
              </CardTitle>
              <Badge variant="secondary" className="text-[10px]">
                Milestone 2
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Set hard dealbreakers (no horror, no subtitles, already seen).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-1.5 opacity-60">
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-muted-foreground">
                No Horror
              </span>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-muted-foreground">
                English Audio
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
