import { StateMessage } from '#shared/ui/StateMessage'
import { ChipGroup } from '@dfragon/ui'
import { useState } from 'react'
import type { AdventureCharacter } from '#entities/adventure-guild'
import type { VerifiedAdventure } from '#widgets/verified-adventure'
import { AuctionOrbGrid, AuctionOrbChoice } from '#widgets/auction-orb-choice'
import {
  available,
  CONTENTS,
  type Content,
  type Orb,
  useCatalog,
  useComparisons
} from './auction-orbs'
import { OrbTable } from './OrbTable'

type AuctionProps = {
  characters: AdventureCharacter[]
  orbs: Orb[]
  content: Content
  selectedId: number | undefined
  onSelect: (id: number) => void
}

function Auction({ orbs, content, selectedId, onSelect, characters }: AuctionProps) {
  const { comparisons, canRefresh, refreshing, refreshResults, refreshFailed } = useComparisons(
    characters,
    orbs,
    content
  )
  const selected = comparisons.find((item) => item.orb.id === selectedId) ?? comparisons[0]
  if (!selected) {
    return <StateMessage kind="empty">등록된 보주가 없습니다.</StateMessage>
  }

  return (
    <>
      <AuctionOrbGrid>
        {comparisons.map((item) => (
          <AuctionOrbChoice
            key={item.orb.id}
            orb={item.orb}
            selected={item.orb.id === selected.orb.id}
            onSelect={onSelect}
            count={item.recommended.length}
            pending={item.pending > 0}
          />
        ))}
      </AuctionOrbGrid>
      <OrbTable
        key={`${selected.orb.id}:${selected.ready}`}
        comparison={selected}
        refreshing={refreshing}
        refreshDisabled={!canRefresh}
        refreshFailed={refreshFailed}
        onRefresh={refreshResults}
      />
    </>
  )
}

export function LabAuctionOrbsScreen({ adventureId, characters }: VerifiedAdventure) {
  const [selectedId, onSelect] = useState<number>()
  const [selected, setContent] = useState<Content>('diregie')
  const catalog = useCatalog(characters !== undefined)
  if (!characters) {
    return <StateMessage kind="pending">모험단 조회 중</StateMessage>
  }

  const orbs = catalog.status === 'success' ? catalog.value.orbs : []
  const contents = CONTENTS.filter((item) => orbs.some((orb) => available(orb, item.value)))
  const content =
    contents.find((item) => item.value === selected)?.value ?? contents[0]?.value ?? 'michaela'
  const visible = orbs.filter((orb) => available(orb, content))

  function changeContent(next: Content) {
    onSelect(undefined)
    setContent(next)
  }

  return (
    <div className="flex flex-col">
      <h1 className="sr-only">마부 현황</h1>
      <div className="section flex flex-wrap items-center justify-between gap-3 px-4">
        {contents.length > 0 && (
          <ChipGroup
            aria-label="콘텐츠"
            items={contents}
            value={content}
            onValueChange={changeContent}
          />
        )}
      </div>
      {catalog.status === 'loading' && (
        <p role="status" className="state">
          보주 목록을 받는 중
        </p>
      )}
      {catalog.status === 'error' && (
        <StateMessage kind="error">보주 목록을 받지 못했습니다.</StateMessage>
      )}
      {catalog.status === 'success' && (
        <Auction
          key={`${adventureId}:${content}`}
          characters={characters}
          orbs={visible}
          content={content}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      )}
    </div>
  )
}
