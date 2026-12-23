import { StatusChip, Tabs } from '@dfragon/ui'
import { useState } from 'react'
import { RANKING_JOBS } from '#entities/character'
import type { SortDirection } from '#shared/ui/SortableHeading'
import { growSprite } from '#widgets/ranking-filter'
import { AdventureRosterTable, type AdventureRosterRow } from './AdventureRosterTable'
import { sortRosterByFame } from './owned-roster'
import {
  SAMPLE_ADVENTURES,
  SAMPLE_CHARACTERS,
  SAMPLE_COLUMNS,
  type SampleCharacter
} from './adventure-sample'

export function AdventurePreview(): React.JSX.Element {
  const [selected, setSelected] = useState<string>(SAMPLE_ADVENTURES[0].name)
  const [rows, setRows] = useState(SAMPLE_CHARACTERS)
  const [direction, setDirection] = useState<SortDirection>('descending')
  const showAdventure = selected === 'all'
  const members = showAdventure ? rows : rows.filter((row) => row.adventureName === selected)

  function toggleVisibility({ characterId }: AdventureRosterRow): void {
    setRows((current) =>
      current.map((row) =>
        row.characterId === characterId ? { ...row, visible: !row.visible } : row
      )
    )
  }

  function toggleFameOrder(): void {
    setDirection(direction === 'descending' ? 'ascending' : 'descending')
  }

  return (
    <div className="site-panels">
      <section className="site-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 min-[900px]:gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="screen-title">내 모험단</h1>
            <StatusChip tone="signal">예시 체험</StatusChip>
          </div>
        </div>
        <Tabs.Root value={selected} onValueChange={setSelected}>
          <Tabs.List aria-label="예시 모험단 선택">
            <Tabs.Tab value="all">전체 보기</Tabs.Tab>
            {SAMPLE_ADVENTURES.map(({ name, color }) => (
              <Tabs.Tab key={name} value={name}>
                <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${color}`} />
                {name}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.Root>
      </section>
      <section className="site-panel" aria-label="주간 현황 예시">
        <div className="section-title">
          <h2>주간 현황</h2>
          <div className="section-title-actions">
            <StatusChip tone="neutral">저장되지 않음</StatusChip>
          </div>
        </div>
        <AdventureRosterTable
          rows={sortRosterByFame(members.map(toRosterRow), direction)}
          columns={SAMPLE_COLUMNS}
          fame={direction}
          onSort={toggleFameOrder}
          onToggleVisibility={toggleVisibility}
          showAdventure={showAdventure}
          portrait={PreviewPortrait}
        />
      </section>
    </div>
  )
}

function toRosterRow(row: SampleCharacter): AdventureRosterRow {
  const color =
    SAMPLE_ADVENTURES.find(({ name }) => name === row.adventureName)?.color ?? 'bg-chart-1'
  const weeklyClears = SAMPLE_COLUMNS.filter((_, index) => row.cleared[index]).map(
    ({ clear }) => clear
  )

  return { ...row, adventureId: row.adventureName, adventureColor: color, weeklyClears }
}

function PreviewPortrait(row: AdventureRosterRow): React.JSX.Element {
  const job = RANKING_JOBS.find((option) => option.name === row.jobName)
  const name = row.jobGrowName?.replace('眞 ', '')
  const grow = job?.grows.find(
    (option) => option.name === name && (!option.role || option.role === row.role)
  )
  const sprite = job !== undefined && grow !== undefined ? growSprite(job, grow) : undefined
  if (sprite === undefined) {
    return <span aria-hidden="true" className="absolute inset-0 bg-inset" />
  }

  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 bg-no-repeat"
      style={{
        backgroundImage: `url(${sprite.src})`,
        backgroundSize: '839px auto',
        backgroundPosition: `-${sprite.x + 30}px -${sprite.y + 1}px`
      }}
    />
  )
}
