import { Check, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface LobbyStepperProps {
  participantCount: number
  isCurrentUserLocked: boolean
  allLockedIn: boolean
  isRevealed: boolean
}

const LOBBY_STAGES = [
  { id: 'invite', label: 'Invite' },
  { id: 'vibe', label: 'Your vibe' },
  { id: 'waiting', label: 'Waiting for group' },
  { id: 'reveal', label: 'Reveal' },
] as const

function deriveCurrentStage(props: LobbyStepperProps): number {
  if (props.isRevealed) return 3
  if (props.allLockedIn) return 3
  if (props.isCurrentUserLocked) return 2
  if (props.participantCount > 1) return 1
  return 0
}

export function LobbyStepper(props: LobbyStepperProps) {
  const activeIndex = deriveCurrentStage(props)

  return (
    <nav
      aria-label="Lobby progress"
      className="rounded-2xl border border-white/10 bg-card/65 px-3 py-2.5 backdrop-blur-xl sm:px-4"
    >
      <ol className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-between sm:gap-1.5">
        {LOBBY_STAGES.map((stage, index) => {
          const isCompleted =
            props.isRevealed ? index <= 3 : index < activeIndex
          const isCurrent = !props.isRevealed && index === activeIndex

          return (
            <li
              key={stage.id}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex min-w-0 items-center gap-1.5 sm:flex-1 sm:last:flex-none"
            >
              <div
                className={cn(
                  'flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition-colors sm:flex-none',
                  isCurrent
                    ? 'border-primary/60 bg-primary/15 text-foreground'
                    : isCompleted
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-white/8 bg-white/[0.02] text-muted-foreground',
                )}
              >
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold',
                    isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : isCompleted
                        ? 'bg-emerald-500/25 text-emerald-300'
                        : 'bg-white/10 text-muted-foreground',
                  )}
                >
                  {isCompleted ? <Check className="size-3" /> : index + 1}
                </span>
                <span className="truncate font-medium">{stage.label}</span>
              </div>

              {index < LOBBY_STAGES.length - 1 && (
                <ChevronRight
                  aria-hidden
                  className="hidden size-3.5 shrink-0 text-white/20 sm:block"
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
