import { useQuery } from '@tanstack/react-query'
import { useRefetchOnRestore } from '#shared/lib/useRefetchOnRestore'
import { requestPublicAdventure } from '#entities/adventure-guild'

export function publicAdventureKey(adventureId: string) {
  return ['public-adventure', adventureId] as const
}

export function usePublicAdventure(adventureId: string) {
  const snapshot = useQuery({
    queryKey: publicAdventureKey(adventureId),
    queryFn: ({ signal }) => requestPublicAdventure(adventureId, signal),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })
  useRefetchOnRestore(snapshot.refetch)

  return snapshot
}
