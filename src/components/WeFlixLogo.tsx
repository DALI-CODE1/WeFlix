import { cn } from '@/lib/utils'

export type WeFlixLogoVariant = 'wordmark' | 'icon' | 'full'
export type WeFlixLogoSize = 'sm' | 'md' | 'lg' | 'xl'

interface WeFlixLogoProps {
  variant?: WeFlixLogoVariant
  size?: WeFlixLogoSize
  className?: string
  alt?: string
}

const VARIANT_SRC: Record<WeFlixLogoVariant, string> = {
  wordmark: '/brand/weflix-wordmark-transparent.png',
  icon: '/brand/weflix-icon-512.png',
  full: '/brand/weflix-logo-transparent.png',
}

const SIZE_CLASSES: Record<WeFlixLogoVariant, Record<WeFlixLogoSize, string>> = {
  icon: {
    sm: 'h-7 w-7',
    md: 'h-9 w-9',
    lg: 'h-12 w-12',
    xl: 'h-16 w-16',
  },
  wordmark: {
    sm: 'h-5 w-auto',
    md: 'h-7 w-auto',
    lg: 'h-10 w-auto',
    xl: 'h-14 w-auto',
  },
  full: {
    sm: 'h-7 w-auto',
    md: 'h-9 w-auto',
    lg: 'h-12 w-auto',
    xl: 'h-16 w-auto',
  },
}

export function WeFlixLogo({
  variant = 'full',
  size = 'md',
  className,
  alt = 'WeFlix',
}: WeFlixLogoProps) {
  return (
    <img
      src={VARIANT_SRC[variant]}
      alt={alt}
      draggable={false}
      className={cn(
        'select-none object-contain',
        SIZE_CLASSES[variant][size],
        className,
      )}
    />
  )
}
