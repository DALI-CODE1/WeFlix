import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { FuzzyMascot, type MascotState } from '@/components/ui/fuzzy-mascot'
import { cn } from '@/lib/utils'

export type RoomMascotState =
  | 'idle'
  | 'watching'
  | 'thinking'
  | 'working'
  | 'celebrating'
  | 'sleeping'

export type MascotReaction =
  | 'bounce'
  | 'shake'
  | 'sway'
  | 'tilt'
  | 'blink'
  | 'nod'
  | 'celebrate'

interface RoomMascotProps {
  state?: RoomMascotState
  reaction?: MascotReaction | null
  message?: string
  compact?: boolean
  onWake?: () => void
  className?: string
}

function mapToFuzzyState(state: RoomMascotState): MascotState {
  switch (state) {
    case 'working':
      return 'working'
    case 'sleeping':
      return 'sleeping'
    default:
      return 'idle'
  }
}

export function RoomMascot({
  state = 'watching',
  reaction = null,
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
    const mq = window.matchMedia('(pointer: fine)')
    const onChange = () => setIsFinePointer(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const node = containerRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry) {
          setIsVisible(entry.isIntersecting)
        }
      },
      { threshold: 0.05 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // On coarse/touch devices, aim the eyes toward the last touched or focused control,
  // then return smoothly to center without causing React re-renders.
  useEffect(() => {
    if (isFinePointer || reduceMotion || isTabHidden || !isVisible) return undefined
    if (state === 'sleeping' || state === 'working') return undefined

    let resetTimer = 0
    let rafId = 0

    const lookAtElement = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return
      const rect = target.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) return

      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2

      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        window.dispatchEvent(
          new PointerEvent('pointermove', {
            clientX: cx,
            clientY: cy,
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
      if (event.pointerType === 'mouse') return
      lookAtElement(event.target)
    }

    document.addEventListener('focusin', handleFocusIn, { passive: true })
    window.addEventListener('pointerdown', handlePointerDown, { passive: true })

    return () => {
      cancelAnimationFrame(rafId)
      window.clearTimeout(resetTimer)
      document.removeEventListener('focusin', handleFocusIn)
      window.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [isFinePointer, reduceMotion, isTabHidden, isVisible, state])

  // Wake the mascot from sleeping when the cursor comes close on desktop.
  useEffect(() => {
    if (state !== 'sleeping' || !onWake || isTabHidden || !isVisible) {
      return undefined
    }

    let rafId = 0
    const handleMove = (event: PointerEvent) => {
      if (rafId) return
      const clientX = event.clientX
      const clientY = event.clientY
      rafId = requestAnimationFrame(() => {
        rafId = 0
        const node = containerRef.current
        if (!node) return
        const box = node.getBoundingClientRect()
        const dx = clientX - (box.left + box.width / 2)
        const dy = clientY - (box.top + box.height / 2)
        if (Math.hypot(dx, dy) < 180) {
          onWake()
        }
      })
    }

    window.addEventListener('pointermove', handleMove, { passive: true })
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', handleMove)
    }
  }, [state, onWake, isTabHidden, isVisible])

  const shouldTrackPointer =
    !reduceMotion &&
    !isTabHidden &&
    isVisible &&
    state !== 'sleeping' &&
    state !== 'working'

  const mascotSize = compact ? 76 : 136
  const fuzzyState = mapToFuzzyState(state)
  const canWander =
    !reduceMotion &&
    !isTabHidden &&
    isVisible &&
    state !== 'sleeping' &&
    state !== 'working' &&
    state !== 'celebrating'
  const wanderAnimate = canWander
    ? compact
      ? {
          x: [0, 7, -6, 0],
          y: [0, -5, 3, 0],
          rotate: [0, -5, 4, 0],
        }
      : {
          x: [0, -96, 82, -54, 64, 0],
          y: [0, 20, -22, 28, -14, 0],
          rotate: [0, -10, 8, -7, 6, 0],
        }
    : { x: 0, y: 0, rotate: 0 }

  const reactionAnimate = reduceMotion
    ? undefined
    : reaction === 'bounce' || reaction === 'celebrate'
      ? { y: [0, -10, 0, -5, 0], scale: [1, 1.06, 0.96, 1.03, 1] }
      : reaction === 'shake'
        ? { x: [0, -5, 5, -4, 4, 0], scale: [1, 1.04, 1.04, 1] }
        : reaction === 'sway'
          ? { rotate: [0, -4, 4, -2, 0] }
          : reaction === 'tilt'
            ? { rotate: [0, 8, 6, 0] }
            : reaction === 'nod'
              ? { y: [0, 5, -2, 4, 0] }
              : reaction === 'blink'
                ? { scaleY: [1, 0.94, 1], scaleX: [1, 1.03, 1] }
                : state === 'thinking'
                  ? { rotate: 4 }
                  : state === 'celebrating'
                    ? { y: [0, -6, 0], scale: [1, 1.05, 1] }
                    : { x: 0, y: 0, rotate: 0, scale: 1, scaleX: 1, scaleY: 1 }

  return (
    <div
      ref={containerRef}
      className={cn(
        compact
          ? 'flex items-center gap-4'
          : 'relative h-[216px] w-full lg:h-[240px]',
        className,
      )}
    >
      <motion.div
        aria-hidden="true"
        animate={wanderAnimate}
        transition={{
          duration: compact ? 8 : 18,
          ease: 'easeInOut',
          repeat: canWander ? Infinity : 0,
        }}
        className={cn(
          'pointer-events-none flex shrink-0 items-center justify-center',
          compact
            ? 'relative'
            : 'absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2',
        )}
      >
        <div
          style={{ width: mascotSize, height: mascotSize }}
          className="pointer-events-none relative flex shrink-0 items-center justify-center"
        >
          <div
            className={cn(
              'pointer-events-none absolute inset-2 rounded-full blur-2xl transition-opacity duration-500',
              state === 'sleeping'
                ? 'bg-red-950/30 opacity-40'
                : state === 'working' || state === 'celebrating'
                  ? 'bg-primary/40 opacity-90'
                  : 'bg-primary/25 opacity-70',
            )}
          />

          <motion.div
            animate={reactionAnimate}
            transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none relative flex items-center justify-center drop-shadow-[0_18px_18px_rgba(0,0,0,0.55)]"
          >
            <FuzzyMascot
              shape="blob"
              color="#c81e1e"
              shading="fabric"
              furLength={4}
              state={fuzzyState}
              size={mascotSize}
              trackPointer={shouldTrackPointer}
              spinOnClick={false}
              label=""
              className="pointer-events-none"
            />
          </motion.div>
        </div>
      </motion.div>
      {message && (
        <p
          aria-live="polite"
          className={cn(
            'text-sm font-medium text-foreground/90',
            compact
              ? 'min-w-0 flex-1 leading-snug'
              : 'absolute inset-x-4 bottom-1 text-center leading-relaxed',
          )}
        >
          {message}
        </p>
      )}
    </div>
  )
}
