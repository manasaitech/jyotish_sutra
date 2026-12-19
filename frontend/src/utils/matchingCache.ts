export const MATCHING_CACHE_PREFIX = 'jyotishasutra_matching_cache_'
export const MATCHING_CACHE_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours

export interface CachedMatchingState<TForm = any, TMsg = any> {
  sessionId: string
  personA: TForm
  personB: TForm
  matchResult: any
  aiReport: string
  messages: TMsg[]
  cachedAt: number
}

export function getMatchingCacheKey(sessionId: string): string {
  return `${MATCHING_CACHE_PREFIX}${sessionId || 'default'}`
}

export function readMatchingCache<TForm = any, TMsg = any>(
  sessionId: string
): CachedMatchingState<TForm, TMsg> | null {
  if (typeof window === 'undefined' || !sessionId) return null
  const key = getMatchingCacheKey(sessionId)
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedMatchingState<TForm, TMsg>
    if (!parsed || parsed.sessionId !== sessionId || !parsed.matchResult) {
      localStorage.removeItem(key)
      return null
    }
    if (typeof parsed.cachedAt !== 'number' || Date.now() - parsed.cachedAt > MATCHING_CACHE_TTL_MS) {
      localStorage.removeItem(key)
      return null
    }
    return parsed
  } catch {
    try {
      localStorage.removeItem(key)
    } catch {
      // Ignore storage access errors
    }
    return null
  }
}

export function writeMatchingCache<TForm = any, TMsg = any>(
  entry: CachedMatchingState<TForm, TMsg>
): void {
  if (typeof window === 'undefined' || !entry.sessionId || !entry.matchResult) return
  try {
    localStorage.setItem(getMatchingCacheKey(entry.sessionId), JSON.stringify(entry))
  } catch {
    // Ignore quota / private browsing errors cleanly
  }
}

export function clearMatchingCaches(): void {
  if (typeof window === 'undefined') return
  try {
    const toRemove: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (k && k.startsWith(MATCHING_CACHE_PREFIX)) {
        toRemove.push(k)
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k))
  } catch {
    // Ignore storage errors
  }
}
