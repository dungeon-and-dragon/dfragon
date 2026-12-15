import { ChipGroup } from '@dfragon/ui'
import { useState } from 'react'
import { groupEnchant, ServerBadge, displayJobName } from '#entities/character'
import { Link } from '@tanstack/react-router'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { ValueWithDelta } from '#shared/ui/ValueWithDelta'
import type { Comparison, Category } from './auction-orbs'

type Row = Comparison['recommended'][number]

function enchantText({ change, character }: Row) {
  if (!change) {
    return '-'
  }

  if (change.current === null) {
    return '미부여'
  }

  const labels = groupEnchant(change.current, character.role === 'buffer' ? 'buffer' : 'dealer')
  if (!labels.length) {
    return '-'
  }

  return labels.map(({ label }) => label).join(', ')
}

function ResultRow({ row }: { row: Row }) {
  const { character, change, fetchedAt } = row
  const { serverId, characterId, characterName } = character
  const current = enchantText(row)
  const job = displayJobName(character, character.role)
  const fame = change?.fame ?? { baseline: character.fame, simulated: null }
  const score = change?.score ?? { baseline: null, simulated: null }
  const fameValue = <ValueWithDelta display="baseline" variant="table" {...fame} />
  const scoreValue = <ValueWithDelta display="baseline" variant="table" {...score} />

  return (
    <tr>
      <td>
        <div className="flex flex-wrap items-center gap-2 max-sm:gap-1">
          <ServerBadge serverId={serverId} />
          <div className="min-w-0">
            <Link
              to="/c/$serverId/$characterId"
              params={{ serverId, characterId }}
              className="link block truncate text-sm font-semibold text-fg"
            >
              {characterName}
            </Link>
            <div className="truncate text-xs text-fg-muted">{job}</div>
          </div>
        </div>
        <div className="mt-1 whitespace-normal break-keep text-xs text-fg-muted sm:hidden">
          {current}
        </div>
      </td>
      <td className="max-sm:hidden">
        <div className="whitespace-normal break-keep">{current}</div>
      </td>
      <td className="table-num max-md:hidden">{fameValue}</td>
      <td className="table-num max-md:hidden">{scoreValue}</td>
      <td className="table-num md:hidden">
        <div className="grid grid-cols-[auto_1fr] items-center gap-2 text-xs">
          <span className="text-left font-sans text-fg-muted">명성</span>
          <span>{fameValue}</span>
          <span className="text-left font-sans text-fg-muted">장비 점수</span>
          <span>{scoreValue}</span>
        </div>
      </td>
      <td className="table-num max-md:hidden">{fetchedAt && <RelativeTime at={fetchedAt} />}</td>
    </tr>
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
  const rows = comparison[category].toSorted(
    (a, b) =>
      (b.change?.fame.baseline ?? b.character.fame ?? 0) -
      (a.change?.fame.baseline ?? a.character.fame ?? 0)
  )

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
        <ChipGroup
          aria-label="비교 결과"
          items={items}
          value={category}
          onValueChange={setCategory}
        />
        <span className="text-xs text-fg-muted">명성 높은 순 ↓</span>
      </div>
      {pending > 0 && (
        <p role="status" className="px-4 pb-3 text-xs text-fg-muted">
          {pending}명 계산 중
        </p>
      )}
      {rows.length > 0 && (
        <table className="table table-fixed">
          <thead>
            <tr>
              <th className="max-sm:w-[40%]">
                캐릭터<span className="sm:hidden"> / 마법부여</span>
              </th>
              <th className="max-sm:hidden">현재 마법부여</th>
              <th className="table-num w-[160px] max-md:hidden">명성</th>
              <th className="table-num w-[200px] max-md:hidden">장비 점수</th>
              <th className="table-num md:hidden sm:w-[240px]">현재 값 / 변화</th>
              <th className="table-num w-[104px] max-md:hidden">갱신</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <ResultRow key={row.character.serverId + row.character.characterId} row={row} />
            ))}
          </tbody>
        </table>
      )}
      {!rows.length && !pending && <p className="state">해당하는 캐릭터가 없습니다.</p>}
    </>
  )
}
