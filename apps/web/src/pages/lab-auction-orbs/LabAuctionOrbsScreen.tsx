import { useQueryClient } from '@tanstack/react-query'
import { ChipGroup } from '@dfragon/ui'
import { useState } from 'react'
import type { AdventureCharacter } from '#entities/adventure-guild'
import { itemSlotName } from '#entities/ranking'
import { signedEnchantValue } from '#entities/character'
import { AdventureNameForm, useAdventureCharacters } from '#features/adventure-search'
import { LabTabs } from '#widgets/lab-tabs'
import {
  available,
  CONTENTS,
  type Content,
  type Orb,
  type Comparison,
  useCatalog,
  useComparisons
} from './auction-orbs'
import { OrbTable } from './OrbTable'

const ORB_SUFFIX = / 보주$/
function Icon({ orb }: { orb: Orb }) {
  if (!orb.icon) {
    return <span aria-hidden="true" className="size-[28px] shrink-0 bg-inset" />
  }

  return <img src={orb.icon} alt="" width={28} height={28} className="shrink-0" />
}

function effectText({ orb }: Comparison) {
  if (!orb.effect) {
    return '카드 정보 미확인'
  }

  const { display, skillLevel } = orb.effect
  const lines = display.map(({ name, value }) => `${name} ${signedEnchantValue(value)}`)
  if (skillLevel !== null) {
    lines.push(`버프 패시브 스킬 +${skillLevel}`)
  }

  return lines.join(', ')
}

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
  const comparisons = useComparisons(characters ?? [], orbs, content)
  const selected = comparisons.find((item) => item.orb.id === selectedId) ?? comparisons[0]
  if (!selected) {
    return <p className="state">등록된 보주가 없습니다.</p>
  }

  const { orb } = selected

  return (
    <>
      <div className="section grid grid-cols-2 gap-2 px-4 md:grid-cols-4">
        {comparisons.map((item) => {
          const active = orb.id === item.orb.id
          const tone = active
            ? 'border-signal bg-surface ring-1 ring-inset ring-signal'
            : 'border-line hover:bg-surface'
          const count = item.recommended.length
          const countTone = count > 0 ? 'text-fg-success' : 'text-fg-muted'

          function choose() {
            onSelect(item.orb.id)
          }

          return (
            <button
              key={item.orb.id}
              type="button"
              aria-pressed={active}
              onClick={choose}
              className={`flex min-w-0 flex-col gap-2 rounded-control border p-3 text-left focus-ring ${tone}`}
            >
              <span className="flex w-full items-center justify-between gap-1">
                <Icon orb={item.orb} />
                {!item.ready && <span className="text-xs text-fg-warning">확인 필요</span>}
                {item.ready && characters && (
                  <span className="text-xs text-fg-muted">
                    추천 <strong className={`text-base ${countTone}`}>{count}</strong>명
                    {item.pending > 0 && ' …'}
                  </span>
                )}
              </span>
              <span>
                <span className="block break-keep font-semibold max-sm:text-xs">
                  {item.orb.name.replace(ORB_SUFFIX, '')}
                </span>
                <span className="text-xs text-fg-muted">
                  {itemSlotName(item.orb.slot)} / {item.orb.role === 'dealer' ? '딜러' : '버퍼'}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <section className="section flex items-center gap-3 px-4">
        <Icon orb={orb} />
        <div>
          <h1 className="screen-title">{orb.name}</h1>
          <div className="break-keep text-fg-muted">{effectText(selected)}</div>
        </div>
      </section>
      {characters && <OrbTable key={`${orb.id}:${selected.ready}`} comparison={selected} />}
    </>
  )
}

function Adventure({ name, ...props }: AuctionProps & { name: string }) {
  const result = useAdventureCharacters(name)
  if (result.status === 'error') {
    return (
      <p role="alert" className="state state-error">
        모험단 캐릭터를 받지 못했습니다.
      </p>
    )
  }

  if (result.status === 'loading') {
    return (
      <p className="state" role="status">
        모험단 조회 중
      </p>
    )
  }

  if (!result.value.characters.length) {
    return <p className="state">모험단을 찾지 못했습니다.</p>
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
        <p role="alert" className="state state-error">
          보주 목록을 받지 못했습니다.
        </p>
      )}
      {catalog.status === 'success' &&
        (name && visible.length > 0 ? (
          <Adventure key={content} name={name} {...props} />
        ) : (
          <Auction key={content} {...props} />
        ))}
    </div>
  )
}
