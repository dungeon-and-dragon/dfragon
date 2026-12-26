import {
  Button,
  ChevronDownIcon,
  ChipGroup,
  Pagination,
  PlusIcon,
  Select,
  Tabs,
  type TablePaginationState,
  type TableSort
} from '@dfragon/ui'
import { Link, Navigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { type OwnedAdventure, accountErrorMessage } from '#entities/account'
import {
  DEFAULT_ROSTER_PREFERENCES,
  resetRosterPreferences,
  updateRosterPreferences,
  useRosterPreferences
} from '#shared/ui/table-preferences'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { StateMessage } from '#shared/ui/StateMessage'
import { CharacterMetric } from '#widgets/character-table'
import {
  AdventureRosterLabel,
  AdventureRosterTable,
  type AdventureRosterRow,
  type RosterColumn
} from './AdventureRosterTable'
import { GroupStatus } from './OwnedGroupStatus'
import { OwnedAdventureQueries } from './OwnedAdventureQueries'
import { OwnedAdventureSettings } from './OwnedAdventureSettings'
import type { CharacterTarget } from './api/owned-management'
import {
  type AdventureGroup,
  type OwnedAdventureActions,
  useManagedAdventureList,
  useManagedGroups,
  useOwnedAdventureActions
} from './api/useOwnedManagement'
import {
  type OwnedPreferences,
  loadOwnedPreferences,
  saveOwnedPreferences
} from './owned-preferences'
import { ADVENTURE_COLORS, orderedRosterRows, rosterColumns, rosterRows } from './owned-roster'
import {
  EMPTY_ROSTER_FILTER,
  type RosterFilterState,
  hasActiveRosterFilters,
  matchesRosterFilter,
  summarizeRosterGroup
} from './roster-filter'
import { RosterFilterBar } from './RosterFilterBar'

export type ManagementPanel = 'settings'
export type ManagementSelection = { adventureId: string; panel?: ManagementPanel }

const VIEW_CHOICES = [
  { value: 'combined', label: '통합 목록' },
  { value: 'grouped', label: '모험단별 그룹' }
] as const

const DEFAULT_GROUP_PAGE_SIZE = DEFAULT_ROSTER_PREFERENCES.groupPageSize
const GROUP_PAGE_SIZE_ITEMS = [1, 2, 3].map((size) => ({
  value: String(size),
  label: `${size}개씩`
}))

type WorkspaceProps = {
  accountId: string
  requestedId?: string
  panel?: ManagementPanel
  onNavigate: (selection: ManagementSelection) => void
}

export function OwnedAdventureWorkspace(props: WorkspaceProps): React.JSX.Element {
  return (
    <OwnedAdventureQueries>
      <Workspace {...props} />
    </OwnedAdventureQueries>
  )
}

function Workspace({
  accountId,
  requestedId,
  panel,
  onNavigate
}: WorkspaceProps): React.JSX.Element {
  const list = useManagedAdventureList(accountId)
  const actions = useOwnedAdventureActions(accountId)
  const [prefs, setPrefs] = useState(() => loadOwnedPreferences(accountId))
  const requested = list.data?.find(({ adventureId }) => adventureId === requestedId)
  const remembered = list.data?.find(({ adventureId }) => adventureId === prefs.adventureId)
  const onlyAdventure = list.data?.length === 1 ? list.data[0] : undefined
  const active = onlyAdventure ?? (requestedId === 'all' ? undefined : (requested ?? remembered))
  const activeId = active?.adventureId ?? 'all'
  const activePanel = requested !== undefined ? panel : undefined

  const selectionResolved = list.data !== undefined && list.error === null
  if (selectionResolved && prefs.adventureId !== activeId) {
    setPrefs({ ...prefs, adventureId: activeId })
  }

  useEffect(() => {
    if (selectionResolved) {
      saveOwnedPreferences(accountId, prefs)
    }
  }, [accountId, prefs, selectionResolved])

  function changeView(view: OwnedPreferences['view']): void {
    setPrefs((current) => ({ ...current, view }))
  }

  if (list.error !== null) {
    return <StateMessage kind="error">{accountErrorMessage(list.error)}</StateMessage>
  }

  if (list.data === undefined) {
    return <StateMessage kind="pending">연동한 모험단 확인 중</StateMessage>
  }

  if (list.data.length === 0) {
    return <Navigate to="/account/adventure-verification" replace />
  }

  return (
    <ManagementView
      accountId={accountId}
      actions={actions}
      adventures={list.data}
      active={active}
      showSettings={activePanel === 'settings'}
      prefs={prefs}
      onNavigate={onNavigate}
      onChangeView={changeView}
    />
  )
}

function ManagementView({
  accountId,
  actions,
  adventures,
  active,
  showSettings,
  prefs,
  onNavigate,
  onChangeView
}: {
  accountId: string
  actions: OwnedAdventureActions
  adventures: readonly OwnedAdventure[]
  active?: OwnedAdventure
  showSettings: boolean
  prefs: OwnedPreferences
  onNavigate: (selection: ManagementSelection) => void
  onChangeView: (view: OwnedPreferences['view']) => void
}): React.JSX.Element {
  const groups = useManagedGroups(accountId, active !== undefined ? [active] : adventures)
  const solo = active !== undefined ? groups[0] : undefined
  const activeId = active?.adventureId ?? 'all'

  function pick(adventureId: string): void {
    onNavigate({ adventureId })
  }

  function toggleRow(row: AdventureRosterRow): void {
    const { serverId, characterId } = row
    actions.changeCharacter(row.adventureId, { serverId, characterId }, !row.visible)
  }

  function changeVisibilityBatch(
    selectedRows: readonly AdventureRosterRow[],
    visible: boolean
  ): void {
    const byAdventure = new Map<string, CharacterTarget[]>()

    for (const row of selectedRows) {
      const existing = byAdventure.get(row.adventureId) ?? []
      existing.push({ serverId: row.serverId, characterId: row.characterId })
      byAdventure.set(row.adventureId, existing)
    }

    const batches = [...byAdventure.entries()].map(([adventureId, targets]) => ({
      adventureId,
      targets
    }))
    actions.changeCharactersBatch(batches, visible)
  }

  return (
    <div className="site-panels">
      <section className="site-panel">
        <header className="flex flex-wrap items-center justify-between gap-3 p-4 min-[900px]:p-3">
          <h1 className="screen-title">내 모험단</h1>
          <Link to="/account/adventure-verification" className="btn btn-secondary btn-sm">
            <PlusIcon aria-hidden="true" className="size-icon-sm" /> 모험단 연동
          </Link>
        </header>
        {adventures.length > 1 && (
          <Tabs.Root value={activeId} onValueChange={pick}>
            <Tabs.List aria-label="모험단 선택">
              <Tabs.Tab value="all">전체 보기</Tabs.Tab>
              {adventures.map((adventure) => (
                <Tabs.Tab key={adventure.adventureId} value={adventure.adventureId}>
                  <AdventureRosterLabel
                    name={adventure.alias ?? adventure.adventureName}
                    color={ADVENTURE_COLORS[adventure.color].style}
                  />
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </Tabs.Root>
        )}
      </section>
      <div
        role="status"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-0 top-4 z-popover flex justify-center px-4"
      >
        {actions.notice !== null && (
          <span className="rounded-control border border-line bg-surface px-4 py-2 text-sm font-semibold text-fg-success shadow-popover">
            {actions.notice.message}
          </span>
        )}
      </div>
      {actions.failure !== null && <StateMessage kind="error">{actions.failure}</StateMessage>}
      {solo !== undefined && showSettings && (
        <OwnedAdventureSettings
          key={`${accountId}:${activeId}`}
          group={solo}
          adventures={adventures}
          actions={actions}
          onNavigate={onNavigate}
        />
      )}
      {solo !== undefined && !showSettings && (
        <OwnedAdventureSummary
          key={`${accountId}:${solo.adventure.adventureId}`}
          group={solo}
          showAlias={adventures.length > 1}
          onToggle={toggleRow}
          onChangeVisibility={changeVisibilityBatch}
          onNavigate={onNavigate}
          disabled={actions.pending}
        />
      )}
      {solo === undefined && (
        <AllAdventuresView
          key={accountId}
          accountId={accountId}
          groups={groups}
          view={prefs.view}
          onChangeView={onChangeView}
          onToggle={toggleRow}
          onChangeVisibility={changeVisibilityBatch}
          onNavigate={onNavigate}
          disabled={actions.pending}
        />
      )}
    </div>
  )
}

function AllAdventuresView({
  accountId,
  groups,
  view,
  onChangeView,
  onToggle,
  onChangeVisibility,
  onNavigate,
  disabled
}: {
  accountId: string
  groups: readonly AdventureGroup[]
  view: OwnedPreferences['view']
  onChangeView: (view: OwnedPreferences['view']) => void
  onToggle: (row: AdventureRosterRow) => void
  onChangeVisibility: (rows: readonly AdventureRosterRow[], visible: boolean) => void
  onNavigate: (selection: ManagementSelection) => void
  disabled: boolean
}): React.JSX.Element {
  const [filter, setFilter] = useState<RosterFilterState>(EMPTY_ROSTER_FILTER)
  const [combinedSorting, setCombinedSorting] = useState<TableSort[]>([])
  const { pinned, pageSize, groupPageSize } = useRosterPreferences()
  const [combinedPageIndex, setCombinedPageIndex] = useState(0)
  const [groupPage, setGroupPage] = useState(1)
  const [resetVersion, setResetVersion] = useState(0)
  const allRows = orderedRosterRows(groups)
  const columnsByAdventure = new Map<string, readonly RosterColumn[]>(
    groups.map((group) => [group.adventure.adventureId, rosterColumns([group])])
  )
  const filteredCount = groups.reduce((count, group) => {
    const groupColumns = columnsByAdventure.get(group.adventure.adventureId) ?? []
    const matched = rosterRows(group).filter((row) =>
      matchesRosterFilter(row, groupColumns, filter)
    ).length

    return count + matched
  }, 0)
  const hasSorting = view === 'combined' && combinedSorting.length > 0
  const showFilterBar = allRows.length > 0 || hasActiveRosterFilters(filter)
  const groupPageCount = Math.ceil(groups.length / groupPageSize)
  const safeGroupPage = groupPageCount > 0 ? Math.min(Math.max(1, groupPage), groupPageCount) : 1
  if (groupPageCount > 0 && groupPage > groupPageCount) {
    setGroupPage(groupPageCount)
  }
  const combinedPageCount = Math.ceil(filteredCount / pageSize)
  const combinedMaxIndex = Math.max(0, combinedPageCount - 1)
  if (combinedPageIndex > combinedMaxIndex) {
    setCombinedPageIndex(combinedMaxIndex)
  }
  const safeCombinedPageIndex = Math.min(combinedPageIndex, combinedMaxIndex)
  const canReset =
    !pinned ||
    pageSize !== DEFAULT_ROSTER_PREFERENCES.pageSize ||
    groupPageSize !== DEFAULT_GROUP_PAGE_SIZE ||
    (view === 'grouped' ? safeGroupPage !== 1 : safeCombinedPageIndex !== 0)
  const visibleGroups = groups.slice(
    (safeGroupPage - 1) * groupPageSize,
    safeGroupPage * groupPageSize
  )
  const showGroupPagination =
    view === 'grouped' && (groupPageCount > 1 || groupPageSize !== DEFAULT_GROUP_PAGE_SIZE)

  function handleFilterChange(next: RosterFilterState): void {
    setFilter(next)
    setGroupPage(1)
    setCombinedPageIndex(0)
  }

  function handleViewChange(next: OwnedPreferences['view']): void {
    setGroupPage(1)
    setCombinedPageIndex(0)
    onChangeView(next)
  }

  function handleGroupPageChange(next: number): void {
    const clamped = Math.min(Math.max(1, next), Math.max(1, groupPageCount))
    setGroupPage(clamped)
  }

  function handleGroupPageSizeChange(value: string | null): void {
    if (value !== null) {
      const nextSize = Number(value)
      updateRosterPreferences({ groupPageSize: nextSize })
      setGroupPage(1)
    }
  }

  function handleClearSorting(): void {
    setCombinedSorting([])
    setCombinedPageIndex(0)
  }

  function handleReset(): void {
    setFilter(EMPTY_ROSTER_FILTER)
    setCombinedSorting([])
    setCombinedPageIndex(0)
    setGroupPage(1)
    resetRosterPreferences()
    setResetVersion((current) => current + 1)
  }

  return (
    <>
      <section className="site-panel">
        <div className="section-title">
          <h2>{view === 'grouped' ? '모험단별 그룹' : '전체 캐릭터'}</h2>
          <div className="section-title-actions">
            <SegmentedChips>
              <ChipGroup
                aria-label="전체 보기 방식"
                items={VIEW_CHOICES}
                value={view}
                onValueChange={handleViewChange}
              />
            </SegmentedChips>
          </div>
        </div>
        {showFilterBar && (
          <RosterFilterBar
            rows={allRows}
            filter={filter}
            onChange={handleFilterChange}
            totalCount={allRows.length}
            filteredCount={filteredCount}
            hasSorting={hasSorting}
            canReset={canReset}
            onClearSorting={handleClearSorting}
            onReset={handleReset}
          />
        )}
        {view === 'combined' && (
          <>
            {groups.map((group) => (
              <GroupStatus key={group.adventure.adventureId} group={group} />
            ))}
            <Roster
              key={`${accountId}:${resetVersion}`}
              groupList={groups}
              columnsByAdventure={columnsByAdventure}
              onToggle={onToggle}
              onChangeVisibility={onChangeVisibility}
              showAdventure
              disabled={disabled}
              filter={filter}
              sorting={combinedSorting}
              onSortingChange={setCombinedSorting}
              pageIndex={safeCombinedPageIndex}
              onPageIndexChange={setCombinedPageIndex}
            />
          </>
        )}
      </section>
      {view === 'grouped' &&
        visibleGroups.map((group, index) => (
          <GroupCard
            key={`${accountId}:${group.adventure.adventureId}`}
            rosterKey={`${accountId}:${group.adventure.adventureId}:${resetVersion}`}
            group={group}
            defaultOpen={index === 0}
            filter={filter}
            onToggle={onToggle}
            onChangeVisibility={onChangeVisibility}
            onNavigate={onNavigate}
            disabled={disabled}
          />
        ))}
      {showGroupPagination && (
        <section className="site-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 md:px-3">
            <div className="min-w-0 flex-[1_1_252px] [&>.pagination]:justify-start [&>.pagination]:border-t-0">
              <Pagination
                aria-label="모험단 페이지"
                page={safeGroupPage}
                pageCount={groupPageCount}
                onPageChange={handleGroupPageChange}
                disabled={disabled || groupPageCount === 0}
              />
            </div>
            <Select.Root
              items={GROUP_PAGE_SIZE_ITEMS}
              value={String(groupPageSize)}
              disabled={disabled}
              onValueChange={handleGroupPageSizeChange}
            >
              <Select.Trigger size="sm" aria-label="페이지당 모험단 수">
                <Select.Value />
              </Select.Trigger>
              <Select.Popup aria-label="페이지당 모험단 수">
                {GROUP_PAGE_SIZE_ITEMS.map((item) => (
                  <Select.Item key={item.value} value={item.value}>
                    <Select.ItemText>{item.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
          </div>
        </section>
      )}
    </>
  )
}

type RosterActions = {
  onToggle: (row: AdventureRosterRow) => void
  onChangeVisibility: (rows: readonly AdventureRosterRow[], visible: boolean) => void
  disabled: boolean
}

function Roster({
  groupList,
  columnsByAdventure,
  onToggle,
  onChangeVisibility,
  showAdventure,
  disabled,
  filter,
  sorting,
  onSortingChange,
  pageIndex,
  onPageIndexChange
}: RosterActions & {
  groupList: readonly AdventureGroup[]
  columnsByAdventure?: ReadonlyMap<string, readonly RosterColumn[]>
  showAdventure?: boolean
  filter?: RosterFilterState
  sorting?: readonly TableSort[]
  onSortingChange?: (sorting: TableSort[]) => void
  pageIndex?: number
  onPageIndexChange?: (next: number) => void
}): React.JSX.Element | null {
  const { pinned, pageSize, groupPageSize } = useRosterPreferences()
  const rows = orderedRosterRows(groupList)
  if (rows.length === 0) {
    return null
  }

  function handlePaginationChange(next: TablePaginationState): void {
    onPageIndexChange?.(next.pageIndex)
    if (next.pageSize !== pageSize) {
      updateRosterPreferences({ pageSize: next.pageSize })
    }
  }

  function handlePinnedChange(next: boolean): void {
    updateRosterPreferences({ pinned: next })
  }

  return (
    <AdventureRosterTable
      rows={rows}
      columns={rosterColumns(groupList)}
      columnsByAdventure={columnsByAdventure}
      showAdventure={showAdventure}
      onToggleVisibility={onToggle}
      onChangeVisibility={onChangeVisibility}
      disabled={disabled}
      filter={filter}
      sorting={sorting}
      onSortingChange={onSortingChange}
      pinned={pinned}
      onPinnedChange={handlePinnedChange}
      onResetPreferences={resetRosterPreferences}
      canResetPreferences={groupPageSize !== DEFAULT_GROUP_PAGE_SIZE}
      pageSize={pageSize}
      pagination={pageIndex !== undefined ? { pageIndex, pageSize } : undefined}
      onPaginationChange={handlePaginationChange}
    />
  )
}

function GroupCard({
  rosterKey,
  group,
  defaultOpen,
  filter,
  onNavigate,
  ...rosterActions
}: RosterActions & {
  rosterKey: string
  group: AdventureGroup
  defaultOpen: boolean
  filter: RosterFilterState
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const { adventure } = group
  const groupRows = rosterRows(group)
  const groupColumns = rosterColumns([group])
  const filtered = hasActiveRosterFilters(filter)
  const matchedRows = filtered
    ? groupRows.filter((row) => matchesRosterFilter(row, groupColumns, filter))
    : groupRows
  const summary = summarizeRosterGroup(matchedRows, groupRows.length)
  const countText = filtered ? `${summary.count} / ${summary.totalCount}명` : `${summary.count}명`

  function openManage(): void {
    onNavigate({ adventureId: adventure.adventureId })
  }

  return (
    <section className="site-panel">
      <div className="relative">
        <details open={defaultOpen} className="group">
          <summary className="focus-ring-inset flex min-h-row cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 pe-16 [&::-webkit-details-marker]:hidden">
            <ChevronDownIcon
              aria-hidden="true"
              className="size-icon-sm text-fg-muted group-not-open:-rotate-90"
            />
            <AdventureRosterLabel
              name={adventure.alias ?? adventure.adventureName}
              color={ADVENTURE_COLORS[adventure.color].style}
            />
            {groupRows.length > 0 && (
              <>
                <span className="num text-xs text-fg-subtle">{countText}</span>
                <span className="inline-flex items-baseline gap-1 text-xs text-fg-subtle">
                  <span>평균 명성</span>
                  <CharacterMetric kind="fame" value={summary.averageFame} />
                </span>
              </>
            )}
          </summary>
          <GroupStatus group={group} />
          <Roster key={rosterKey} groupList={[group]} filter={filter} {...rosterActions} />
        </details>
        <div className="absolute end-3 top-2">
          <Button size="sm" variant="ghost" onClick={openManage}>
            관리
          </Button>
        </div>
      </div>
    </section>
  )
}

function OwnedAdventureSummary({
  group,
  showAlias,
  onNavigate,
  ...rosterActions
}: RosterActions & {
  group: AdventureGroup
  showAlias: boolean
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const { adventure } = group
  const { adventureId, adventureName } = adventure
  const name = showAlias ? (adventure.alias ?? adventureName) : adventureName

  function openSettings(): void {
    onNavigate({ adventureId, panel: 'settings' })
  }

  return (
    <>
      <section className="site-panel">
        <header className="flex flex-wrap items-center justify-between gap-3 p-4 min-[900px]:p-3">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-xl font-semibold text-fg">
              <AdventureRosterLabel name={name} color={ADVENTURE_COLORS[adventure.color].style} />
            </h2>
            {name !== adventureName && (
              <span className="truncate text-xs text-fg-subtle">{adventureName}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={openSettings}>
              수정
            </Button>
          </div>
        </header>
      </section>
      <section className="site-panel">
        {!group.roster?.characters.length && (
          <div className="section-title">
            <h3>주간 현황</h3>
          </div>
        )}
        <GroupStatus group={group} />
        <Roster groupList={[group]} {...rosterActions} />
      </section>
    </>
  )
}
