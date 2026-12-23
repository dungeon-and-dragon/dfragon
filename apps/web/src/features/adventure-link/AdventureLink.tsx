import { useQuery } from '@tanstack/react-query'
import { ClientOnly, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { readOwnedAdventures, useAccountSession } from '#entities/account'
import { adventureAffiliationKey, requestAdventureAffiliation } from '#entities/adventure-guild'
import { useRefetchOnRestore } from '#shared/lib/useRefetchOnRestore'

type AdventureLinkProps = {
  name: string
  serverId: string
  characterId: string
  className?: string
  eager?: boolean
}

export function AdventureLink(props: AdventureLinkProps): React.JSX.Element {
  const { name, className, serverId, characterId } = props

  return (
    <ClientOnly fallback={<span className={className}>{name}</span>}>
      <LiveAdventureLink key={`${serverId}/${characterId}`} {...props} />
    </ClientOnly>
  )
}

function LiveAdventureLink({
  name,
  serverId,
  characterId,
  className,
  eager = false
}: AdventureLinkProps): React.JSX.Element {
  const anchor = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(eager)
  useEffect(() => {
    const element = anchor.current
    if (eager || element === null) {
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry !== undefined) {
        setVisible(entry.isIntersecting)
      }
    })
    observer.observe(element)

    return () => observer.disconnect()
  }, [eager])

  return (
    <span ref={anchor} className={className}>
      {visible ? (
        <ResolvedAdventureLink name={name} serverId={serverId} characterId={characterId} />
      ) : (
        name
      )}
    </span>
  )
}

function ResolvedAdventureLink({
  name,
  serverId,
  characterId,
  className
}: AdventureLinkProps): React.JSX.Element {
  const { account, handleError } = useAccountSession()
  const affiliation = useQuery({
    queryKey: adventureAffiliationKey(serverId, characterId),
    queryFn: ({ signal }) => requestAdventureAffiliation(serverId, characterId, signal),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })
  useRefetchOnRestore(affiliation.refetch)
  const link =
    affiliation.fetchStatus === 'idle' && affiliation.error === null ? affiliation.data : undefined
  const accountId = account?.id
  const managed = useQuery({
    queryKey: ['adventure-link-owned', accountId],
    queryFn: async ({ signal }) => {
      if (accountId === undefined) {
        return []
      }
      try {
        const { adventures } = await readOwnedAdventures(accountId, signal)

        return adventures
      } catch (error) {
        if (!signal.aborted) {
          handleError(error)
        }
        throw error
      }
    },
    enabled: link !== undefined && accountId !== undefined,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true
  })

  if (accountId !== undefined && managed.fetchStatus !== 'idle') {
    return <span className={className}>{link?.adventureName ?? name}</span>
  }

  const mine =
    accountId !== undefined &&
    managed.fetchStatus === 'idle' &&
    managed.error === null &&
    managed.data?.some(({ adventureId }) => adventureId === link?.adventureId)
  if (link !== undefined && mine) {
    return (
      <Link
        to="/adventures"
        search={{ adventureId: link.adventureId }}
        draggable={false}
        className={`link ${className ?? ''}`}
      >
        {link.adventureName}
      </Link>
    )
  }

  if (link?.hasVisibleCharacters === true) {
    return (
      <Link
        to="/adventures/public/$adventureId"
        params={{ adventureId: link.adventureId }}
        draggable={false}
        className={`link ${className ?? ''}`}
      >
        {link.adventureName}
      </Link>
    )
  }

  return <span className={className}>{link?.adventureName ?? name}</span>
}
