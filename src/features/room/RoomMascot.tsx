import { useEffect, useRef, useState } from 'react'
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react'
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

const ROAMER_WIDTH = 224
const ROAMER_HEIGHT = 216
const ROAMER_MARGIN = 20
const INTERACTIVE_SELECTOR =
  'button, input, textarea, select, a[href], [role="button"], [tabindex]:not([tabindex="-1"])'

interface RoamerPosition {
  x: number
  y: number
}

function findSafeRoamerPosition(
  centerX: number,
  centerY: number,
  currentPosition?: RoamerPosition,
): RoamerPosition | null {
  const minX = ROAMER_MARGIN
  const minY = ROAMER_MARGIN
  const maxX = window.innerWidth - ROAMER_WIDTH - ROAMER_MARGIN
  const maxY = window.innerHeight - ROAMER_HEIGHT - ROAMER_MARGIN
  if (maxX < minX || maxY < minY) return null

  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value))
  const interactiveRects = Array.from(
    document.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR),
  )
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0)

  const isSafe = (x: number, y: number) => {
    const left = x - ROAMER_MARGIN
    const top = y - ROAMER_MARGIN
    const right = x + ROAMER_WIDTH + ROAMER_MARGIN
    const bottom = y + ROAMER_HEIGHT + ROAMER_MARGIN
    return interactiveRects.every(
      (rect) =>
        right <= rect.left ||
        left >= rect.right ||
        bottom <= rect.top ||
        top >= rect.bottom,
    )
  }
  const pathIsSafe = (target: RoamerPosition) => {
    if (!currentPosition) return true
    for (let step = 1; step <= 8; step += 1) {
      const progress = step / 8
      const x =
        currentPosition.x + (target.x - currentPosition.x) * progress
      const y =
        currentPosition.y + (target.y - currentPosition.y) * progress
      if (!isSafe(x, y)) return false
    }
    return true
  }

  const candidates: RoamerPosition[] = []
  const addCandidate = (x: number, y: number) => {
    const candidate = {
      x: clamp(x - ROAMER_WIDTH / 2, minX, maxX),
      y: clamp(y - ROAMER_HEIGHT / 2, minY, maxY),
    }
    if (
      !candidates.some(
        (existing) => existing.x === candidate.x && existing.y === candidate.y,
      )
    ) {
      candidates.push(candidate)
    }
  }

  addCandidate(centerX, centerY)
  for (const radius of [100, 180, 280, 400]) {
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * Math.PI * 2
      addCandidate(
        centerX + Math.cos(angle) * radius,
        centerY + Math.sin(angle) * radius,
      )
    }
  }

  return (
    candidates.find(
      (candidate) =>
        isSafe(candidate.x, candidate.y) && pathIsSafe(candidate),
    ) ?? null
  )
}

