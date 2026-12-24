import { useEffect, useState } from 'react'
import {
  AlertCircle,
  Award,
  Clock,
  Film,
  Loader2,
  RefreshCw,
  Sparkles,
  Star,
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
import { RoomMascot } from '@/features/room/RoomMascot'
import { getMovieMascotQuip } from '@/features/room/mascot-quips'
import { cn } from '@/lib/utils'
import type { MovieRecommendation } from '@/types/room'

const LOADING_MESSAGES = [
  "Reading everyone's vibe…",
  'Respecting every veto…',
  'Checking real movies…',
  'Picking your Top 3…',
]

export function RevealLoadingCard({
  isRegenerate = false,
}: {
  isRegenerate?: boolean
}) {
  const [messageIndex, setMessageIndex] = useState(0)

  useEffect(() => {
    const interval = window.setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % LOADING_MESSAGES.length)
    }, 1700)
    return () => window.clearInterval(interval)
  }, [])

  return (
    <Card className="relative overflow-hidden border-primary/35 bg-gradient-to-br from-primary/15 via-card/95 to-amber-500/10 shadow-2xl shadow-black/50">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary to-transparent" />
      <CardContent className="flex items-center justify-center gap-3 py-5 lg:py-7">
        <Loader2 className="size-5 shrink-0 animate-spin text-primary" />
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-foreground">
            {isRegenerate ? 'Curating 3 fresh picks' : 'Finding your group match'}
          </p>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {LOADING_MESSAGES[messageIndex]}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

function formatRuntime(minutes: number | null): string | null {
  if (!minutes || minutes <= 0) return null
  const hrs = Math.floor(minutes / 60)
  const mins = minutes % 60
  if (hrs === 0) return `${mins}m`
  if (mins === 0) return `${hrs}h`
  return `${hrs}h ${mins}m`
}

interface MoviePosterProps {
  title: string
  releaseYear: number | null
  posterUrl: string | null
  isTopPick: boolean
}

function MoviePoster({
  title,
  releaseYear,
  posterUrl,
  isTopPick,
}: MoviePosterProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const altText = `${title}${releaseYear ? ` (${releaseYear})` : ''} poster`

  if (!posterUrl || imgFailed) {
    return (
      <div
        role="img"
        aria-label={altText}
        className={cn(
          'flex aspect-[2/3] w-24 shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border px-2 text-center sm:w-28 lg:w-24',
          isTopPick
            ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
            : 'border-white/10 bg-background/70 text-muted-foreground',
        )}
      >
        <Film className="size-5" />
        <span className="line-clamp-2 text-[10px] font-medium leading-tight">
          {title}
        </span>
      </div>
    )
  }

  return (
    <img
      src={posterUrl}
      alt={altText}
      loading="lazy"
      onError={() => setImgFailed(true)}
      className={cn(
        'aspect-[2/3] w-24 shrink-0 rounded-xl border object-cover shadow-md sm:w-28 lg:w-24',
        isTopPick ? 'border-amber-400/40' : 'border-white/10',
      )}
    />
  )
}

interface MovieRevealSectionProps {
  recommendations: MovieRecommendation[]
  generation: number
  maxGenerations: number
  isHost: boolean
  isRegenerating: boolean
  errorMessage: string | null
  onRegenerate: () => Promise<void>
}

export function MovieRevealSection({
  recommendations,
  generation,
  maxGenerations,
  isHost,
  isRegenerating,
  errorMessage,
  onRegenerate,
}: MovieRevealSectionProps) {
  const isDemoSet = recommendations.some((item) => item.isDemo)
  const remainingGenerations = Math.max(0, maxGenerations - generation)
  const canRegenerate =
    isHost && !isRegenerating && generation < maxGenerations

  return (
    <section aria-label="Top 3 movie recommendations" className="space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 shrink-0 text-amber-400" />
              <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                Your Top 3 Picks
              </h2>
            </div>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {isDemoSet
                ? 'Demo picks matched to your room vibes and vetoes.'
                : 'Verified real movies tailored to every mood and veto.'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isDemoSet && (
              <Badge
                variant="outline"
                className="border-amber-500/35 bg-amber-500/10 text-[10px] text-amber-200"
              >
                Demo mode
              </Badge>
            )}
            <Badge variant="secondary" className="font-mono text-[11px]">
              Pick #{generation}
            </Badge>
          </div>
        </div>

        <RoomMascot
          state={
            errorMessage ? 'sleeping' : isRegenerating ? 'working' : 'watching'
          }
          compact
          message={
            errorMessage
              ? 'Oops — hit a snag. Try again when ready.'
              : isRegenerating
                ? 'Working through a fresh trio…'
                : getMovieMascotQuip(recommendations)
          }
          className="min-w-0"
        />
      </div>

      {isRegenerating && <RevealLoadingCard isRegenerate />}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {isHost && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canRegenerate}
              onClick={() => void onRegenerate()}
              className="min-h-[36px] shrink-0 border-destructive/40 bg-background/60 text-foreground hover:bg-background"
            >
              Retry
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {recommendations.map((movie) => {
          const isTopPick = movie.rank === 1
          const runtimeText = formatRuntime(movie.runtimeMinutes)

          return (
            <Card
              key={movie.id}
              className={cn(
                'relative min-w-0 overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-xl',
                isTopPick
                  ? 'border-amber-400/45 bg-gradient-to-b from-amber-500/12 via-card/95 to-card shadow-2xl shadow-black/55'
                  : 'border-white/10 bg-card/90 shadow-lg shadow-black/35',
                isTopPick && 'md:col-span-2 xl:col-span-1',
              )}
            >
              {isTopPick && (
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />
              )}

              <CardHeader className="pb-1">
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant="outline"
                    className={cn(
                      'gap-1 border text-[11px] font-semibold',
                      isTopPick
                        ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                        : 'border-white/15 bg-white/5 text-muted-foreground',
                    )}
                  >
                    {isTopPick && <Award className="size-3" />}
                    {isTopPick ? '#1 Top Match' : `#${movie.rank} Pick`}
                  </Badge>

                  <Badge
                    variant="outline"
                    className="border-emerald-500/40 bg-emerald-500/12 font-mono text-[11px] font-semibold text-emerald-300"
                  >
                    {movie.matchScore}% Match
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="flex items-start gap-3.5">
                  <MoviePoster
                    title={movie.title}
                    releaseYear={movie.releaseYear}
                    posterUrl={movie.posterUrl}
                    isTopPick={isTopPick}
                  />

                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <CardTitle className="text-lg font-semibold leading-snug text-foreground">
                        {movie.title}
                      </CardTitle>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                        {movie.releaseYear && <span>{movie.releaseYear}</span>}
                        {runtimeText && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" />
                            {runtimeText}
                          </span>
                        )}
                        {movie.rating !== null && (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                            <Star className="size-3 fill-amber-400 text-amber-400" />
                            {movie.rating.toFixed(1)}
                          </span>
                        )}
                      </div>
                    </div>

                    {movie.genres.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {movie.genres.map((genre) => (
                          <Badge
                            key={genre}
                            variant="secondary"
                            className="border border-white/10 bg-white/6 px-2 py-0 text-[10px] font-normal text-foreground/90"
                          >
                            {genre}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <CardDescription className="rounded-xl border border-white/8 bg-background/45 px-3 py-3 text-sm leading-relaxed text-foreground/90">
                  {movie.whyItFits}
                </CardDescription>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="space-y-2.5 pt-1">
        {isHost ? (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={!canRegenerate}
            onClick={() => void onRegenerate()}
            className="min-h-[44px] w-full border border-white/10 font-semibold"
          >
            {isRegenerating ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Regenerating picks...
              </>
            ) : remainingGenerations === 0 ? (
              'Max 5 reveals reached for this room'
            ) : (
              <>
                <RefreshCw className="size-4" />
                Regenerate picks ({remainingGenerations} of {maxGenerations} left)
              </>
            )}
          </Button>
        ) : (
          <p className="text-center text-xs text-muted-foreground">
            Want a fresh trio? Ask the host to regenerate picks.
          </p>
        )}
      </div>
    </section>
  )
}
