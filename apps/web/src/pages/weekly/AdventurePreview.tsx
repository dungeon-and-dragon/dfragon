import { Button, CheckIcon, IconButton, StatusChip, Tabs } from '@dfragon/ui'
import { useState } from 'react'
import { RANKING_JOBS } from '#entities/character'
import { DiscordLogin } from '#features/discord-login'
import { type SortDirection, SortableHeading } from '#shared/ui/SortableHeading'
import { CharacterCell, CharacterMetric, NarrowStats, ScoreValue } from '#widgets/character-table'
import { growSprite } from '#widgets/ranking-filter'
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
  const sorted = direction === 'descending' ? members : members.toReversed()

  function toggleVisibility(characterId: string): void {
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
          <DiscordLogin size="md" className="max-sm:px-2" />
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
          <span className="section-title-count">{sorted.length}</span>
          <div className="section-title-actions">
            <StatusChip tone="neutral">저장되지 않음</StatusChip>
          </div>
        </div>
        <div className="table-scroll @container/adventure">
          <table className="table table-fixed">
            <colgroup>
              <col />
              {showAdventure && <col className="w-[96px] @max-[980px]/adventure:hidden" />}
              <col className="w-[96px] @max-[980px]/adventure:hidden" />
              <col className="w-[108px] @max-[980px]/adventure:hidden" />
              {SAMPLE_COLUMNS.map(({ label }) => (
                <col key={label} className="w-[64px] @max-[980px]/adventure:hidden" />
              ))}
              <col className="w-[56px] @min-[980px]/adventure:hidden" />
              <col className="w-[88px] @max-[980px]/adventure:w-[52px]" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="max-sm:pl-3">
                  캐릭터
                </th>
                {showAdventure && (
                  <th scope="col" className="@max-[980px]/adventure:hidden">
                    모험단
                  </th>
                )}
                <SortableHeading
                  label="명성"
                  direction={direction}
                  sorted
                  onSort={toggleFameOrder}
                  className="table-num @max-[980px]/adventure:hidden"
                />
                <th scope="col" className="table-num @max-[980px]/adventure:hidden">
                  점수
                </th>
                {SAMPLE_COLUMNS.map(({ label }) => (
                  <th key={label} scope="col" className="text-center @max-[980px]/adventure:hidden">
                    {label}
                  </th>
                ))}
                <th scope="col" className="text-center max-sm:px-1 @min-[980px]/adventure:hidden">
                  숙제
                </th>
                <th scope="col" className="px-0 text-center">
                  공개
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row) => (
                <PreviewRow
                  key={row.characterId}
                  row={row}
                  showAdventure={showAdventure}
                  onToggleVisibility={toggleVisibility}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function PreviewRow({
  row,
  showAdventure,
  onToggleVisibility
}: {
  row: SampleCharacter
  showAdventure: boolean
  onToggleVisibility: (characterId: string) => void
}): React.JSX.Element {
  function onToggle(): void {
    onToggleVisibility(row.characterId)
  }

  const actionLabel = `${row.characterName} ${row.visible ? '숨기기' : '공개하기'}`

  return (
    <tr>
      <td className="py-0 max-sm:pl-3">
        <CharacterCell
          character={row}
          linkName={false}
          stackOnCompact
          narrowStatsClassName="@min-[980px]/adventure:hidden"
          portrait={<PreviewPortrait row={row} />}
          narrowStats={
            <>
              <NarrowStats fame={row.fame} score={row.score} />
              {showAdventure && <span className="truncate text-fg-muted">{row.adventureName}</span>}
            </>
          }
        />
      </td>
      {showAdventure && (
        <td className="truncate text-fg-muted @max-[980px]/adventure:hidden">
          {row.adventureName}
        </td>
      )}
      <td className="table-num @max-[980px]/adventure:hidden">
        <CharacterMetric kind="fame" value={row.fame} />
      </td>
      <td className="table-num @max-[980px]/adventure:hidden">
        <ScoreValue score={row.score} />
      </td>
      {SAMPLE_COLUMNS.map(({ label }, index) => (
        <td key={label} className="text-center @max-[980px]/adventure:hidden">
          {row.weekly ? (
            <SampleClearMark cleared={row.cleared[index] === true} />
          ) : (
            <span className="text-xs text-fg-subtle">제외</span>
          )}
        </td>
      ))}
      <td className="px-1 text-center @min-[980px]/adventure:hidden">
        {row.weekly ? (
          <span className="inline-flex gap-1 align-middle">
            {SAMPLE_COLUMNS.map(({ label }, index) => (
              <span
                key={label}
                role="img"
                aria-label={`${label} ${row.cleared[index] ? '완료' : '미완료'}`}
                className={`box-border inline-block size-2 rounded-full ${row.cleared[index] ? 'bg-fg-success' : 'border border-line-input'}`}
              />
            ))}
          </span>
        ) : (
          <span className="badge bg-inset text-fg-subtle">제외</span>
        )}
      </td>
      <td className="px-0 text-center">
        <span className="@max-[980px]/adventure:hidden">
          <Button
            size="sm"
            variant="ghost"
            aria-label={actionLabel}
            aria-pressed={!row.visible}
            onClick={onToggle}
          >
            <EyeIcon visible={row.visible} /> {row.visible ? '공개' : '숨김'}
          </Button>
        </span>
        <span className="@min-[980px]/adventure:hidden">
          <IconButton
            size="sm"
            aria-label={actionLabel}
            pressed={!row.visible}
            onClick={onToggle}
            icon={<EyeIcon visible={row.visible} />}
          />
        </span>
      </td>
    </tr>
  )
}

function SampleClearMark({ cleared }: { cleared: boolean }): React.JSX.Element {
  if (cleared) {
    return <CheckIcon className="inline-block size-icon-sm align-middle text-fg-success" />
  }

  return (
    <span
      aria-hidden="true"
      className="box-border inline-block size-4 rounded-control border border-dashed border-line-input align-middle"
    />
  )
}

function PreviewPortrait({ row }: { row: SampleCharacter }): React.JSX.Element {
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

function EyeIcon({ visible }: { visible: boolean }): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className="size-icon-sm"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.75" />
      {!visible && <path d="m3 3 18 18" />}
    </svg>
  )
}
