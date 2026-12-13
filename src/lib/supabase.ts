import { createClient, type SupabaseClient } from '@supabase/supabase-js'

function isPlaceholderValue(value: string | undefined): boolean {
  if (!value) return true
  const trimmed = value.trim()
  if (!trimmed) return true
  const lower = trimmed.toLowerCase()
  return (
    lower.includes('your-project') ||
    lower.includes('your-supabase') ||
    lower.includes('placeholder') ||
    lower.includes('changeme') ||
    lower.includes('example.supabase') ||
    trimmed.startsWith('<')
  )
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

const rawUrl = import.meta.env.VITE_SUPABASE_URL
const rawKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const hasValidConfig =
  !isPlaceholderValue(rawUrl) &&
  !isPlaceholderValue(rawKey) &&
  typeof rawUrl === 'string' &&
  isValidHttpUrl(rawUrl.trim())

export const supabase: SupabaseClient | null = hasValidConfig
  ? createClient(rawUrl.trim(), rawKey!.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null

export const isSupabaseConfigured = supabase !== null
