import { z } from 'zod'

const preferencesSchema = z.object({
  adventureId: z.string(),
  view: z.enum(['combined', 'grouped']),
  fame: z.enum(['ascending', 'descending'])
})

export type OwnedPreferences = z.infer<typeof preferencesSchema>

const DEFAULT_PREFERENCES: OwnedPreferences = {
  adventureId: 'all',
  view: 'combined',
  fame: 'descending'
}

function preferenceKey(accountId: string): string {
  return `dfragon:adventures:preferences:${accountId}`
}

export function loadOwnedPreferences(accountId: string): OwnedPreferences {
  try {
    const saved = localStorage.getItem(preferenceKey(accountId))
    if (saved !== null) {
      return preferencesSchema.parse(JSON.parse(saved))
    }
  } catch {
    return DEFAULT_PREFERENCES
  }

  return DEFAULT_PREFERENCES
}

export function saveOwnedPreferences(accountId: string, preferences: OwnedPreferences): void {
  try {
    localStorage.setItem(preferenceKey(accountId), JSON.stringify(preferences))
  } catch {
    // 저장 공간을 사용할 수 없어도 지금 고른 값은 화면에 남긴다.
  }
}
