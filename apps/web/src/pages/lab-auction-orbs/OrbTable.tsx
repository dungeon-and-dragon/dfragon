import { StateMessage } from '#shared/ui/StateMessage'
import { ChipGroup } from '@dfragon/ui'
import { useState } from 'react'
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

export function OrbTable({ comparison }: { comparison: Comparison }) {
  const [category, setCategory] = useState<Category>(comparison.ready ? 'recommended' : 'unknown')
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
    fameForSort: row.character.fame,
    score: row.change?.score ?? { baseline: null, simulated: null }
  }))

  return (
    <>
      <div className="p-4">
        <ChipGroup
          aria-label="비교 결과"
          items={items}
          value={category}
          onValueChange={setCategory}
        />
      </div>
      {pending > 0 && (
        <p role="status" className="px-4 pb-3 text-xs text-fg-muted">
          {pending}명 계산 중
        </p>
      )}
      {rows.length > 0 && <CharacterComparisonTable role={comparison.orb.role} rows={rows} />}
      {!rows.length && !pending && (
        <StateMessage kind="empty">해당하는 캐릭터가 없습니다.</StateMessage>
      )}
    </>
  )
}
