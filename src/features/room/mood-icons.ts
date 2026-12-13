import {
  Brain,
  Coffee,
  Flame,
  HeartHandshake,
  Laugh,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { MoodTag } from '@/types/room'

export const MOOD_TAG_ICONS: Record<MoodTag, LucideIcon> = {
  'make-me-laugh': Laugh,
  'mind-bending-twist': Brain,
  'pure-action': Flame,
  'chill-and-easy': Coffee,
  'edge-of-my-seat': Zap,
  emotional: HeartHandshake,
}
