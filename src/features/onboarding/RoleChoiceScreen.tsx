import { ArrowLeft, ArrowRight, Crown, HelpCircle, KeyRound } from 'lucide-react'
import { WeFlixLogo } from '@/components/WeFlixLogo'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface RoleChoiceScreenProps {
  isRealtimeMode: boolean
  onSelectHost: () => void
  onSelectGuest: () => void
  onBackToIntro: () => void
  onReplayIntro: () => void
}

export function RoleChoiceScreen({
  isRealtimeMode,
  onSelectHost,
  onSelectGuest,
  onBackToIntro,
  onReplayIntro,
}: RoleChoiceScreenProps) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-8 py-4 sm:py-8">
      <div className="flex flex-col items-center gap-4 text-center">
        <WeFlixLogo variant="full" size="lg" />

        <Badge
          variant="outline"
          className={cn(
            'gap-1.5 px-2.5 py-1 text-xs',
            isRealtimeMode
              ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-300'
              : 'border-white/10 bg-white/5 text-muted-foreground',
          )}
        >
          {isRealtimeMode && (
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
          )}
          {isRealtimeMode ? 'Live rooms' : 'Local demo mode'}
        </Badge>

        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            How are you joining tonight?
          </h1>
          <p className="mx-auto max-w-md text-sm text-muted-foreground sm:text-base">
            Start a fresh room for your group or hop in with a 4-character code.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
        <button
          type="button"
          onClick={onSelectHost}
          className="group relative flex min-h-48 flex-col justify-between gap-6 rounded-3xl border border-white/12 bg-gradient-to-br from-primary/15 via-card/90 to-card/70 p-6 text-left shadow-xl shadow-black/40 transition-all duration-200 outline-none hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-primary/15 focus-visible:ring-2 focus-visible:ring-ring sm:p-7"
        >
          <div className="space-y-4">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-primary/40 bg-primary/15 text-primary transition-transform duration-200 group-hover:scale-105">
              <Crown className="size-6" />
            </span>

            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                I&apos;m the host
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Create a room, pick the group vibe, and share the invite code with everyone.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
            Create a room
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
          </div>
        </button>

        <button
          type="button"
          onClick={onSelectGuest}
          className="group relative flex min-h-48 flex-col justify-between gap-6 rounded-3xl border border-white/12 bg-card/85 p-6 text-left shadow-xl shadow-black/40 transition-all duration-200 outline-none hover:-translate-y-0.5 hover:border-white/30 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring sm:p-7"
        >
          <div className="space-y-4">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-white/15 bg-white/6 text-foreground transition-transform duration-200 group-hover:scale-105">
              <KeyRound className="size-6" />
            </span>

            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                I have a code
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Join as a guest using a 4-character room code or invite link.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
            Join with code
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
          </div>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBackToIntro}
          className="min-h-11 gap-1.5 rounded-full px-4 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Back to intro
        </Button>
        <span aria-hidden className="text-white/15">
          •
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onReplayIntro}
          className="min-h-11 gap-2 rounded-full px-4 text-xs text-muted-foreground hover:text-foreground"
        >
          <HelpCircle className="size-4 text-primary" />
          How it works
        </Button>
      </div>
    </div>
  )
}
