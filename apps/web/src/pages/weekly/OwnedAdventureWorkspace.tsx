import { Button, ChevronDownIcon, ChipGroup, PlusIcon, Tabs } from '@dfragon/ui'
import { Link, Navigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { type OwnedAdventure, MAX_OWNED_ADVENTURES, accountErrorMessage } from '#entities/account'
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
import { ADVENTURE_COLORS, orderedRosterRows, rosterColumns } from './owned-roster'

export type ManagementPanel = 'settings'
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
  const mode = active === undefined && prefs.view === 'grouped' ? 'grouped' : 'combined'

  function pick(adventureId: string): void {
    onNavigate({ adventureId })
  }

  function toggleRow(row: AdventureRosterRow): void {
    const { serverId, characterId } = row
    actions.changeCharacters(row.adventureId, [{ serverId, characterId }], !row.visible)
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
            {adventures.length > 1 && <Tabs.Tab value="all">전체 보기</Tabs.Tab>}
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
          key={`${accountId}:${solo.adventure.adventureId}`}
          group={solo}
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
                  key={accountId}
                  groupList={groups}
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
                key={`${accountId}:${group.adventure.adventureId}`}
                group={group}
                defaultOpen={index === 0}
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
  onToggle: (row: AdventureRosterRow) => void
  disabled: boolean
}

function Roster({
  groupList,
  onToggle,
  showAdventure,
  disabled
}: RosterActions & {
  groupList: readonly AdventureGroup[]
  showAdventure?: boolean
}): React.JSX.Element | null {
  const rows = orderedRosterRows(groupList)
  if (rows.length === 0) {
    return null
  }

  return (
    <AdventureRosterTable
      rows={rows}
      columns={rosterColumns(groupList)}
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
  const { adventure } = group
  const { adventureId, adventureName } = adventure

  function openSettings(): void {
    onNavigate({ adventureId, panel: 'settings' })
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
            <Button size="sm" onClick={openSettings}>
              수정
            </Button>
          </div>
        </header>
      </section>
      <section className="site-panel">
        <div className="section-title">
          <h3>주간 현황</h3>
        </div>
        <GroupStatus group={group} />
        <Roster groupList={[group]} {...rosterActions} />
      </section>
    </>
  )
}
