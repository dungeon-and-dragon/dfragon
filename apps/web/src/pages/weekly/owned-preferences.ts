import { z } from 'zod'

const sortSchema = z.enum(['default', 'descending', 'ascending'])
const preferencesSchema = z
  .object({
    adventureId: z.string(),
    view: z.enum(['combined', 'grouped']),
    sort: sortSchema.optional(),
    fame: z.enum(['ascending', 'descending']).optional()
  })
  .transform(({ sort, fame, ...preferences }) => {
    const order = sort ?? (fame === 'ascending' ? 'ascending' : 'default')

    return { ...preferences, sort: order }
  })

export type OwnedRosterSort = z.infer<typeof sortSchema>
export type OwnedPreferences = z.infer<typeof preferencesSchema>

const DEFAULT_PREFERENCES: OwnedPreferences = {
  adventureId: 'all',
  view: 'combined',
  sort: 'default'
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