interface RoomMascotProps {
  state?: RoomMascotState
  reaction?: MascotReaction | null
  message?: string
  compact?: boolean
  roamAcrossViewport?: boolean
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
  roamAcrossViewport = false,
  onWake,
  className,
}: RoomMascotProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const roamerRef = useRef<HTMLDivElement>(null)
  const fleeingRef = useRef(false)
  const lastFleeDirectionRef = useRef(1)
  const hasSafePositionRef = useRef(false)
  const reduceMotion = Boolean(useReducedMotion())
  const roamingX = useMotionValue(-ROAMER_WIDTH)
  const roamingY = useMotionValue(-ROAMER_HEIGHT)
  const roamingSpringX = useSpring(roamingX, {
    stiffness: 110,
    damping: 24,
    mass: 0.75,
  })
  const roamingSpringY = useSpring(roamingY, {
    stiffness: 110,
    damping: 24,
    mass: 0.75,
  })
  const [isVisible, setIsVisible] = useState(true)
  const [isFleeing, setIsFleeing] = useState(false)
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

  useEffect(() => {
    if (!roamAcrossViewport) return undefined

    let rafId = 0
    let lastUpdate = 0
    let pointerPosition: { x: number; y: number } | null = null

    const placeSafely = (
      centerX: number,
      centerY: number,
      jump = false,
    ): boolean => {
      const currentPosition = hasSafePositionRef.current
        ? { x: roamingSpringX.get(), y: roamingSpringY.get() }
        : undefined
      const safePosition = findSafeRoamerPosition(
        centerX,
        centerY,
        jump ? undefined : currentPosition,
      )
      if (!safePosition) return false

      if (jump || !hasSafePositionRef.current) {
        roamingX.jump(safePosition.x)
        roamingY.jump(safePosition.y)
        roamingSpringX.jump(safePosition.x)
        roamingSpringY.jump(safePosition.y)
        hasSafePositionRef.current = true
        roamerRef.current?.classList.remove('invisible')
      } else {
        roamingX.set(safePosition.x)
        roamingY.set(safePosition.y)
      }
      return true
    }

    const placeInitialPosition = (jump = false) => {
      const currentLeft = roamingX.get()
      const currentTop = roamingY.get()
      const targetX = hasSafePositionRef.current
        ? currentLeft + ROAMER_WIDTH / 2
        : window.innerWidth * 0.78
      const targetY = hasSafePositionRef.current
        ? currentTop + ROAMER_HEIGHT / 2
        : window.innerHeight * 0.36
      placeSafely(
        targetX,
        targetY,
        jump || !hasSafePositionRef.current,
      )
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !isVisible) return
      pointerPosition = { x: event.clientX, y: event.clientY }
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        if (!pointerPosition || state === 'sleeping') return

        const now = performance.now()
        if (now - lastUpdate < 48) return
        lastUpdate = now

        const avatarX = roamingSpringX.get() + ROAMER_WIDTH / 2
        const avatarY = roamingSpringY.get() + ROAMER_HEIGHT * 0.4
        const dx = pointerPosition.x - avatarX
        const dy = pointerPosition.y - avatarY
        const distance = Math.hypot(dx, dy) || 1

        if (!fleeingRef.current && distance < 138) {
          fleeingRef.current = true
          lastFleeDirectionRef.current = Math.random() < 0.5 ? -1 : 1
          setIsFleeing(true)
        } else if (fleeingRef.current && distance > 245) {
          fleeingRef.current = false
          setIsFleeing(false)
        }

        let targetAvatarX: number
        let targetAvatarY: number
        if (fleeingRef.current) {
          const awayX = -dx / distance
          const awayY = -dy / distance
          const sidestep = lastFleeDirectionRef.current * 68
          targetAvatarX =
            pointerPosition.x + awayX * 270 - awayY * sidestep
          targetAvatarY =
            pointerPosition.y + awayY * 270 + awayX * sidestep
        } else {
          const followDistance = 150
          const sidestep = Math.sin(now / 430) * 32
          targetAvatarX =
            pointerPosition.x - (dx / distance) * followDistance -
            (dy / distance) * sidestep
          targetAvatarY =
            pointerPosition.y - (dy / distance) * followDistance +
            (dx / distance) * sidestep
        }

        placeSafely(
          targetAvatarX,
          targetAvatarY + ROAMER_HEIGHT / 2 - ROAMER_HEIGHT * 0.4,
        )
      })
    }

    const handleResize = () => placeInitialPosition(true)
    placeInitialPosition()
    window.addEventListener('resize', handleResize)
    window.addEventListener('scroll', handleResize, true)

    if (
      !reduceMotion &&
      !isTabHidden &&
      isFinePointer &&
      isVisible &&
      state !== 'sleeping'
    ) {
      window.addEventListener('pointermove', handlePointerMove, {
        passive: true,
      })
    }

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('scroll', handleResize, true)
      window.removeEventListener('pointermove', handlePointerMove)
    }
  }, [
    isFinePointer,
    isTabHidden,
    isVisible,
    message,
    reduceMotion,
    roamAcrossViewport,
    roamingSpringX,
    roamingSpringY,
    roamingX,
    roamingY,
    state,
  ])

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
        const box = roamAcrossViewport
          ? {
              left: roamingSpringX.get(),
              top: roamingSpringY.get(),
              width: ROAMER_WIDTH,
              height: ROAMER_HEIGHT,
            }
          : node.getBoundingClientRect()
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
  }, [
    isTabHidden,
    isVisible,
    onWake,
    roamAcrossViewport,
    roamingSpringX,
    roamingSpringY,
    state,
  ])

  const shouldTrackPointer =
    !reduceMotion &&
    !isTabHidden &&
    isVisible &&
    state !== 'sleeping' &&
    state !== 'working'

  const mascotSize = compact ? 76 : 136
  const fuzzyState = mapToFuzzyState(state)
  const canWander =
    !roamAcrossViewport &&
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
    : isFleeing && roamAcrossViewport
      ? {
          x: [0, -5, 5, -4, 4, 0],
          y: [0, -3, 2, -2, 0],
          rotate: [0, -7, 8, -6, 5, 0],
        }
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
        roamAcrossViewport
          ? 'pointer-events-none fixed inset-0 z-40'
          : compact
            ? 'relative flex items-center gap-4'
            : 'relative h-[216px] w-full lg:h-[240px]',
        className,
      )}
    >
      <motion.div
        ref={roamAcrossViewport ? roamerRef : undefined}
        style={
          roamAcrossViewport
            ? { x: roamingSpringX, y: roamingSpringY }
            : undefined
        }
        animate={roamAcrossViewport ? undefined : wanderAnimate}
        transition={{
          duration: compact ? 8 : 18,
          ease: 'easeInOut',
          repeat: roamAcrossViewport ? 0 : canWander ? Infinity : 0,
        }}
        className={cn(
          'pointer-events-none',
          roamAcrossViewport
            ? cn(
                'absolute left-0 top-0 invisible',
              )
            : compact
              ? 'relative flex shrink-0 items-center justify-center'
              : 'absolute left-1/2 top-[40%] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center',
        )}
      >
        <div
          style={
            roamAcrossViewport
              ? { width: ROAMER_WIDTH, height: ROAMER_HEIGHT }
              : undefined
          }
          className={cn(
            'pointer-events-none relative',
            !roamAcrossViewport && 'flex shrink-0 items-center justify-center',
          )}
        >
          <motion.div
            aria-hidden="true"
            style={{ width: mascotSize, height: mascotSize }}
            className={cn(
              'pointer-events-none flex shrink-0 items-center justify-center',
              roamAcrossViewport
                ? 'absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2'
                : 'relative',
            )}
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
          </motion.div>

          {roamAcrossViewport && message && (
            <p
              aria-live="polite"
              className="pointer-events-none absolute inset-x-2 bottom-2 text-center text-xs font-medium leading-snug text-foreground drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]"
            >
              {message}
            </p>
          )}
        </div>
      </motion.div>
      {!roamAcrossViewport && message && (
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
