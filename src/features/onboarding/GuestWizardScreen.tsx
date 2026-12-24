import { useState, type FormEvent } from 'react'
import { ArrowRight, KeyRound, Loader2, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { WizardFrame } from '@/features/onboarding/WizardFrame'
import { normalizeRoomCode } from '@/lib/room-store'
import type { GroupVibe } from '@/types/room'

function extractRoomCode(rawInput: string): string {
  const trimmed = rawInput.trim()
  if (trimmed.includes('room=')) {
    try {
      const url = new URL(trimmed)
      const fromUrl = url.searchParams.get('room')
      if (fromUrl) {
        return normalizeRoomCode(fromUrl)
      }
    } catch {
      const match = trimmed.match(/room=([A-Za-z0-9]{1,4})/i)
      if (match?.[1]) {
        return normalizeRoomCode(match[1])
      }
    }
  }
  return normalizeRoomCode(trimmed)
}

interface GuestWizardScreenProps {
  initialRoomCode?: string
  initialInviteVibe?: GroupVibe
  onBackToRoleChoice: () => void
  onJoinRoom: (params: {
    code: string
    nickname: string
    fallbackVibe?: GroupVibe
  }) => Promise<string | null>
}

export function GuestWizardScreen({
  initialRoomCode = '',
  initialInviteVibe,
  onBackToRoleChoice,
  onJoinRoom,
}: GuestWizardScreenProps) {
  const normalizedInitial = normalizeRoomCode(initialRoomCode)
  const [step, setStep] = useState<1 | 2 | 3>(() =>
    normalizedInitial.length === 4 ? 2 : 1,
  )
  const [roomCode, setRoomCode] = useState(() => normalizedInitial)
  const [nickname, setNickname] = useState('')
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

  const handleCodeChange = (rawValue: string) => {
    const nextCode = extractRoomCode(rawValue)
    const prevLength = roomCode.length
    setRoomCode(nextCode)
    if (error) setError(null)

    if (prevLength < 4 && nextCode.length === 4) {
      setStep(2)
    }
  }

  const handleCodeSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (roomCode.length !== 4) {
      setError('Enter the 4-character room code.')
      return
    }
    setError(null)
    setStep(2)
  }

  const handleNicknameSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!nickname.trim()) {
      setError('Enter a nickname before joining.')
      return
    }
    setError(null)
    setStep(3)
  }

  const handleJoinSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return

    if (roomCode.length !== 4) {
      setStep(1)
      setError('Enter the 4-character room code.')
      return
    }
    const trimmed = nickname.trim()
    if (!trimmed) {
      setStep(2)
      setError('Enter a nickname before joining.')
      return
    }

    setError(null)
    setIsSubmitting(true)
    const joinError = await onJoinRoom({
      code: roomCode,
      nickname: trimmed,
      fallbackVibe: initialInviteVibe,
    })
    setIsSubmitting(false)
    if (joinError) {
      setError(joinError)
    }
  }

  if (step === 1) {
    return (
      <WizardFrame
        roleLabel="Guest setup"
        step={1}
        totalSteps={3}
        title="Enter your 4-character room code"
        description="Ask the host for the code or paste their invite link."
        onBack={handleBack}
      >
        <form onSubmit={handleCodeSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="guest-wizard-code">Room code</Label>
            <Input
              id="guest-wizard-code"
              value={roomCode}
              autoFocus
              maxLength={64}
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="W7K4"
              onChange={(event) => handleCodeChange(event.target.value)}
              className="min-h-14 border-white/10 bg-background/60 text-center font-mono text-2xl font-bold tracking-[0.35em] uppercase"
            />
            <p className="text-xs text-muted-foreground">
              Advances automatically as soon as all 4 characters are entered.
            </p>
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
        roleLabel="Guest setup"
        step={2}
        totalSteps={3}
        title="What should the room call you?"
        description={`Joining room ${roomCode} — pick a nickname for your group.`}
        onBack={handleBack}
      >
        <form onSubmit={handleNicknameSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="guest-wizard-nickname">Your nickname</Label>
            <Input
              id="guest-wizard-nickname"
              value={nickname}
              autoFocus
              maxLength={24}
              autoComplete="nickname"
              placeholder="e.g. Jordan"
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

  return (
    <WizardFrame
      roleLabel="Guest setup"
      step={3}
      totalSteps={3}
      title="Ready to hop in?"
      description="Confirm your room code and nickname to join the live lobby."
      onBack={handleBack}
      backDisabled={isSubmitting}
    >
      <form onSubmit={handleJoinSubmit} className="space-y-5">
        <div className="space-y-3 rounded-2xl border border-white/10 bg-background/55 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Room code
            </span>
            <div className="flex items-center gap-1.5 font-mono text-base font-bold tracking-[0.25em] text-foreground">
              <KeyRound className="size-3.5 text-primary" />
              {roomCode}
            </div>
          </div>

          <div className="h-px bg-white/8" />

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Nickname
            </span>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <User className="size-3.5 text-muted-foreground" />
              {nickname.trim()}
            </div>
          </div>
        </div>

        {error && (
          <div className="space-y-2" role="alert">
            <p className="text-xs font-medium text-destructive">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => {
                setError(null)
                setStep(1)
              }}
              className="min-h-10 border-white/15 text-xs"
            >
              Change room code
            </Button>
          </div>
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
              Joining room...
            </>
          ) : (
            <>
              Join room
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </form>
    </WizardFrame>
  )
}
