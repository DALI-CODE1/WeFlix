import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Clapperboard,
  Heart,
  Home,
  Loader2,
  Sparkles,
  Ticket,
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { GROUP_VIBE_OPTIONS } from '@/features/room/constants'
import { normalizeRoomCode } from '@/lib/room-store'
import { cn } from '@/lib/utils'
import type { GroupVibe } from '@/types/room'

const VIBE_ICONS: Record<GroupVibe, typeof Users> = {
  friends: Users,
  partner: Heart,
  family: Home,
  mixed: Sparkles,
}

interface HomeSetupScreenProps {
  initialRoomCode?: string
  initialInviteVibe?: GroupVibe
  isRealtimeMode: boolean
  onCreateRoom: (params: {
    nickname: string
    vibe: GroupVibe
  }) => Promise<string | null>
  onJoinRoom: (params: {
    code: string
    nickname: string
    fallbackVibe?: GroupVibe
  }) => Promise<string | null>
}

export function HomeSetupScreen({
  initialRoomCode = '',
  initialInviteVibe,
  isRealtimeMode,
  onCreateRoom,
  onJoinRoom,
}: HomeSetupScreenProps) {
  const [nickname, setNickname] = useState('')
  const [selectedVibe, setSelectedVibe] = useState<GroupVibe>('friends')
  const [roomCode, setRoomCode] = useState(() => normalizeRoomCode(initialRoomCode))
  const [createError, setCreateError] = useState<string | null>(null)
  const [joinError, setJoinError] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<'create' | 'join' | null>(null)

  const isBusy = pendingAction !== null

  const handleStartRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBusy) return

    const trimmed = nickname.trim()
    if (!trimmed) {
      setCreateError('Add your nickname so everyone knows who started the room.')
      return
    }

    setCreateError(null)
    setJoinError(null)
    setPendingAction('create')
    const error = await onCreateRoom({ nickname: trimmed, vibe: selectedVibe })
    setPendingAction(null)
    if (error) {
      setCreateError(error)
    }
  }

  const handleJoinRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBusy) return

    const normalized = normalizeRoomCode(roomCode)
    if (normalized.length !== 4) {
      setJoinError('Enter the 4-character room code.')
      return
    }
    const trimmed = nickname.trim()
    if (!trimmed) {
      setJoinError('Enter a nickname before joining.')
      return
    }

    setJoinError(null)
    setCreateError(null)
    setPendingAction('join')
    const error = await onJoinRoom({
      code: normalized,
      nickname: trimmed,
      fallbackVibe: initialInviteVibe,
    })
    setPendingAction(null)
    if (error) {
      setJoinError(error)
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-3 pt-2 text-center">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 backdrop-blur-md">
          <span className="flex size-7 items-center justify-center rounded-full bg-primary/15 text-primary ring-1 ring-primary/30">
            <Clapperboard className="size-4" />
          </span>
          <span className="text-base font-semibold tracking-tight text-foreground">
            WeFlix
          </span>
          <Badge
            variant="secondary"
            className={cn(
              'text-[10px] tracking-wider',
              isRealtimeMode
                ? 'uppercase'
                : 'border border-white/10 bg-white/5 text-muted-foreground',
            )}
          >
            {isRealtimeMode ? 'Live' : 'Local demo mode'}
          </Badge>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Pick one movie. Zero debate.
          </h1>
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">
            End group movie night arguments in minutes — no accounts or sign-ups required.
          </p>
        </div>
      </header>

      <Card className="border-white/10 bg-card/85 shadow-2xl shadow-black/40 backdrop-blur-xl">
        <CardHeader className="pb-1">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold">Start a Movie Room</CardTitle>
            <span className="text-xs text-muted-foreground">Host setup</span>
          </div>
          <CardDescription>
            Choose who is watching tonight and generate a 4-character room code.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleStartRoom} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="host-nickname">Your nickname</Label>
              <Input
                id="host-nickname"
                value={nickname}
                disabled={isBusy}
                onChange={(event) => {
                  setNickname(event.target.value)
                  if (createError) setCreateError(null)
                  if (joinError) setJoinError(null)
                }}
                placeholder="e.g. Alex"
                maxLength={24}
                autoComplete="nickname"
                className="min-h-[44px] border-white/10 bg-background/60 px-3"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Group Vibe</Label>
                <span className="text-xs text-muted-foreground">Tailors picks</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Group Vibe">
                {GROUP_VIBE_OPTIONS.map((option) => {
                  const Icon = VIBE_ICONS[option.id]
                  const isSelected = selectedVibe === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={isBusy}
                      onClick={() => setSelectedVibe(option.id)}
                      className={cn(
                        'group flex min-h-[44px] flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
                        isSelected
                          ? 'border-primary/70 bg-primary/12 shadow-sm shadow-primary/15'
                          : 'border-white/10 bg-background/40 hover:border-white/20 hover:bg-white/5',
                      )}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span
                          className={cn(
                            'flex size-7 items-center justify-center rounded-lg border transition-colors',
                            isSelected
                              ? 'border-primary/40 bg-primary/20 text-primary'
                              : 'border-white/10 bg-white/5 text-muted-foreground group-hover:text-foreground',
                          )}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <span
                          className={cn(
                            'size-2 rounded-full transition-all',
                            isSelected ? 'scale-100 bg-primary' : 'scale-75 bg-white/15',
                          )}
                        />
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-sm font-medium leading-tight text-foreground">
                          {option.label}
                        </div>
                        <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                          {option.description}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {createError && (
              <p className="text-xs font-medium text-destructive" role="alert">
                {createError}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={isBusy}
              className="min-h-[44px] w-full text-sm font-semibold"
            >
              {pendingAction === 'create' ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creating room...
                </>
              ) : (
                <>
                  Start Movie Room
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3 px-2">
        <Separator className="flex-1 bg-white/10" />
        <span className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          or join
        </span>
        <Separator className="flex-1 bg-white/10" />
      </div>

      <Card className="border-white/10 bg-card/70 backdrop-blur-xl">
        <CardHeader className="pb-1">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Ticket className="size-4 text-primary" />
              Join with Code
            </CardTitle>
            {initialRoomCode && (
              <Badge variant="outline" className="border-primary/40 text-primary">
                Invite detected
              </Badge>
            )}
          </div>
          <CardDescription>
            Got a 4-character code from a friend? Jump straight into their lobby.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleJoinRoom} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[140px_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="join-code">Room code</Label>
                <Input
                  id="join-code"
                  value={roomCode}
                  disabled={isBusy}
                  onChange={(event) => {
                    setRoomCode(normalizeRoomCode(event.target.value))
                    if (joinError) setJoinError(null)
                  }}
                  placeholder="W7K4"
                  maxLength={4}
                  inputMode="text"
                  autoCapitalize="characters"
                  className="min-h-[44px] border-white/10 bg-background/60 text-center font-mono text-base font-semibold tracking-[0.3em] uppercase"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="join-nickname">Your nickname</Label>
                <Input
                  id="join-nickname"
                  value={nickname}
                  disabled={isBusy}
                  onChange={(event) => {
                    setNickname(event.target.value)
                    if (joinError) setJoinError(null)
                    if (createError) setCreateError(null)
                  }}
                  placeholder="e.g. Jordan"
                  maxLength={24}
                  autoComplete="nickname"
                  className="min-h-[44px] border-white/10 bg-background/60 px-3"
                />
              </div>
            </div>

            {joinError && (
              <p className="text-xs font-medium text-destructive" role="alert">
                {joinError}
              </p>
            )}

            <Button
              type="submit"
              variant="secondary"
              size="lg"
              disabled={isBusy}
              className="min-h-[44px] w-full border border-white/10 font-medium hover:bg-secondary/80"
            >
              {pendingAction === 'join' ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Joining lobby...
                </>
              ) : (
                'Join Lobby'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
