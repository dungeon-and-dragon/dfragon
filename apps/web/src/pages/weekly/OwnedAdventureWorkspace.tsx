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
import { useCallback, useEffect, useId, useState } from 'react'
import { AccountRequestError, type OwnedAdventure, accountErrorMessage } from '#entities/account'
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
  type RosterColumn,
  type RosterLayout
} from './AdventureRosterTable'
import { AdventureRefreshButton } from './AdventureTabsForm'
import { GroupStatus } from './OwnedGroupStatus'
import { OwnedAdventureQueries } from './OwnedAdventureQueries'
import { OwnedAdventureSettings } from './OwnedAdventureSettings'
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
import {
  ADVENTURE_COLORS,
  orderedRosterRows,
  requiresVerification,
  rosterColumns,
  rosterRows
} from './owned-roster'
import {
  EMPTY_ROSTER_FILTER,
  type RosterFilterState,
  hasActiveRosterFilters,
  matchesRosterFilter,
  summarizeRosterGroup
} from './roster-filter'
import { VisibilityActions } from './RosterVisibility'
import { useVisibilityDraft, type VisibilityDraft } from './useVisibilityDraft'
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard'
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

  const accessDenied =
    list.error instanceof AccountRequestError &&
    (list.error.status === 401 || list.error.status === 403)

  if (list.error !== null && (list.data === undefined || accessDenied)) {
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
      key={`${accountId}:${requestedId}:${activePanel ?? 'roster'}`}
      listError={list.error}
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
  listError,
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
  listError: Error | null
  actions: OwnedAdventureActions
  adventures: readonly OwnedAdventure[]
  active?: OwnedAdventure
  showSettings: boolean
  prefs: OwnedPreferences
  onNavigate: (selection: ManagementSelection) => void
  onChangeView: (view: OwnedPreferences['view']) => void
}): React.JSX.Element {
  const groups = useManagedGroups(accountId, active !== undefined ? [active] : adventures)
  const refreshTargets = groups
    .filter((group) => !requiresVerification(group))
    .map((group) => group.refreshTarget)
  const solo = active !== undefined ? groups[0] : undefined
  const activeId = active?.adventureId ?? 'all'

  function pick(adventureId: string): void {
    onNavigate({ adventureId })
  }

  function openSettings(): void {
    onNavigate({ adventureId: activeId, panel: 'settings' })
  }

  const draft = useVisibilityDraft(groups, actions, listError !== null)
  useUnsavedChangesGuard(!showSettings && draft.count > 0)

  return (
    <div className="site-panels">
      <section className="site-panel overflow-clip">
        <header className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="screen-title">내 모험단</h1>
            {adventures.length === 1 && active !== undefined && !showSettings && (
              <h2 className="flex min-w-0 text-sm font-semibold text-fg">
                <AdventureRosterLabel
                  name={active.adventureName}
                  color={ADVENTURE_COLORS[active.color]}
                />
              </h2>
            )}
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {!showSettings && <VisibilityActions draft={draft} />}
            {!showSettings && active !== undefined && (
              <Button size="sm" onClick={openSettings}>
                수정
              </Button>
            )}
            {!showSettings && refreshTargets.length > 0 && (
              <AdventureRefreshButton targets={refreshTargets} />
            )}
            <Link to="/account/adventure-verification" className="btn btn-secondary btn-sm">
              <PlusIcon aria-hidden="true" className="size-icon-sm" /> 모험단 연동
            </Link>
          </div>
        </header>
        {adventures.length > 1 && (
          <Tabs.Root value={activeId} onValueChange={pick}>
            <Tabs.List aria-label="모험단 선택">
              <Tabs.Tab value="all">전체 보기</Tabs.Tab>
              {adventures.map((adventure) => (
                <Tabs.Tab key={adventure.adventureId} value={adventure.adventureId}>
                  <AdventureRosterLabel
                    name={adventure.adventureName}
                    color={ADVENTURE_COLORS[adventure.color]}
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
      {listError !== null && (
        <StateMessage kind="error">{accountErrorMessage(listError)}</StateMessage>
      )}
      {actions.failure !== null && <StateMessage kind="error">{actions.failure}</StateMessage>}
      {solo !== undefined && showSettings && (
        <OwnedAdventureSettings
          key={`${accountId}:${activeId}`}
          group={solo}
          adventures={adventures}
          actions={actions}
          draft={draft}
          onNavigate={onNavigate}
        />
      )}
      {solo !== undefined && !showSettings && (
        <section
          key={`${accountId}:${activeId}`}
          className="site-panel"
          aria-label={solo.roster?.characters.length ? undefined : '주간 현황'}
        >
          <GroupStatus group={solo} />
          <Roster groupList={[solo]} draft={draft} />
        </section>
      )}
      {solo === undefined && (
        <AllAdventuresView
          key={accountId}
          accountId={accountId}
          groups={groups}
          view={prefs.view}
          onChangeView={onChangeView}
          draft={draft}
          onNavigate={onNavigate}
        />
      )}
    </div>
  )
}

function hasRosterChanges(preferences: ReturnType<typeof useRosterPreferences>): boolean {
  return (
    !preferences.pinned ||
    preferences.columns !== undefined ||
    preferences.groupPageSize !== DEFAULT_GROUP_PAGE_SIZE
  )
}

function AllAdventuresView({
  accountId,
  groups,
  view,
  onChangeView,
  draft,
  onNavigate
}: {
  accountId: string
  groups: readonly AdventureGroup[]
  view: OwnedPreferences['view']
  onChangeView: (view: OwnedPreferences['view']) => void
  draft: VisibilityDraft
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const [filter, setFilter] = useState<RosterFilterState>(EMPTY_ROSTER_FILTER)
  const [combinedSorting, setCombinedSorting] = useState<TableSort[]>([])
  const preferences = useRosterPreferences()
  const { pageSize, groupPageSize } = preferences
  const [combinedPageIndex, setCombinedPageIndex] = useState(0)
  const [groupPage, setGroupPage] = useState(1)
  const [resetVersion, setResetVersion] = useState(0)
  const [changedGroupCount, setChangedGroupCount] = useState(0)
  const registerChangedGroup = useCallback(() => {
    setChangedGroupCount((count) => count + 1)

    return () => setChangedGroupCount((count) => count - 1)
  }, [])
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
    hasRosterChanges(preferences) ||
    (view === 'grouped'
      ? safeGroupPage !== 1 || changedGroupCount > 0
      : safeCombinedPageIndex !== 0)
  const showFilterBar = allRows.length > 0 || hasActiveRosterFilters(filter) || canReset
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

  function renderFilterBar(columnSettings?: React.JSX.Element): React.JSX.Element | null {
    if (!showFilterBar) {
      return null
    }

    return (
      <RosterFilterBar
        rows={allRows}
        filter={filter}
        onChange={handleFilterChange}
        totalCount={allRows.length}
        filteredCount={filteredCount}
        columnSettings={columnSettings}
        hasSorting={hasSorting}
        canReset={canReset}
        onClearSorting={handleClearSorting}
        onReset={handleReset}
      />
    )
  }

  function renderCombined(
    contents?: React.JSX.Element,
    columnSettings?: React.JSX.Element
  ): React.JSX.Element {
    return (
      <>
        {renderFilterBar(columnSettings)}
        {groups.map((group) => (
          <GroupStatus key={group.adventure.adventureId} group={group} />
        ))}
        {contents}
      </>
    )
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
        {view === 'grouped' && renderFilterBar()}
        {view === 'combined' &&
          (allRows.length === 0 ? (
            renderCombined()
          ) : (
            <Roster
              key={`${accountId}:${resetVersion}`}
              groupList={groups}
              columnsByAdventure={columnsByAdventure}
              draft={draft}
              showAdventure
              filter={filter}
              renderLayout={renderCombined}
              sorting={combinedSorting}
              onSortingChange={setCombinedSorting}
              pageIndex={safeCombinedPageIndex}
              onPageIndexChange={setCombinedPageIndex}
            />
          ))}
      </section>
      {view === 'grouped' &&
        visibleGroups.map((group, index) => (
          <GroupCard
            key={`${accountId}:${group.adventure.adventureId}`}
            rosterKey={`${accountId}:${group.adventure.adventureId}:${resetVersion}`}
            group={group}
            defaultOpen={index === 0}
            registerChangedGroup={registerChangedGroup}
            filter={filter}
            draft={draft}
            onNavigate={onNavigate}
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
                disabled={draft.pending || groupPageCount === 0}
              />
            </div>
            <Select.Root
              items={GROUP_PAGE_SIZE_ITEMS}
              value={String(groupPageSize)}
              disabled={draft.pending}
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
  registerChangedGroup?: () => () => void
  draft: VisibilityDraft
}

function Roster({
  groupList,
  columnsByAdventure,
  draft,
  registerChangedGroup,
  showAdventure,
  filter,
  renderLayout,
  sorting,
  onSortingChange,
  pageIndex,
  onPageIndexChange
}: RosterActions & {
  groupList: readonly AdventureGroup[]
  columnsByAdventure?: ReadonlyMap<string, readonly RosterColumn[]>
  showAdventure?: boolean
  filter?: RosterFilterState
  renderLayout?: RosterLayout
  sorting?: readonly TableSort[]
  onSortingChange?: (sorting: TableSort[]) => void
  pageIndex?: number
  onPageIndexChange?: (next: number) => void
}): React.JSX.Element | null {
  const preferences = useRosterPreferences()
  const { pageSize } = preferences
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

  return (
    <AdventureRosterTable
      rows={rows}
      columns={rosterColumns(groupList)}
      columnsByAdventure={columnsByAdventure}
      showAdventure={showAdventure}
      draft={draft}
      filter={filter}
      renderLayout={renderLayout}
      sorting={sorting}
      onSortingChange={onSortingChange}
      onResetPreferences={resetRosterPreferences}
      canResetPreferences={hasRosterChanges(preferences)}
      registerChangedGroup={registerChangedGroup}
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
  const [open, setOpen] = useState(defaultOpen)
  const [previousDefaultOpen, setPreviousDefaultOpen] = useState(defaultOpen)
  if (previousDefaultOpen !== defaultOpen) {
    setPreviousDefaultOpen(defaultOpen)
    setOpen(defaultOpen)
  }

  const contentId = useId()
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

  function toggleGroup(): void {
    setOpen(!open)
  }

  function renderGroup(
    contents?: React.JSX.Element,
    columnSettings?: React.JSX.Element,
    clearSorting?: React.JSX.Element
  ): React.JSX.Element {
    const showClearSorting = open && clearSorting !== undefined
    const contentClass = contents ? 'border-t border-line' : undefined
    const columns = showClearSorting
      ? '@min-[520px]/group-card:grid-cols-[minmax(0,max-content)_minmax(max-content,1fr)_auto_auto]'
      : '@min-[520px]/group-card:grid-cols-[minmax(0,max-content)_minmax(max-content,1fr)_auto]'

    return (
      <section className="site-panel @container/group-card">
        <header
          className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-2 ${columns}`}
        >
          <button
            type="button"
            aria-expanded={open}
            aria-controls={contentId}
            title={adventure.adventureName}
            className="group/disclosure focus-ring-inset col-start-1 row-start-1 flex min-h-(--height-control-sm) min-w-0 cursor-pointer items-center gap-2"
            onClick={toggleGroup}
          >
            <ChevronDownIcon
              aria-hidden="true"
              className="size-icon-sm shrink-0 -rotate-90 text-fg-muted group-aria-expanded/disclosure:rotate-0"
            />
            <AdventureRosterLabel
              name={adventure.adventureName}
              color={ADVENTURE_COLORS[adventure.color]}
            />
          </button>
          <div className="col-start-2 row-start-1 flex items-center gap-1 @min-[520px]/group-card:col-start-3 @max-[520px]/group-card:[&_.btn]:h-(--height-control-md)">
            <Button size="sm" variant="ghost" onClick={openManage}>
              관리
            </Button>
            {open && columnSettings}
          </div>
          {groupRows.length > 0 && (
            <div className="col-span-2 row-start-2 flex flex-wrap items-center justify-between gap-x-2 ps-6 @min-[520px]/group-card:contents">
              <div className="flex items-center gap-2 whitespace-nowrap @min-[520px]/group-card:col-start-2 @min-[520px]/group-card:row-start-1">
                <span className="num text-xs text-fg-subtle">{countText}</span>
                <span className="inline-flex items-baseline gap-1 text-xs text-fg-subtle">
                  <span>평균 명성</span>
                  <CharacterMetric kind="fame" value={summary.averageFame} />
                </span>
              </div>
              {showClearSorting && (
                <div className="ms-auto @min-[520px]/group-card:col-start-4 @min-[520px]/group-card:row-start-1">
                  {clearSorting}
                </div>
              )}
            </div>
          )}
        </header>
        <div id={contentId} className={open ? contentClass : 'hidden'}>
          <GroupStatus group={group} />
          {contents}
        </div>
      </section>
    )
  }

  if (groupRows.length === 0) {
    return renderGroup()
  }

  return (
    <Roster
      key={rosterKey}
      groupList={[group]}
      filter={filter}
      renderLayout={renderGroup}
      {...rosterActions}
    />
  )
}
