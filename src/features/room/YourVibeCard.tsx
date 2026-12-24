import { useState, type FormEvent } from 'react'
import {
  Ban,
  CheckCircle2,
  Film,
  Loader2,
  Lock,
  Pencil,
  Sparkles,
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
import {
  MAX_MOOD_TAGS,
  MAX_TEXT_INPUT_LENGTH,
  MOOD_TAG_MAP,
  MOOD_TAG_OPTIONS,
} from '@/features/room/constants'
import { MOOD_TAG_ICONS } from '@/features/room/mood-icons'
import { cn } from '@/lib/utils'
import type { MoodTag, ParticipantInput } from '@/types/room'

export type MascotDraftSignal =
  | { kind: 'mood-select'; mood: MoodTag }
  | { kind: 'craving-typed' }
  | { kind: 'veto-typed' }
  | { kind: 'cleared' }
  | { kind: 'locked' }
  | { kind: 'unlocked' }

interface YourVibeCardProps {
  lockedInput: ParticipantInput | null
  isReadOnly?: boolean
  isSubmitting?: boolean
  errorMessage?: string | null
  onMascotSignal?: (signal: MascotDraftSignal) => void
  onLockIn: (input: Omit<ParticipantInput, 'lockedAt'>) => Promise<void>
  onUnlock: () => Promise<void>
}

export function YourVibeCard({
  lockedInput,
  isReadOnly = false,
  isSubmitting = false,
  errorMessage = null,
  onMascotSignal,
  onLockIn,
  onUnlock,
}: YourVibeCardProps) {
  const [moodTags, setMoodTags] = useState<MoodTag[]>(
    () => lockedInput?.moodTags ?? [],
  )
  const [craving, setCraving] = useState(() => lockedInput?.craving ?? '')
  const [veto, setVeto] = useState(() => lockedInput?.veto ?? '')
  const [limitHint, setLimitHint] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)

  const handleToggleMood = (tagId: MoodTag) => {
    if (isSubmitting || isReadOnly) return
    setValidationError(null)

    if (moodTags.includes(tagId)) {
      setMoodTags((prev) => prev.filter((item) => item !== tagId))
      setLimitHint(false)
      onMascotSignal?.({ kind: 'cleared' })
      return
    }

    if (moodTags.length >= MAX_MOOD_TAGS) {
      setLimitHint(true)
      return
    }

    setLimitHint(false)
    setMoodTags((prev) => [...prev, tagId])
    onMascotSignal?.({ kind: 'mood-select', mood: tagId })
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting || isReadOnly) return

    if (moodTags.length === 0) {
      setValidationError('Pick at least 1 mood tonight before locking in.')
      return
    }

    setValidationError(null)
    setLimitHint(false)
    onMascotSignal?.({ kind: 'locked' })
    await onLockIn({
      moodTags,
      craving: craving.trim().slice(0, MAX_TEXT_INPUT_LENGTH),
      veto: veto.trim().slice(0, MAX_TEXT_INPUT_LENGTH),
    })
  }

  const handleStartEdit = async () => {
    if (isSubmitting || isReadOnly) return
    if (lockedInput) {
      setMoodTags(lockedInput.moodTags)
      setCraving(lockedInput.craving)
      setVeto(lockedInput.veto)
    }
    setLimitHint(false)
    setValidationError(null)
    onMascotSignal?.({ kind: 'unlocked' })
    await onUnlock()
  }

  if (lockedInput || isReadOnly) {
    const displayMoods = lockedInput?.moodTags ?? []
    const displayCraving = lockedInput?.craving ?? ''
    const displayVeto = lockedInput?.veto ?? ''

    return (
      <Card className="border-emerald-500/25 bg-card/90 shadow-xl shadow-black/35 backdrop-blur-xl">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Sparkles className="size-4 text-primary" />
              Your Vibe
            </CardTitle>
            <Badge
              variant="outline"
              className="gap-1 border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
            >
              <CheckCircle2 className="size-3" />
              {isReadOnly ? 'Finalized' : 'Locked in'}
            </Badge>
          </div>
          <CardDescription>
            {isReadOnly
              ? 'Vibe inputs are locked while Top 3 movie picks are revealed.'
              : 'Your picks are visible to the group. You can still tweak them anytime.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {displayMoods.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Mood Tonight
              </div>
              <div className="flex flex-wrap gap-2">
                {displayMoods.map((tagId) => {
                  const option = MOOD_TAG_MAP[tagId]
                  const Icon = MOOD_TAG_ICONS[tagId]
                  if (!option) return null
                  return (
                    <Badge
                      key={tagId}
                      variant="secondary"
                      className="h-7 gap-1.5 border border-white/10 bg-white/8 px-2.5 text-xs font-medium text-foreground"
                    >
                      <Icon className="size-3.5 text-primary" />
                      {option.label}
                    </Badge>
                  )
                })}
              </div>
            </div>
          )}

          {displayCraving && (
            <div className="rounded-xl border border-white/10 bg-background/50 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                <Film className="size-3.5 text-primary" />
                Craving / Pick
              </div>
              <p className="mt-1 text-sm text-foreground">{displayCraving}</p>
            </div>
          )}

          {displayVeto && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-amber-300">
                <Ban className="size-3.5" />
                Hard Veto (Group Dealbreaker)
              </div>
              <p className="mt-1 text-sm text-amber-100">{displayVeto}</p>
            </div>
          )}

          {errorMessage && (
            <p className="text-xs font-medium text-destructive" role="alert">
              {errorMessage}
            </p>
          )}

          {!isReadOnly && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isSubmitting}
              onClick={handleStartEdit}
              className="min-h-[44px] w-full border-white/15 font-medium hover:bg-white/5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Unlocking...
                </>
              ) : (
                <>
                  <Pencil className="size-4" />
                  Edit my vibe
                </>
              )}
            </Button>
          )}
        </CardContent>
      </Card>
    )
  }

  const atLimit = moodTags.length >= MAX_MOOD_TAGS
  const displayedError = validationError ?? errorMessage

  return (
    <Card className="border-white/10 bg-card/90 shadow-xl shadow-black/40 backdrop-blur-xl">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            <Sparkles className="size-4 text-primary" />
            Your Vibe
          </CardTitle>
          <span className="text-xs font-medium text-muted-foreground">
            {moodTags.length}/{MAX_MOOD_TAGS} moods
          </span>
        </div>
        <CardDescription>
          Tell the room what sounds good tonight and set any hard dealbreakers.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground">
                Mood Tonight
              </span>
              <span
                className={cn(
                  'text-xs transition-colors',
                  limitHint ? 'font-medium text-amber-300' : 'text-muted-foreground',
                )}
              >
                {limitHint ? 'Pick up to 2 — tap one to deselect' : 'Pick up to 2'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {MOOD_TAG_OPTIONS.map((option) => {
                const Icon = MOOD_TAG_ICONS[option.id]
                const isSelected = moodTags.includes(option.id)
                const isBlocked = atLimit && !isSelected

                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-disabled={isBlocked || isSubmitting}
                    onClick={() => handleToggleMood(option.id)}
                    className={cn(
                      'flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                      isSelected
                        ? 'border-primary/75 bg-primary/15 text-foreground shadow-sm shadow-primary/15'
                        : isBlocked
                          ? 'border-white/8 bg-background/30 text-muted-foreground/65 hover:border-white/15'
                          : 'border-white/10 bg-background/55 text-muted-foreground hover:border-white/25 hover:bg-white/5 hover:text-foreground',
                      isSubmitting && 'pointer-events-none opacity-60',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-lg border transition-colors',
                        isSelected
                          ? 'border-primary/40 bg-primary/20 text-primary'
                          : 'border-white/10 bg-white/5 text-muted-foreground',
                      )}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <span className="leading-snug">{option.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="vibe-craving">
                Craving / Pick{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  (optional)
                </span>
              </Label>
              <span className="font-mono text-[11px] text-muted-foreground">
                {craving.length}/{MAX_TEXT_INPUT_LENGTH}
              </span>
            </div>
            <Input
              id="vibe-craving"
              value={craving}
              disabled={isSubmitting}
              onChange={(event) => {
                const next = event.target.value
                const wasEmpty = craving.trim().length === 0
                const nowEmpty = next.trim().length === 0
                setCraving(next)
                if (!nowEmpty && wasEmpty) {
                  onMascotSignal?.({ kind: 'craving-typed' })
                } else if (nowEmpty && !wasEmpty) {
                  onMascotSignal?.({ kind: 'cleared' })
                }
              }}
              maxLength={MAX_TEXT_INPUT_LENGTH}
              placeholder="e.g. Christopher Nolan, cozy animation, 90s comedy"
              className="min-h-[44px] border-white/10 bg-background/60 px-3 text-sm"
            />
            <p className="text-xs text-muted-foreground">
              A movie, actor, director, or genre you are in the mood for.
            </p>
          </div>

          <div className="space-y-1.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
            <div className="flex items-center justify-between gap-2">
              <Label
                htmlFor="vibe-veto"
                className="flex items-center gap-1.5 text-amber-200"
              >
                <Ban className="size-3.5 text-amber-400" />
                Veto (hard dealbreaker)
              </Label>
              <span className="font-mono text-[11px] text-amber-300/80">
                {veto.length}/{MAX_TEXT_INPUT_LENGTH}
              </span>
            </div>
            <Input
              id="vibe-veto"
              value={veto}
              disabled={isSubmitting}
              onChange={(event) => {
                const next = event.target.value
                const wasEmpty = veto.trim().length === 0
                const nowEmpty = next.trim().length === 0
                setVeto(next)
                if (!nowEmpty && wasEmpty) {
                  onMascotSignal?.({ kind: 'veto-typed' })
                } else if (nowEmpty && !wasEmpty) {
                  onMascotSignal?.({ kind: 'cleared' })
                }
              }}
              maxLength={MAX_TEXT_INPUT_LENGTH}
              placeholder="e.g. no horror, nothing over 2h 15m"
              className="min-h-[44px] border-amber-500/30 bg-background/70 px-3 text-sm placeholder:text-muted-foreground/80 focus-visible:border-amber-400 focus-visible:ring-amber-400/30"
            />
            <p className="text-xs text-amber-200/80">
              Strictly excluded for the whole group — no one gets stuck with a dealbreaker.
            </p>
          </div>

          {displayedError && (
            <p className="text-xs font-medium text-destructive" role="alert">
              {displayedError}
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting}
            className="min-h-[44px] w-full text-sm font-semibold"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Locking in...
              </>
            ) : (
              <>
                <Lock className="size-4" />
                Lock In My Vibe
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
