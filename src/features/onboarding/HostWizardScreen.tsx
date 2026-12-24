import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Crown,
  Heart,
  Home,
  Loader2,
  Sparkles,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { WizardFrame } from '@/features/onboarding/WizardFrame'
import { GROUP_VIBE_MAP, GROUP_VIBE_OPTIONS } from '@/features/room/constants'
import { cn } from '@/lib/utils'
import type { GroupVibe } from '@/types/room'

const VIBE_ICONS: Record<GroupVibe, typeof Users> = {
  friends: Users,
  partner: Heart,
  family: Home,
  mixed: Sparkles,
}

interface HostWizardScreenProps {
  onBackToRoleChoice: () => void
  onCreateRoom: (params: {
    nickname: string
    vibe: GroupVibe
  }) => Promise<string | null>
}

export function HostWizardScreen({
  onBackToRoleChoice,
  onCreateRoom,
}: HostWizardScreenProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [nickname, setNickname] = useState('')
  const [selectedVibe, setSelectedVibe] = useState<GroupVibe>('friends')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleBack = () => {
    if (isSubmitting) return
    setError(null)
    if (step === 1) {
      onBackToRoleChoice()
      return
    }
    setStep((prev) => (prev === 3 ? 2 : 1))
  }

  const handleNicknameSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = nickname.trim()
    if (!trimmed) {
      setError('Enter your nickname so everyone knows who is hosting.')
      return
    }
    setError(null)
    setStep(2)
  }

  const handleVibeSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setStep(3)
  }

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return
    const trimmed = nickname.trim()
    if (!trimmed) {
      setStep(1)
      setError('Enter your nickname so everyone knows who is hosting.')
      return
    }

    setError(null)
    setIsSubmitting(true)
    const resultError = await onCreateRoom({
      nickname: trimmed,
      vibe: selectedVibe,
    })
    setIsSubmitting(false)
    if (resultError) {
      setError(resultError)
    }
  }

  const vibeMeta = GROUP_VIBE_MAP[selectedVibe]

  if (step === 1) {
    return (
      <WizardFrame
        roleLabel="Host setup"
        step={1}
        totalSteps={3}
        title="What should the group call you?"
        description="No account needed — just a quick nickname for your movie room."
        onBack={handleBack}
      >
        <form onSubmit={handleNicknameSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="host-wizard-nickname">Your nickname</Label>
            <Input
              id="host-wizard-nickname"
              value={nickname}
              autoFocus
              maxLength={24}
              autoComplete="nickname"
              placeholder="e.g. Alex"
              onChange={(event) => {
                setNickname(event.target.value)
                if (error) setError(null)
              }}
              className="min-h-11 border-white/10 bg-background/60 px-3.5 text-base"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-destructive" role="alert">
              {error}
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            className="min-h-11 w-full text-sm font-semibold"
          >
            Continue
            <ArrowRight className="size-4" />
          </Button>
        </form>
      </WizardFrame>
    )
  }

  if (step === 2) {
    return (
      <WizardFrame
        roleLabel="Host setup"
        step={2}
        totalSteps={3}
        title="Who is watching tonight?"
        description="Pick the group vibe so our recommendations match the room."
        onBack={handleBack}
      >
        <form onSubmit={handleVibeSubmit} className="space-y-5">
          <div
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            role="radiogroup"
            aria-label="Group Vibe"
          >
            {GROUP_VIBE_OPTIONS.map((option) => {
              const Icon = VIBE_ICONS[option.id]
              const isSelected = selectedVibe === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setSelectedVibe(option.id)}
                  className={cn(
                    'group flex min-h-11 flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-primary/75 bg-primary/15 shadow-sm shadow-primary/15'
                      : 'border-white/10 bg-background/45 hover:border-white/25 hover:bg-white/5',
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={cn(
                        'flex size-8 items-center justify-center rounded-xl border transition-colors',
                        isSelected
                          ? 'border-primary/40 bg-primary/20 text-primary'
                          : 'border-white/10 bg-white/5 text-muted-foreground group-hover:text-foreground',
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span
                      className={cn(
                        'size-2.5 rounded-full transition-all',
                        isSelected ? 'scale-100 bg-primary' : 'scale-75 bg-white/15',
                      )}
                    />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-foreground">
                      {option.label}
                    </div>
                    <p className="text-xs leading-snug text-muted-foreground">
                      {option.description}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>

          <Button
            type="submit"
            size="lg"
            className="min-h-11 w-full text-sm font-semibold"
          >
            Continue
            <ArrowRight className="size-4" />
          </Button>
        </form>
      </WizardFrame>
    )
  }

  return (
    <WizardFrame
      roleLabel="Host setup"
      step={3}
      totalSteps={3}
      title="Ready to open the lobby?"
      description="Review your setup and generate your 4-character invite code."
      onBack={handleBack}
      backDisabled={isSubmitting}
    >
      <form onSubmit={handleCreateSubmit} className="space-y-5">
        <div className="space-y-3 rounded-2xl border border-white/10 bg-background/55 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Host
            </span>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Crown className="size-3.5 text-amber-400" />
              {nickname.trim()}
            </div>
          </div>

          <div className="h-px bg-white/8" />

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Group Vibe
            </span>
            <Badge
              variant="outline"
              className={cn('border font-medium', vibeMeta.badgeTone)}
            >
              {vibeMeta.label}
            </Badge>
          </div>
        </div>

        {error && (
          <p className="text-xs font-medium text-destructive" role="alert">
            {error}
          </p>
        )}

        <Button
          type="submit"
          size="lg"
          disabled={isSubmitting}
          className="min-h-11 w-full text-sm font-semibold"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Creating room...
            </>
          ) : (
            <>
              Create room
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </form>
    </WizardFrame>
  )
}
