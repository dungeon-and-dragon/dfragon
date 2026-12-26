import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import {
  isSearchableAdventureName,
  requestPublicAdventure,
  requestPublicAdventureByName
} from '#entities/adventure-guild'
import { AdventureNameForm } from '#features/adventure-search'
import { StateMessage } from '#shared/ui/StateMessage'
import { TitleBox } from '#shared/ui/TitleBox'
import type { VerifiedAdventure } from './VerifiedAdventureGate'

async function readPublicRoster(adventureName: string, signal: AbortSignal) {
  const link = await requestPublicAdventureByName(adventureName, signal)
  if (!link.hasVisibleCharacters) {
    return null
  }

  const roster = await requestPublicAdventure(link.adventureId, signal)
  const characters = roster.characters.map((character) => ({
    ...character,
    adventureName: roster.adventureName,
    guildId: null,
    guildName: null,
    equipmentSet: null,
    oathSet: null
  }))

  return { adventureId: roster.adventureId, characters }
}

export function PublicAdventureSearch({
  adventureName,
  children
}: {
  adventureName: string
  children: (adventure: VerifiedAdventure) => ReactNode
}): React.JSX.Element {
  const navigate = useNavigate()
  const valid = isSearchableAdventureName(adventureName)
  const roster = useQuery({
    queryKey: ['lab', 'public-adventure', adventureName],
    queryFn: ({ signal }) => readPublicRoster(adventureName, signal),
    enabled: valid,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: 'always'
  })

  async function openAdventure(name: string): Promise<void> {
    if (name === adventureName) {
      await roster.refetch()

      return
    }

    await navigate({ to: '.', search: { adventureName: name } })
  }

  function renderResults(): ReactNode {
    if (!valid) {
      return <StateMessage kind="empty">검색할 수 없는 이름입니다.</StateMessage>
    }

    if (roster.fetchStatus !== 'idle' || roster.isPending) {
      const pending = <StateMessage kind="pending">모험단 조회 중</StateMessage>
      if (!roster.data) {
        return pending
      }

      return children({
        adventureId: roster.data.adventureId,
        characters: undefined,
        rosterMessage: pending
      })
    }

    if (roster.isError) {
      return <StateMessage kind="error">{roster.error.message}</StateMessage>
    }

    if (!roster.data || roster.data.characters.length === 0) {
      return <StateMessage kind="empty">공개 캐릭터가 없습니다.</StateMessage>
    }

    return children(roster.data)
  }

  return (
    <div className="site-panels">
      <div className="site-panel">
        <div className="mx-auto flex w-full max-w-[672px] flex-col md:[&_.screen-head]:min-h-0">
          <TitleBox title="검색" />
          <div className="min-w-0 px-4 pt-4 pb-12 md:px-3 md:pt-0 md:pb-3">
            <AdventureNameForm
              key={adventureName}
              initialName={adventureName}
              onAdventureOpen={openAdventure}
            />
          </div>
        </div>
      </div>
      {adventureName !== '' && <div className="site-panel">{renderResults()}</div>}
    </div>
  )
}
