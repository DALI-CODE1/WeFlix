import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { WeFlixLogo } from '@/components/WeFlixLogo'
import { cn } from '@/lib/utils'

interface IntroSplashProps {
  onComplete: () => void
  withSound?: boolean
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function IntroSplash({
  onComplete,
  withSound = false,
}: IntroSplashProps) {
  const [reducedMotion] = useState(() => prefersReducedMotion())
  const [videoFailed, setVideoFailed] = useState(false)
  const [isMuted, setIsMuted] = useState(!withSound)
  const [isFadingOut, setIsFadingOut] = useState(false)
  const completedRef = useRef(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const finish = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    setIsFadingOut(true)
    window.setTimeout(() => {
      onComplete()
    }, 360)
  }, [onComplete])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Shift' ||
        event.key === 'Control' ||
        event.key === 'Alt' ||
        event.key === 'Meta'
      ) {
        return
      }
      event.preventDefault()
      finish()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [finish])

  useEffect(() => {
    if (!reducedMotion && !videoFailed) return undefined
    const timer = window.setTimeout(() => {
      finish()
    }, 2200)
    return () => window.clearTimeout(timer)
  }, [reducedMotion, videoFailed, finish])

  const showStaticFallback = reducedMotion || videoFailed

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="WeFlix intro"
      className={cn(
        'fixed inset-0 z-50 flex flex-col items-center justify-center bg-black px-6 transition-opacity duration-300',
        isFadingOut ? 'pointer-events-none opacity-0' : 'opacity-100',
      )}
    >
      <div className="absolute top-5 right-5 z-10 flex items-center gap-2 sm:top-6 sm:right-6">
        {!showStaticFallback && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={isMuted ? 'Unmute intro sound' : 'Mute intro sound'}
            onClick={() => {
              const nextMuted = !isMuted
              setIsMuted(nextMuted)
              if (videoRef.current) {
                videoRef.current.muted = nextMuted
              }
            }}
            className="min-h-11 min-w-11 rounded-full border border-white/15 bg-white/5 text-white/80 hover:bg-white/10 hover:text-white"
          >
            {isMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={finish}
          className="min-h-11 gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-xs font-medium text-white/90 hover:bg-white/15 hover:text-white"
        >
          Skip
          <SkipForward className="size-3.5" />
        </Button>
      </div>

      {showStaticFallback ? (
        <div className="flex flex-col items-center gap-6 text-center">
          <WeFlixLogo variant="wordmark" size="xl" className="max-w-[82vw]" />
          <p className="text-sm text-zinc-400">
            Stop arguing. Start watching.
          </p>
          <Button
            type="button"
            onClick={finish}
            size="lg"
            className="min-h-11 gap-2 rounded-full px-6 font-semibold"
          >
            Continue
            <ArrowRight className="size-4" />
          </Button>
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <video
            ref={videoRef}
            src="/brand/weflix-intro.mp4"
            autoPlay
            muted={isMuted}
            playsInline
            preload="auto"
            onEnded={finish}
            onError={() => setVideoFailed(true)}
            className="max-h-[80dvh] max-w-full object-contain"
          />
        </div>
      )}

      <p className="pointer-events-none absolute bottom-6 text-xs text-zinc-500">
        Press any key or tap Skip to continue
      </p>
    </div>
  )
}
