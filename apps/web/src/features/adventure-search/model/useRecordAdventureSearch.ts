import { useEffect, useRef } from 'react'
import { useRecentAdventureStore } from './useRecentAdventureStore'

export function useRecordAdventureSearch(
  name: string,
  status: 'pending' | 'success' | 'error',
  recordOnSettle = true
): void {
  const settledName = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (settledName.current !== name) {
      settledName.current = undefined
    }

    if ((!recordOnSettle || status !== 'pending') && settledName.current === undefined) {
      settledName.current = name
      if (recordOnSettle && status === 'success') {
        useRecentAdventureStore.getState().addRecentAdventure(name)
      }
    }
  }, [name, recordOnSettle, status])
}
