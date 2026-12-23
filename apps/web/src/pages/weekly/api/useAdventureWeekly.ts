import { type AdventureWeekly, adventureWeeklySchema } from '#entities/adventure-guild'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'
import { useAdventureRequest } from './adventure-access'

function weeklyKey(adventureName: string) {
  return ['adventure', adventureName, 'weekly'] as const
}

export function useAdventureWeekly(adventureName: string): LoadedResult<AdventureWeekly> {
  const requestAdventureJson = useAdventureRequest()

  return useLoadedResult(weeklyKey(adventureName), ({ signal }) =>
    requestAdventureJson(adventureName, '/weekly', adventureWeeklySchema, { signal })
  )
}
