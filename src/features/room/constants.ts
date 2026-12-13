import type { GroupVibe } from '@/types/room'

export interface GroupVibeOption {
  id: GroupVibe
  label: string
  shortLabel: string
  description: string
  badgeTone: string
}

export const GROUP_VIBE_OPTIONS: GroupVibeOption[] = [
  {
    id: 'friends',
    label: 'Friends',
    shortLabel: 'Friends',
    description: 'High-energy crowd-pleasers & late-night laughs',
    badgeTone: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  {
    id: 'partner',
    label: 'Partner / Date',
    shortLabel: 'Partner / Date',
    description: 'Zero-friction picks for a cozy two-person watch',
    badgeTone: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  },
  {
    id: 'family',
    label: 'Family',
    shortLabel: 'Family',
    description: 'Safe, feel-good movies everyone at home enjoys',
    badgeTone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
  {
    id: 'mixed',
    label: 'Mixed Group',
    shortLabel: 'Mixed Group',
    description: 'Balanced middle ground for eclectic tastes',
    badgeTone: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  },
]

export const GROUP_VIBE_MAP: Record<GroupVibe, GroupVibeOption> = Object.fromEntries(
  GROUP_VIBE_OPTIONS.map((option) => [option.id, option]),
) as Record<GroupVibe, GroupVibeOption>
