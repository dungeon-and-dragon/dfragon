import { Button } from '@dfragon/ui'
import type { WeeklyCharacter } from '#entities/adventure-guild'
import { type ReactNode, useState } from 'react'
import { useOathCatalog } from '#entities/catalog'
import { AdventureNameForm } from '#features/adventure-search'
import { SkeletonRow } from '#widgets/character-table'
import { ListBox } from '#shared/ui/ListBox'
import { AdventureTabsForm } from './AdventureTabsForm'
import { AdventureTabs } from './AdventureTabs'
import { useAdventureWeekly } from './api/useAdventureWeekly'
import { ActivityHeatmap } from './ActivityHeatmap'
import { AdventureDashboard } from './AdventureDashboard'
import { SeasonClears } from './SeasonClears'
import { adventureTabsHeight, WIDE_STICKY_TABLE_FRAME } from './sticky-head'
import { WeeklyClearTable } from './WeeklyClearTable'
import { useObservedHeight } from './use-observed-height'

const LOADING_ROWS = 5

const SCREEN = 'flex flex-col'

export function AdventureEntryScreen({
  onAdventureOpen
}: {
  onAdventureOpen: (adventureName: string) => void
}): React.JSX.Element {
  return (
    <div className={SCREEN}>
      <header className="section screen-head">
        <h1 className="screen-title">모험단</h1>
      </header>
      <div className="section">
        <AdventureNameForm initialName="" onAdventureOpen={onAdventureOpen} />
      </div>
    </div>
  )
}

export function WeeklyScreen({
  adventureName,
  season,
  onSeasonChange,
  onAdventureOpen
}: {
  adventureName: string
  season: number | undefined
  onSeasonChange: (season: number) => void
  onAdventureOpen: (adventureName: string) => void
}): React.JSX.Element {
  const [observeTabs, tabsHeight] = useObservedHeight()

  return (
    <div className={SCREEN} style={adventureTabsHeight(tabsHeight)}>
      <AdventureTabs
        ref={observeTabs}
        adventureName={adventureName}
        actions={
          <AdventureTabsForm adventureName={adventureName} onAdventureOpen={onAdventureOpen} />
        }
      />
      <div className="section">
        <AdventureDashboard
          adventureName={adventureName}
          season={season}
          onSeasonChange={onSeasonChange}
        />
      </div>
      <ActivityHeatmap adventureName={adventureName} season={season} />
      <SeasonClears key={season} adventureName={adventureName} season={season} />
      <WeeklyClearList adventureName={adventureName} />
    </div>
  )
}

const SORT_ITEMS = [
  { value: 'fame', label: '최고 명성', name: '최고 명성', tone: '' },
  { value: 'equipment', label: '최고 점수', name: '최고 장비 점수', tone: 'text-score-dealer' },
  { value: 'buff', label: '최고 점수', name: '최고 버프 점수', tone: 'text-score-buffer' }
] as const

type WeeklySort = (typeof SORT_ITEMS)[number]['value']

function sortedCharacters(rows: WeeklyCharacter[], sort: WeeklySort): WeeklyCharacter[] {
  if (sort === 'fame') {
    return rows
  }

  function score(row: WeeklyCharacter): number {
    if (row.score?.calculator !== sort) {
      return -1
    }

    return row.score.value
  }

  return rows.toSorted((a, b) => score(b) - score(a))
}

function WeeklyClearBox({
  children,
  controls
}: {
  children: ReactNode
  controls?: ReactNode
}): React.JSX.Element {
  return (
    <section aria-label="이번 주 클리어" className="section min-w-0">
      {controls}
      <div className={WIDE_STICKY_TABLE_FRAME}>{children}</div>
    </section>
  )
}

function WeeklyClearList({ adventureName }: { adventureName: string }): React.JSX.Element {
  const [sort, setSort] = useState<WeeklySort>('fame')
  const result = useAdventureWeekly(adventureName)
  const catalogResult = useOathCatalog()
  const catalog = catalogResult.status === 'success' ? catalogResult.value : null

  switch (result.status) {
    case 'loading':
      return (
        <WeeklyClearBox>
          <div aria-busy="true">
            <WeeklyClearTable
              clearNames={[]}
              rows={[]}
              catalog={catalog}
              trailing={Array.from({ length: LOADING_ROWS }, (_, index) => (
                <SkeletonRow
                  key={index}
                  rankOnNarrow={false}
                  detail
                  scorePlacement="column"
                  affiliations={[]}
                />
              ))}
            />
          </div>
        </WeeklyClearBox>
      )
    case 'error':
      return (
        <WeeklyClearBox>
          <p role="alert" className="state state-error">
            {result.message}
          </p>
        </WeeklyClearBox>
      )
    case 'success':
      if (result.value.characters.length === 0) {
        return <ListBox name={adventureName} />
      }

      return (
        <WeeklyClearBox
          controls={
            <div
              role="group"
              aria-label="이번 주 클리어 정렬"
              className="mb-3 flex justify-end gap-1"
            >
              {SORT_ITEMS.map(({ value, label, name, tone }) => {
                function selectSort(): void {
                  setSort(value)
                }

                return (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={sort === value ? 'secondary' : 'ghost'}
                    aria-pressed={sort === value}
                    aria-label={name}
                    title={name}
                    onClick={selectSort}
                  >
                    <span className={tone}>{label}</span>
                  </Button>
                )
              })}
            </div>
          }
        >
          <WeeklyClearTable
            clearNames={result.value.clearNames}
            rows={sortedCharacters(result.value.characters, sort)}
            catalog={catalog}
          />
        </WeeklyClearBox>
      )
  }
}
