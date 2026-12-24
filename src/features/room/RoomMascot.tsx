import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { FuzzyMascot } from '@/components/ui/fuzzy-mascot'
import { cn } from '@/lib/utils'

export type RoomMascotState =
  | 'idle'
  | 'watching'
  | 'thinking'
  | 'working'
  | 'celebrating'
  | 'sleeping'

interface RoomMascotProps {
  state?: RoomMascotState
  message?: string
  compact?: boolean
  onWake?: () => void
  className?: string
}

const STATUS_LABELS: Record<RoomMascotState, string> = {
  idle: 'Ready to watch',
  watching: 'Watching',
  thinking: 'Thinking',
  working: 'Picking movies',
  celebrating: 'All set',
  sleeping: 'On standby',
}

const STATUS_COLORS: Record<RoomMascotState, string> = {
  idle: 'bg-white/10 text-muted-foreground',
  watching: 'bg-emerald-500/10 text-emerald-300',
  thinking: 'bg-amber-500/10 text-amber-200',
  working: 'bg-primary/15 text-primary',
  celebrating: 'bg-amber-500/15 text-amber-200',
  sleeping: 'bg-white/10 text-muted-foreground',
}

export function RoomMascot({
  state = 'watching',
  message,
  compact = false,
  onWake,
  className,
}: RoomMascotProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const reduceMotion = Boolean(useReducedMotion())
  const [isVisible, setIsVisible] = useState(true)
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  )
  const [isFinePointer, setIsFinePointer] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true
    return window.matchMedia('(pointer: fine)').matches
  })

  useEffect(() => {
    const handleVisibility = () => {
      setIsTabHidden(document.visibilityState === 'hidden')
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const mediaQuery = window.matchMedia('(pointer: fine)')
    const handleChange = () => setIsFinePointer(mediaQuery.matches)
    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    const node = containerRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0.05 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (isFinePointer || reduceMotion || isTabHidden || !isVisible) return undefined

    let resetTimer = 0
    let frame = 0

    const lookAtElement = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return
      const rect = target.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) return

      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        window.dispatchEvent(
          new PointerEvent('pointermove', {
            clientX: rect.left + rect.width / 2,
            clientY: rect.top + rect.height / 2,
            pointerType: 'touch',
          }),
        )
      })

      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        document.dispatchEvent(
          new PointerEvent('pointerout', { relatedTarget: null }),
        )
      }, 1300)
    }

    const handleFocusIn = (event: FocusEvent) => lookAtElement(event.target)
    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') lookAtElement(event.target)
    }

    document.addEventListener('focusin', handleFocusIn, { passive: true })
    window.addEventListener('pointerdown', handlePointerDown, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(resetTimer)
      document.removeEventListener('focusin', handleFocusIn)
      window.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [isFinePointer, isTabHidden, isVisible, reduceMotion])

  useEffect(() => {
    if (state !== 'sleeping' || !onWake || isTabHidden || !isVisible) {
      return undefined
    }

    let frame = 0
    const handleMove = (event: PointerEvent) => {
      if (frame) return
      const { clientX, clientY } = event
      frame = requestAnimationFrame(() => {
        frame = 0
        const rect = containerRef.current?.getBoundingClientRect()
        if (!rect) return
        const dx = clientX - (rect.left + rect.width / 2)
        const dy = clientY - (rect.top + rect.height / 2)
        if (Math.hypot(dx, dy) < 180) onWake()
      })
    }

    window.addEventListener('pointermove', handleMove, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', handleMove)
    }
  }, [isTabHidden, isVisible, onWake, state])

  const mascotSize = compact ? 76 : 112
  const trackPointer = !reduceMotion && !isTabHidden && isVisible

  return (
    <div
      ref={containerRef}
      className={cn(
        compact
          ? 'relative flex min-w-0 items-center gap-3 rounded-2xl border border-white/10 bg-gradient-to-r from-card/95 via-card/80 to-primary/10 p-3 shadow-lg shadow-black/25'
          : 'relative flex w-full flex-col items-center gap-3 rounded-2xl border border-white/10 bg-gradient-to-b from-card/95 via-card/80 to-background/80 px-3 py-4 text-center shadow-xl shadow-black/25',
        className,
      )}
    >
      <div
        className={cn(
          'relative flex shrink-0 items-center justify-center',
          compact ? 'size-[76px]' : 'size-28',
        )}
      >
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-2 rounded-full blur-2xl',
            state === 'working' || state === 'celebrating'
              ? 'bg-primary/35'
              : 'bg-primary/20',
          )}
        />
        <FuzzyMascot
          shape="blob"
          color="#c81e1e"
          shading="fabric"
          furLength={4}
          state="idle"
          size={mascotSize}
          trackPointer={trackPointer}
          eyeTrackingOnly
          spinOnClick={false}
          label=""
          className="pointer-events-none"
        />
      </div>

      <div className={cn('min-w-0', compact ? 'flex-1' : 'w-full')}>
        <div
          className={cn(
            'mb-2 flex gap-2',
            compact
              ? 'flex-wrap items-center justify-between'
              : 'flex-col items-center',
          )}
        >
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            WeFlix host
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-medium',
              STATUS_COLORS[state],
            )}
          >
            <span className="size-1.5 rounded-full bg-current" />
            {STATUS_LABELS[state]}
          </span>
        </div>

        {message && (
          <p
            aria-live="polite"
            className={cn(
              'rounded-xl border border-white/10 bg-background/65 px-3 py-2.5 text-[13px] font-medium leading-relaxed text-foreground shadow-inner shadow-black/15',
              compact ? 'text-left' : 'text-center',
            )}
          >
            {message}
          </p>
        )}
      </div>
    </div>
  )
}
