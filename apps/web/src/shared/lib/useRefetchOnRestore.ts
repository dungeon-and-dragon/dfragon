import { useEffect, useEffectEvent } from 'react'

export function useRefetchOnRestore(refetch: () => unknown): void {
  const refresh = useEffectEvent(refetch)

  useEffect(() => {
    function onPageShow(event: PageTransitionEvent): void {
      if (event.persisted) {
        refresh()
      }
    }
    window.addEventListener('pageshow', onPageShow)

    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])
}
