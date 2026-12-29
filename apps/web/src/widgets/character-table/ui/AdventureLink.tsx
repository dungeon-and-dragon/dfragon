import { useQuery } from '@tanstack/react-query'
import { ClientOnly, Link } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { readOwnedAdventures, useAccountSession } from '#entities/account'
import {
  type AdventureAffiliation,
  adventureAffiliationKey,
  requestAdventureAffiliation
} from '#entities/adventure-guild'
import { NEW_TAB_LINK } from '#shared/lib/navigation'
import { useRefetchOnRestore } from '#shared/lib/useRefetchOnRestore'
import { PublicAdventureRosterDialog } from './PublicAdventureRosterDialog'

type AdventureLinkProps = {
  name: string
  serverId: string
  characterId: string
  className?: string
  eager?: boolean
  openInNewTab?: boolean | undefined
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
  eager = false,
  openInNewTab
}: AdventureLinkProps): React.JSX.Element {
  const anchor = useRef<HTMLSpanElement>(null)
  const restoreFocus = useRef(false)
  const [visible, setVisible] = useState(eager)
  const [open, setOpen] = useState<AdventureAffiliation>()

  useLayoutEffect(() => {
    if (open === undefined && restoreFocus.current) {
      restoreFocus.current = false
      const target = anchor.current?.querySelector<HTMLElement>('button, a') ?? anchor.current
      target?.focus({ preventScroll: true })
    }
  }, [open])

  function close(): void {
    restoreFocus.current = true
    setOpen(undefined)
  }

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
    <span ref={anchor} className={className} tabIndex={-1}>
      {visible ? (
        <ResolvedAdventureLink
          name={name}
          serverId={serverId}
          characterId={characterId}
          openInNewTab={openInNewTab}
          onOpen={setOpen}
        />
      ) : (
        name
      )}
      {open !== undefined && (
        <PublicAdventureRosterDialog adventure={open} close={close} openInNewTab={openInNewTab} />
      )}
    </span>
  )
}

function ResolvedAdventureLink({
  name,
  serverId,
  characterId,
  openInNewTab,
  onOpen
}: AdventureLinkProps & { onOpen: (adventure: AdventureAffiliation) => void }): React.JSX.Element {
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
    return <span>{link?.adventureName ?? name}</span>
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
        className="link"
        {...(openInNewTab ? NEW_TAB_LINK : undefined)}
      >
        {link.adventureName}
      </Link>
    )
  }

  if (link?.hasVisibleCharacters === true) {
    const open = () => onOpen(link)

    return (
      <button
        type="button"
        aria-haspopup="dialog"
        draggable={false}
        className="link focus-ring"
        onClick={open}
      >
        {link.adventureName}
      </button>
    )
  }

  return <span>{link?.adventureName ?? name}</span>
}
