import { createContext, use, useEffect } from 'react'

export const TopLoadingContext = createContext<(() => () => void) | null>(null)

export function useTopLoading(active: boolean): void {
  const register = use(TopLoadingContext)

  useEffect(() => {
    if (!active || register === null) {
      return undefined
    }

    return register()
  }, [active, register])
}
