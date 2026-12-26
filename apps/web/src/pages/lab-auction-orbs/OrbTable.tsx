import { StateMessage } from '#shared/ui/StateMessage'
import { Button, ChipGroup, RefreshIcon } from '@dfragon/ui'
import { type ReactNode, useState } from 'react'
import { EnchantLines, groupEnchant } from '#entities/character'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { CharacterCell, CharacterComparisonTable } from '#widgets/character-table'
import type { Comparison, Category } from './auction-orbs'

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
  comparison,
  preserveRosterOrder = false,
  rosterMessage,
  refreshing,
  refreshDisabled,
  refreshFailed,
  onRefresh
}: {
  comparison: Comparison
  preserveRosterOrder?: boolean
  rosterMessage?: ReactNode
  refreshing: boolean
  refreshDisabled: boolean
  refreshFailed: number
  onRefresh: () => void
}) {
  const [category, setCategory] = useState<Category>(comparison.ready ? 'recommended' : 'unknown')
  if (rosterMessage) {
    return rosterMessage
  }

  const { recommended, same, unknown, pending } = comparison
  const items = [
    { value: 'recommended', label: `추천 ${recommended.length}` },
    { value: 'same', label: `동일 이상 ${same.length}` },
    { value: 'unknown', label: `확인 필요 ${unknown.length}` }
  ] as const
  const rows = comparison[category].map((row) => ({
    id: `${row.character.serverId}/${row.character.characterId}`,
    character: <CharacterCell character={row.character} stackOnCompact />,
    enchant: currentEnchant(row.change, comparison.orb.role),
    fame: row.change?.fame ?? { baseline: row.character.fame, simulated: null },
    fameForSort: row.change?.fame.baseline ?? row.character.fame,
    score: row.change?.score ?? { baseline: null, simulated: null }
  }))

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <ChipGroup
          aria-label="비교 결과"
          items={items}
          value={category}
          onValueChange={setCategory}
        />
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={refreshing || refreshDisabled}
          onClick={onRefresh}
        >
          <RefreshIcon
            className={`size-icon-sm ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
          />
          {refreshing ? '새로고침 중' : '새로고침'}
        </Button>
      </div>
      {refreshFailed > 0 && (
        <StateMessage kind="error">{`${refreshFailed}명 새로고침 실패`}</StateMessage>
      )}
      {pending > 0 && (
        <p role="status" className="px-4 pb-3 text-xs text-fg-muted">
          {pending}명 조회 중
        </p>
      )}
      {rows.length > 0 && (
        <CharacterComparisonTable
          role={comparison.orb.role}
          rows={rows}
          initialFameSort={preserveRosterOrder ? null : 'descending'}
        />
      )}
      {!rows.length && !pending && (
        <StateMessage kind="empty">해당하는 캐릭터가 없습니다.</StateMessage>
      )}
    </>
  )
}
