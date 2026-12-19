import { StateMessage } from '#shared/ui/StateMessage'
import { useQueryClient } from '@tanstack/react-query'
import { ChipGroup } from '@dfragon/ui'
import { useState } from 'react'
import type { AdventureCharacter } from '#entities/adventure-guild'
import { AdventureNameForm, useAdventureCharacters } from '#features/adventure-search'
import { AuctionOrbGrid, AuctionOrbChoice } from '#widgets/auction-orb-choice'
import { LabTabs } from '#widgets/lab-tabs'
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
  orbs: Orb[]
  content: Content
  selectedId: number | undefined
  onSelect: (id: number) => void
}

function Auction({
  orbs,
  content,
  selectedId,
  onSelect,
  characters
}: AuctionProps & { characters?: AdventureCharacter[] }) {
  const { comparisons, canRefresh, refreshing, refreshResults, refreshFailed } = useComparisons(
    characters ?? [],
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
            count={characters ? item.recommended.length : undefined}
            pending={item.pending > 0}
          />
        ))}
      </AuctionOrbGrid>
      {characters && (
        <OrbTable
          key={`${selected.orb.id}:${selected.ready}`}
          comparison={selected}
          refreshing={refreshing}
          refreshDisabled={!canRefresh}
          refreshFailed={refreshFailed}
          onRefresh={refreshResults}
        />
      )}
    </>
  )
}

function Adventure({ name, ...props }: AuctionProps & { name: string }) {
  const result = useAdventureCharacters(name)
  if (result.status === 'error') {
    return <StateMessage kind="error">모험단 캐릭터를 받지 못했습니다.</StateMessage>
  }

  if (result.status === 'loading') {
    return (
      <p className="state" role="status">
        모험단 조회 중
      </p>
    )
  }

  if (!result.value.characters.length) {
    return <StateMessage kind="empty">모험단을 찾지 못했습니다.</StateMessage>
  }

  return <Auction {...props} characters={result.value.characters} />
}

export function LabAuctionOrbsScreen({
  initialAdventureName = null,
  onAdventureOpen
}: {
  initialAdventureName?: string | null
  onAdventureOpen?: (name: string) => void
}) {
  const cache = useQueryClient()
  const [selectedId, onSelect] = useState<number>()
  const [name, setName] = useState(initialAdventureName)
  const [selected, setContent] = useState<Content>('diregie')
  const catalog = useCatalog()
  const orbs = catalog.status === 'success' ? catalog.value.orbs : []
  const contents = CONTENTS.filter((item) => orbs.some((orb) => available(orb, item.value)))
  const content =
    contents.find((item) => item.value === selected)?.value ?? contents[0]?.value ?? 'michaela'
  const visible = orbs.filter((orb) => available(orb, content))

  function changeContent(next: Content) {
    onSelect(undefined)
    setContent(next)
  }

  function search(next: string) {
    if (next === name || catalog.status === 'error') {
      cache.invalidateQueries({ queryKey: ['lab', 'auction-orbs'] })
      cache.invalidateQueries({ queryKey: ['adventure', next, 'characters'] })
      cache.invalidateQueries({
        predicate: ({ queryKey }) => queryKey[0] === 'character' && queryKey[3] === 'auction-orbs'
      })
    }

    setName(next)
    onAdventureOpen?.(next)
  }

  const props = { orbs: visible, content, selectedId, onSelect }

  return (
    <div className="flex flex-col">
      <h1 className="sr-only">마부 현황</h1>
      <LabTabs />
      <div className="section flex flex-wrap items-center justify-between gap-3 px-4">
        <AdventureNameForm
          initialName={initialAdventureName ?? ''}
          onAdventureOpen={search}
          className="max-sm:w-full"
        />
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
      {catalog.status === 'success' &&
        (name && visible.length > 0 ? (
          <Adventure key={`${name}:${content}`} name={name} {...props} />
        ) : (
          <Auction key={content} {...props} />
        ))}
    </div>
  )
}
