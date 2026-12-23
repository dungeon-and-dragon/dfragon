import { Button, ChevronDownIcon, ChipGroup, PlusIcon, StatusChip, Tabs } from '@dfragon/ui'
import { Link, Navigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { type OwnedAdventure, MAX_OWNED_ADVENTURES, accountErrorMessage } from '#entities/account'
import { requestPublicAdventure } from '#entities/adventure-guild'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { StateMessage } from '#shared/ui/StateMessage'
import {
  AdventureRosterLabel,
  AdventureRosterTable,
  type AdventureRosterRow
} from './AdventureRosterTable'
import { GroupStatus } from './OwnedGroupStatus'
import { OwnedAdventureQueries } from './OwnedAdventureQueries'
import { OwnedAdventureSettings } from './OwnedAdventureSettings'
import { PublicAdventurePanel } from './PublicAdventurePanel'
import {
  type AdventureGroup,
  type OwnedAdventureActions,
  publicPreviewKey,
  useManagedAdventureList,
  useManagedGroups,
  useOwnedAdventureActions
} from './api/useOwnedManagement'
import {
  type OwnedPreferences,
  loadOwnedPreferences,
  saveOwnedPreferences
} from './owned-preferences'
import { ADVENTURE_COLORS, requiresVerification, rosterColumns, rosterRows } from './owned-roster'

export type ManagementPanel = 'settings' | 'preview'
export type ManagementSelection = { adventureId: string; panel?: ManagementPanel }

const VIEW_CHOICES = [
  { value: 'combined', label: '통합 목록' },
  { value: 'grouped', label: '모험단별 그룹' }
] as const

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
  const active = requestedId === 'all' ? undefined : (requested ?? remembered)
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

  function toggleFame(): void {
    setPrefs((current) => ({
      ...current,
      fame: current.fame === 'descending' ? 'ascending' : 'descending'
    }))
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

  if (activePanel === 'preview' && active !== undefined && !actions.pending) {
    return (
      <OwnedPreview
        key={active.adventureId}
        adventureId={active.adventureId}
        onNavigate={onNavigate}
      />
    )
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
      onSort={toggleFame}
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
  onChangeView,
  onSort
}: {
  accountId: string
  actions: OwnedAdventureActions
  adventures: readonly OwnedAdventure[]
  active?: OwnedAdventure
  showSettings: boolean
  prefs: OwnedPreferences
  onNavigate: (selection: ManagementSelection) => void
  onChangeView: (view: OwnedPreferences['view']) => void
  onSort: () => void
}): React.JSX.Element {
  const groups = useManagedGroups(accountId, active !== undefined ? [active] : adventures)
  const solo = active !== undefined ? groups[0] : undefined
  const activeId = active?.adventureId ?? 'all'
  const mode = active === undefined && prefs.view === 'grouped' ? 'grouped' : 'combined'

  function pick(adventureId: string): void {
    onNavigate({ adventureId })
  }

  function toggleRow(row: AdventureRosterRow): void {
    const { serverId, characterId } = row
    actions.changeCharacters(row.adventureId, [{ serverId, characterId }], {
      visible: !row.visible
    })
  }

  return (
    <div className="site-panels">
      <section className="site-panel">
        <header className="flex flex-wrap items-center justify-between gap-3 p-4 min-[900px]:p-3">
          <div className="flex items-center gap-2">
            <h1 className="screen-title">내 모험단</h1>
            <span className="section-title-count">
              {adventures.length} / {MAX_OWNED_ADVENTURES}
            </span>
          </div>
          <Link to="/account/adventure-verification" className="btn btn-secondary btn-sm">
            <PlusIcon aria-hidden="true" className="size-icon-sm" /> 모험단 연동
          </Link>
        </header>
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
      </section>
      {actions.failure !== null && <StateMessage kind="error">{actions.failure}</StateMessage>}
      {solo !== undefined && showSettings && (
        <OwnedAdventureSettings
          key={activeId}
          group={solo}
          adventures={adventures}
          actions={actions}
          onNavigate={onNavigate}
        />
      )}
      {solo !== undefined && !showSettings && (
        <OwnedAdventureSummary
          group={solo}
          prefs={prefs}
          onSort={onSort}
          onToggle={toggleRow}
          onNavigate={onNavigate}
          disabled={actions.pending}
        />
      )}
      {solo === undefined && (
        <>
          <section className="site-panel">
            <div className="section-title">
              <h2>{mode === 'grouped' ? '모험단별 그룹' : '전체 캐릭터'}</h2>
              <span className="section-title-count">
                {mode === 'grouped' ? adventures.length : groups.flatMap(rosterRows).length}
              </span>
              <div className="section-title-actions">
                <SegmentedChips>
                  <ChipGroup
                    aria-label="전체 보기 방식"
                    items={VIEW_CHOICES}
                    value={prefs.view}
                    onValueChange={onChangeView}
                  />
                </SegmentedChips>
              </div>
            </div>
            {mode === 'combined' && (
              <>
                {groups.map((group) => (
                  <GroupStatus key={group.adventure.adventureId} group={group} />
                ))}
                <Roster
                  groupList={groups}
                  prefs={prefs}
                  onSort={onSort}
                  onToggle={toggleRow}
                  showAdventure
                  disabled={actions.pending}
                />
              </>
            )}
          </section>
          {mode === 'grouped' &&
            groups.map((group, index) => (
              <GroupCard
                key={group.adventure.adventureId}
                group={group}
                defaultOpen={index === 0}
                prefs={prefs}
                onSort={onSort}
                onToggle={toggleRow}
                onNavigate={onNavigate}
                disabled={actions.pending}
              />
            ))}
        </>
      )}
    </div>
  )
}

type RosterActions = {
  prefs: OwnedPreferences
  onSort: () => void
  onToggle: (row: AdventureRosterRow) => void
  disabled: boolean
}

function Roster({
  groupList,
  prefs,
  onSort,
  onToggle,
  showAdventure,
  disabled
}: RosterActions & {
  groupList: readonly AdventureGroup[]
  showAdventure?: boolean
}): React.JSX.Element | null {
  const rows = groupList.flatMap(rosterRows)
  if (rows.length === 0) {
    return null
  }

  return (
    <AdventureRosterTable
      rows={rows}
      columns={rosterColumns(groupList)}
      fame={prefs.fame}
      onSort={onSort}
      showAdventure={showAdventure}
      onToggleVisibility={onToggle}
      disabled={disabled}
    />
  )
}

function GroupCard({
  group,
  defaultOpen,
  onNavigate,
  ...rosterActions
}: RosterActions & {
  group: AdventureGroup
  defaultOpen: boolean
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const { adventure } = group

  function openManage(): void {
    onNavigate({ adventureId: adventure.adventureId })
  }

  return (
    <section className="site-panel">
      <div className="relative">
        <details open={defaultOpen} className="group">
          <summary className="focus-ring-inset flex min-h-row cursor-pointer list-none items-center gap-2 px-4 pe-16 [&::-webkit-details-marker]:hidden">
            <ChevronDownIcon
              aria-hidden="true"
              className="size-icon-sm text-fg-muted group-not-open:-rotate-90"
            />
            <AdventureRosterLabel
              name={adventure.alias ?? adventure.adventureName}
              color={ADVENTURE_COLORS[adventure.color].style}
            />
            {group.roster !== undefined && (
              <span className="section-title-count">{group.roster.characters.length}</span>
            )}
          </summary>
          <GroupStatus group={group} />
          <Roster groupList={[group]} {...rosterActions} />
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
  onNavigate,
  ...rosterActions
}: RosterActions & {
  group: AdventureGroup
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const { adventure, roster, weekly } = group
  const { adventureId, adventureName } = adventure
  const rows = rosterRows(group)
  const included = rows.filter((row) => row.weekly)
  const visibleCount = rows.filter((row) => row.visible).length
  const completed = included.reduce((count, row) => count + (row.weeklyClears?.length ?? 0), 0)

  function openSettings(): void {
    onNavigate({ adventureId, panel: 'settings' })
  }

  function openPreview(): void {
    onNavigate({ adventureId, panel: 'preview' })
  }

  return (
    <>
      <section className="site-panel">
        <header className="flex flex-wrap items-center justify-between gap-3 p-4 min-[900px]:p-3">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-xl font-semibold text-fg">
              <AdventureRosterLabel
                name={adventure.alias ?? adventureName}
                color={ADVENTURE_COLORS[adventure.color].style}
              />
            </h2>
            {adventure.alias !== null && (
              <span className="truncate text-xs text-fg-subtle">{adventureName}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={rosterActions.disabled} onClick={openPreview}>
              공개 미리보기
            </Button>
            <Button size="sm" onClick={openSettings}>
              공개 및 숙제 설정
            </Button>
            {!requiresVerification(group) && (
              <Link
                to="/adventures/owned/$adventureId"
                params={{ adventureId }}
                className="btn btn-ghost btn-sm"
              >
                활동
              </Link>
            )}
          </div>
        </header>
        {roster !== undefined && !requiresVerification(group) && (
          <dl className="flex flex-wrap gap-6 border-t border-line bg-surface px-4 py-3 min-[900px]:px-3">
            <Count label="캐릭터" value={rows.length} />
            <Count label="공개" value={visibleCount} />
            <Count label="숙제 포함" value={included.length} />
            <Count
              label="주간 클리어"
              value={
                weekly !== undefined
                  ? `${completed} / ${included.length * weekly.clearNames.length}`
                  : '—'
              }
            />
          </dl>
        )}
      </section>
      <section className="site-panel">
        <div className="section-title">
          <h3>주간 현황</h3>
          <span className="section-title-count">{rows.length}</span>
        </div>
        <GroupStatus group={group} />
        <Roster groupList={[group]} {...rosterActions} />
      </section>
    </>
  )
}

function Count({ label, value }: { label: string; value: number | string }): React.JSX.Element {
  return (
    <div className="stat">
      <dt className="stat-label">{label}</dt>
      <dd className="stat-value">{value}</dd>
    </div>
  )
}

function OwnedPreview({
  adventureId,
  onNavigate
}: {
  adventureId: string
  onNavigate: (selection: ManagementSelection) => void
}): React.JSX.Element {
  const { data, error } = useQuery({
    queryKey: publicPreviewKey(adventureId),
    queryFn: ({ signal }) => requestPublicAdventure(adventureId, signal)
  })

  function back(): void {
    onNavigate({ adventureId })
  }

  return (
    <div className="site-panels">
      <section className="site-panel flex flex-wrap items-center justify-between gap-3 bg-inset px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip tone="signal">공개 미리보기</StatusChip>
          <span className="text-xs text-fg-muted">방문자에게 보이는 화면</span>
        </div>
        <Button size="sm" onClick={back}>
          관리로 돌아가기
        </Button>
      </section>
      {error !== null && <StateMessage kind="error">공개 목록을 조회하지 못했습니다.</StateMessage>}
      {data === undefined && error === null && (
        <StateMessage kind="pending">공개 목록 확인 중</StateMessage>
      )}
      {data !== undefined && error === null && <PublicAdventurePanel adventure={data} />}
    </div>
  )
}
