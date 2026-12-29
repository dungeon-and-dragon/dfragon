import { formatNumber } from '@dfragon/lib/number-format'
import { StateMessage } from '#shared/ui/StateMessage'
import { Button, RefreshIcon, Tabs } from '@dfragon/ui'
import { type ReactNode, useRef, useState } from 'react'
import type { AdventureCharacter } from '#entities/adventure-guild'
import { EnchantLines, groupEnchant } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { CharacterCell, CharacterComparisonTable } from '#widgets/character-table'
import {
  type Comparison,
  type Category,
  type Content,
  type Orb,
  useComparisons
} from './auction-orbs'

type Row = Comparison['recommended'][number]

function currentEnchant(change: Row['change'], role: Comparison['orb']['role']) {
  if (!change) {
    return <span className="text-fg-subtle">{MISSING_VALUE}</span>
  }

  if (change.current === null) {
    return <span className="text-fg-subtle">미부여</span>
  }

  const options = groupEnchant(change.current, role)

  return (
    <EnchantLines
      options={options}
      empty={<span className="text-fg-subtle">{MISSING_VALUE}</span>}
    />
  )
}

export function OrbTable({
  refreshScope,
  orb,
  content,
  characters,
  preserveRosterOrder = false,
  rosterMessage
}: {
  refreshScope: string
  orb: Orb
  content: Content
  characters: readonly AdventureCharacter[]
  preserveRosterOrder?: boolean
  rosterMessage?: ReactNode
}) {
  const { comparison, canRefresh, refreshing, refreshFailed, refreshResults } = useComparisons(
    refreshScope,
    characters,
    orb,
    content
  )
  const [category, setCategory] = useState<Category>(comparison.ready ? 'recommended' : 'unknown')
  const table = useRef<HTMLDivElement>(null)

  if (rosterMessage) {
    return rosterMessage
  }

  function changeCategory(next: unknown) {
    if (next === 'recommended' || next === 'same' || next === 'unknown') {
      setCategory(next)
      if (table.current !== null) {
        table.current.scrollTop = 0
      }
    }
  }

  const { recommended, same, unknown, pending, failed } = comparison
  const rows = comparison[category].map((row) => ({
    id: `${row.character.serverId}/${row.character.characterId}`,
    character: <CharacterCell character={row.character} stackOnCompact stackJob />,
    enchant: currentEnchant(row.change, comparison.orb.role),
    fame: row.change?.fame ?? { baseline: row.character.fame, simulated: null },
    fameForSort: row.change?.fame.baseline ?? row.character.fame,
    score: row.change?.score ?? { baseline: null, simulated: null }
  }))

  return (
    <Tabs.Root value={category} onValueChange={changeCategory} className="auction-orbs-tabs">
      <div className="auction-orbs-actions">
        <Tabs.List aria-label="비교 결과">
          <Tabs.Tab value="recommended">상승 {formatNumber(recommended.length)}</Tabs.Tab>
          <Tabs.Tab value="same">상승 없음 {formatNumber(same.length)}</Tabs.Tab>
          <Tabs.Tab value="unknown">비교 불가 {formatNumber(unknown.length)}</Tabs.Tab>
        </Tabs.List>
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={refreshing || !canRefresh}
          onClick={refreshResults}
          aria-busy={refreshing}
        >
          <RefreshIcon
            className={`size-icon-sm ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
          />
          {refreshing ? '새로고침 중' : '새로고침'}
        </Button>
      </div>
      <Tabs.Panel value={category} ref={table} className="auction-orbs-table">
        {refreshFailed > 0 && (
          <StateMessage kind="error">{`${formatNumber(refreshFailed)}명 새로고침 실패`}</StateMessage>
        )}
        {failed && <StateMessage kind="error">비교 결과를 받지 못했습니다.</StateMessage>}
        {pending > 0 && (
          <p role="status" className="px-4 py-3 text-xs text-fg-muted">
            {formatNumber(pending)}명 조회 중
          </p>
        )}
        {rows.length > 0 && (
          <CharacterComparisonTable
            role={comparison.orb.role}
            rows={rows}
            initialFameSort={preserveRosterOrder ? null : 'descending'}
            compact
          />
        )}
        {!rows.length && !pending && !failed && (
          <StateMessage kind="empty">해당하는 캐릭터가 없습니다.</StateMessage>
        )}
      </Tabs.Panel>
    </Tabs.Root>
  )
}
