import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  Collapsible,
  MotionChevron,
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
  hiddenRosterClearColumnsKey,
  matchesRosterFilter,
  visibleRosterColumns
} from './roster-filter'
import { VisibilityActions } from './RosterVisibility'
import { useVisibilityDraft, type VisibilityDraft } from './useVisibilityDraft'
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard'
import { RosterFilterBar } from './RosterFilterBar'
import './owned-adventure-notice.css'

export type ManagementPanel = 'settings'
export type ManagementSelection = { adventureId: string; panel?: ManagementPanel }

const VIEW_CHOICES = [
  { value: 'combined', label: '통합 목록' },
  { value: 'grouped', label: '모험단별 그룹' }
] as const

const DEFAULT_GROUP_PAGE_SIZE = DEFAULT_ROSTER_PREFERENCES.groupPageSize
const GROUP_PAGE_SIZE_ITEMS = [1, 2, 3].map((size) => {
  const value = String(size)
  const label = `${formatNumber(size)}개씩`

  return { value, label }
})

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

  function showRefreshNotice(characterCount: number): void {
    actions.showNotice(`캐릭터 ${formatNumber(characterCount)}명이 갱신됐어요.`)
  }

  const draft = useVisibilityDraft(groups, actions, listError !== null)
  useUnsavedChangesGuard(!showSettings && draft.count > 0)

  return (
    <div className="site-panels">
      {!showSettings && (
        <section className="site-panel overflow-clip">
          <h1 className="sr-only">내 모험단</h1>
          <header className="flex flex-col md:flex-row md:items-center md:justify-between">
            {adventures.length === 1 && active !== undefined ? (
              <h2 className="flex min-h-(--height-row) min-w-0 items-center px-3 text-sm font-semibold text-fg max-md:border-b max-md:border-line">
                <AdventureRosterLabel
                  name={active.adventureName}
                  color={ADVENTURE_COLORS[active.color]}
                />
              </h2>
            ) : (
              <Tabs.Root className="min-w-0" value={activeId} onValueChange={pick}>
                <Tabs.List aria-label="모험단 선택" render={<div className="md:shadow-none" />}>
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
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 px-3 py-2">
              {draft.count > 0 && <VisibilityActions draft={draft} />}
              {active !== undefined && (
                <Button size="sm" onClick={openSettings}>
                  수정
                </Button>
              )}
              {refreshTargets.length > 0 && (
                <AdventureRefreshButton
                  targets={refreshTargets}
                  onRefreshComplete={showRefreshNotice}
                />
              )}
              <Link to="/account/adventure-verification" className="btn btn-secondary btn-sm">
                <PlusIcon aria-hidden="true" className="size-icon-sm" /> 모험단 연동
              </Link>
            </div>
          </header>
        </section>
      )}
      <div
        role="status"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-0 top-2 z-popover flex justify-center px-4 md:top-4"
      >
        {actions.notice !== null && (
          <span className="owned-adventure-notice rounded-panel px-6 py-3 text-center text-[18px]/[24px] font-semibold text-canvas">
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
  const mobile = useMediaQuery('(width < 768px)', {})
  const [groupSorting, setGroupSorting] = useState<TableSort[]>([])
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
  const columnVisibility = preferences.columns?.columnVisibility
  const visibleColumnsByAdventure = new Map(
    groups.map((group) => [
      group.adventure.adventureId,
      visibleRosterColumns(rosterColumns([group]), columnVisibility)
    ])
  )
  const filteredCount = allRows.filter((row) =>
    matchesRosterFilter(row, visibleColumnsByAdventure.get(row.adventureId) ?? [], filter)
  ).length
  const activeGroupSorting = mobile ? groupSorting : undefined
  const sorting = view === 'combined' ? combinedSorting : (activeGroupSorting ?? [])
  const groupPageCount = Math.ceil(groups.length / groupPageSize)
  const safeGroupPage = groupPageCount > 0 ? Math.min(Math.max(1, groupPage), groupPageCount) : 1
  if (groupPageCount > 0 && groupPage > groupPageCount) {
    setGroupPage(groupPageCount)
  }
  const combinedPageCount = Math.ceil(filteredCount / pageSize)
  const combinedMaxIndex = Math.max(0, combinedPageCount - 1)
  const hiddenClearColumnsKey = hiddenRosterClearColumnsKey(
    filter.clearStatus,
    rosterColumns(groups),
    columnVisibility
  )
  const [previousHiddenClearColumnsKey, setPreviousHiddenClearColumnsKey] =
    useState(hiddenClearColumnsKey)
  if (previousHiddenClearColumnsKey !== hiddenClearColumnsKey) {
    setPreviousHiddenClearColumnsKey(hiddenClearColumnsKey)
    setCombinedPageIndex(0)
  } else if (combinedPageIndex > combinedMaxIndex) {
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

  function handleSortingChange(next: TableSort[]): void {
    if (view === 'combined') {
      setCombinedSorting(next)
      setCombinedPageIndex(0)
    } else {
      setGroupSorting(next)
      setGroupPage(1)
    }
  }

  function handleReset(): void {
    setFilter(EMPTY_ROSTER_FILTER)
    setCombinedSorting([])
    setGroupSorting([])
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
        sorting={sorting}
        canReset={canReset}
        onSortingChange={handleSortingChange}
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
              visibleColumnsByAdventure={visibleColumnsByAdventure}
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
            sorting={activeGroupSorting}
            onSortingChange={mobile ? handleSortingChange : undefined}
            rosterKey={`${accountId}:${group.adventure.adventureId}:${resetVersion}`}
            group={group}
            visibleClearColumns={visibleColumnsByAdventure.get(group.adventure.adventureId) ?? []}
            defaultOpen={index === 0}
            registerChangedGroup={registerChangedGroup}
            filter={filter}
            draft={draft}
            onNavigate={onNavigate}
          />
        ))}
      {showGroupPagination && (
        <section className="site-panel">
          <div className="roster-pagination flex items-center justify-between gap-2 px-3 py-2 max-[360px]:flex-col">
            <div className="min-w-0 flex-1 max-[360px]:w-full">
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
              <Select.Popup aria-label="페이지당 모험단 수" sheet>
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
  onSortingChange?: (sorting: TableSort[]) => void
  sorting?: readonly TableSort[]
  registerChangedGroup?: () => () => void
  draft: VisibilityDraft
}

function Roster({
  groupList,
  visibleColumnsByAdventure,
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
  visibleColumnsByAdventure?: ReadonlyMap<string, readonly RosterColumn[]>
  showAdventure?: boolean
  filter?: RosterFilterState
  renderLayout?: RosterLayout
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
      visibleColumnsByAdventure={visibleColumnsByAdventure}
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
  visibleClearColumns,
  defaultOpen,
  filter,
  onNavigate,
  ...rosterActions
}: RosterActions & {
  rosterKey: string
  group: AdventureGroup
  visibleClearColumns: readonly RosterColumn[]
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
  const filtered = hasActiveRosterFilters(filter)
  const totalCount = groupRows.length
  let countText = `${formatNumber(totalCount)}명`

  if (filtered) {
    const matchedCount = groupRows.filter((row) =>
      matchesRosterFilter(row, visibleClearColumns, filter)
    ).length

    countText = `${formatNumber(matchedCount)} / ${formatNumber(totalCount)}명`
  }

  function openManage(): void {
    onNavigate({ adventureId: adventure.adventureId })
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
      <Collapsible.Root
        open={open}
        onOpenChange={setOpen}
        render={<section className="site-panel @container/group-card" />}
      >
        <header
          className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-2 ${columns}`}
        >
          <Collapsible.Trigger
            aria-controls={contentId}
            title={adventure.adventureName}
            className="focus-ring-inset col-start-1 row-start-1 flex min-h-(--height-control-sm) min-w-0 cursor-pointer items-center gap-2"
          >
            <MotionChevron variant="tree" className="size-icon-sm text-fg-muted" />
            <AdventureRosterLabel
              name={adventure.adventureName}
              color={ADVENTURE_COLORS[adventure.color]}
            />
          </Collapsible.Trigger>
          <div className="col-start-2 row-start-1 flex items-center gap-1 @min-[520px]/group-card:col-start-3">
            <Button size="sm" variant="ghost" onClick={openManage}>
              관리
            </Button>
            {open && columnSettings}
          </div>
          {groupRows.length > 0 && (
            <div className="col-span-2 row-start-2 flex flex-wrap items-center justify-between gap-x-2 ps-6 @min-[520px]/group-card:contents">
              <span className="num whitespace-nowrap text-xs text-fg-subtle @min-[520px]/group-card:col-start-2 @min-[520px]/group-card:row-start-1">
                {countText}
              </span>
              {showClearSorting && (
                <div className="ms-auto @min-[520px]/group-card:col-start-4 @min-[520px]/group-card:row-start-1">
                  {clearSorting}
                </div>
              )}
            </div>
          )}
        </header>
        <Collapsible.Panel id={contentId} keepMounted inert={!open}>
          <div className={contentClass}>
            <GroupStatus group={group} />
            {contents}
          </div>
        </Collapsible.Panel>
      </Collapsible.Root>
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
