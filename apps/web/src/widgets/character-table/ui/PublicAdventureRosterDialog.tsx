import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { type AdventureAffiliation, requestPublicAdventure } from '#entities/adventure-guild'
import { CHARACTER_PAGE_PATHS, type CharacterIdentity } from '#entities/character'
import { useRefetchOnRestore } from '#shared/lib/useRefetchOnRestore'
import { AdventureRosterDialog, type RosterState } from './AdventureRosterDialog'

export function PublicAdventureRosterDialog({
  adventure,
  close,
  openInNewTab
}: {
  adventure: AdventureAffiliation
  close: () => void
  openInNewTab?: boolean | undefined
}): React.JSX.Element {
  const { adventureId, adventureName } = adventure
  const navigate = useNavigate()
  const [revision, setRevision] = useState(0)
  // 세션을 다시 확인할 때 검색 팝업은 닫힌다. 복원 후에도 남은 팝업만 새 목록을 요청한다.
  useRefetchOnRestore(() => setRevision((previous) => previous + 1))
  const snapshot = useQuery({
    queryKey: ['public-adventure', adventureId, revision],
    queryFn: ({ signal }) => requestPublicAdventure(adventureId, signal),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })

  function roster(): RosterState {
    if (snapshot.fetchStatus !== 'idle' || snapshot.isPending) {
      return { status: 'loading' }
    }

    const { data } = snapshot

    if (
      snapshot.isError ||
      data?.adventureId !== adventureId ||
      data.adventureName !== adventureName
    ) {
      return { status: 'error' }
    }

    if (data.characters.length === 0) {
      return { status: 'empty' }
    }

    return { status: 'ready', characters: data.characters }
  }

  async function select({ serverId, characterId }: CharacterIdentity): Promise<void> {
    await navigate({ to: CHARACTER_PAGE_PATHS.detail, params: { serverId, characterId } })
  }

  async function retry(): Promise<void> {
    await snapshot.refetch()
  }

  return (
    <AdventureRosterDialog
      name={adventureName}
      roster={roster()}
      emptyMessage="공개 캐릭터가 없습니다."
      retry={retry}
      close={close}
      select={select}
      openInNewTab={openInNewTab}
    />
  )
}
