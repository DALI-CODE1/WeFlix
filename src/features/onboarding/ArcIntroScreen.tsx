import { useEffect, useState } from 'react'
import { ArrowRight, SkipForward, Volume2 } from 'lucide-react'
import { WeFlixLogo } from '@/components/WeFlixLogo'
import {
  ArcScrollSteps,
  type ArcStep,
} from '@/components/ui/arc-scroll-steps'
import { Button } from '@/components/ui/button'

const WEFLIX_JOURNEY_STEPS: ArcStep[] = [
  {
    title: 'Create or join a room',
    description: '4-character code, no account.',
  },
  {
    title: 'Everyone locks their vibe',
    description: 'Moods, a craving, a hard veto.',
  },
  {
    title: 'Vetoes are respected',
    description: 'For the whole group, no exceptions.',
  },
  {
    title: 'AI reveals your Top 3',
    description: 'Real movies, posters, match scores.',
  },
]

interface ArcIntroScreenProps {
  onContinue: () => void
  onSkip: () => void
  onReplayWithSound: () => void
}

export function ArcIntroScreen({
  onContinue,
  onSkip,
  onReplayWithSound,
}: ArcIntroScreenProps) {
  const [activeStep, setActiveStep] = useState(0)
  const isLastStep = activeStep >= WEFLIX_JOURNEY_STEPS.length - 1

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onSkip()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onSkip])

  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <ArcScrollSteps
        steps={WEFLIX_JOURNEY_STEPS}
        accent="#e50914"
        spacing={22}
        label="How WeFlix works"
        onStepChange={setActiveStep}
        className="h-[34rem] w-full rounded-3xl border border-white/10 bg-gradient-to-br from-zinc-950 via-zinc-950/95 to-red-950/20 shadow-2xl shadow-black/60 sm:h-[38rem]"
        header={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <WeFlixLogo variant="wordmark" size="sm" />
              <span className="hidden text-xs font-medium uppercase tracking-widest text-muted-foreground sm:inline">
                How it works
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onReplayWithSound}
                className="min-h-11 gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 text-xs text-muted-foreground hover:bg-white/10 hover:text-foreground"
              >
                <Volume2 className="size-3.5 text-primary" />
                <span className="hidden sm:inline">Play intro with sound</span>
                <span className="sm:hidden">Sound</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onSkip}
                className="min-h-11 gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-medium text-foreground/90 hover:bg-white/10"
              >
                Skip intro
                <SkipForward className="size-3.5" />
              </Button>
            </div>
          </div>
        }
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="font-mono text-foreground/80">
                0{activeStep + 1} / 0{WEFLIX_JOURNEY_STEPS.length}
              </span>
              <span className="hidden sm:inline">
                {isLastStep
                  ? 'Ready to pick tonight’s movie'
                  : 'Scroll or click any number on the arc'}
              </span>
            </div>

            {isLastStep && (
              <Button
                type="button"
                size="lg"
                onClick={onContinue}
                className="min-h-11 gap-2 rounded-full px-6 font-semibold shadow-lg shadow-primary/25"
              >
                Continue
                <ArrowRight className="size-4" />
              </Button>
            )}
          </div>
        }
      />
    </div>
  )
}
