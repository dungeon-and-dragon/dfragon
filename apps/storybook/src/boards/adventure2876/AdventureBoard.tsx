import {
  Button,
  Checkbox,
  ChipGroup,
  ChevronDownIcon,
  ConfirmPopover,
  ExternalLinkIcon,
  PlusIcon,
  Popover,
  StatusChip,
  Switch,
  Tabs,
  TextField,
  TextFieldError,
  TextFieldInput,
  TextFieldLabel,
  WarningIcon
} from '@dfragon/ui'
import { useState } from 'react'
import { ServerBadge } from '#entities/character'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { CharacterMetric } from '#widgets/character-table'
import { AdventureShell, DiscordLoginButton } from './AdventureShell'
import { OwnerWeeklyTable, PublicMemberTable, SettingsMemberTable } from './AdventureTables'
import {
  ACCOUNT_PROFILE,
  type BoardMember,
  GUILD_COLORS,
  type GuildColorId,
  type GuildColorOption,
  type GuildConfig,
  type GuildId,
  INITIAL_GUILDS,
  INITIAL_MEMBERS,
  type Page,
  VERIFICATION_CHALLENGE,
  WEEKLY_COLUMNS,
  guildColorClass,
  guildDisplayName,
  isClearedColumn
} from './adventure2876.data'
import './adventure2876.css'

const VIEW_MODE_ITEMS = [
  { value: 'combined', label: '통합' },
  { value: 'grouped', label: '그룹' }
] as const

type ViewMode = (typeof VIEW_MODE_ITEMS)[number]['value']

function GripIcon(): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      className="size-icon-sm text-fg-subtle"
      viewBox="0 0 16 16"
      fill="currentColor"
    >
      <circle cx="5.5" cy="4" r="1.2" />
      <circle cx="10.5" cy="4" r="1.2" />
      <circle cx="5.5" cy="8" r="1.2" />
      <circle cx="10.5" cy="8" r="1.2" />
      <circle cx="5.5" cy="12" r="1.2" />
      <circle cx="10.5" cy="12" r="1.2" />
    </svg>
  )
}

function GuestView({
  guilds,
  members,
  guildsById,
  onStartLogin,
  onToggleVisibility
}: {
  guilds: readonly GuildConfig[]
  members: readonly BoardMember[]
  guildsById: ReadonlyMap<GuildId, GuildConfig>
  onStartLogin: () => void
  onToggleVisibility: (characterId: string) => void
}): React.JSX.Element {
  const [sampleTab, setSampleTab] = useState<'all' | GuildId>('guild-1')
  const sampleRows =
    sampleTab === 'all' ? members : members.filter((member) => member.guildId === sampleTab)

  function handleSampleTabChange(value: string): void {
    if (value === 'all' || value === 'guild-1' || value === 'guild-2') {
      setSampleTab(value)
    }
  }

  return (
    <>
      <section className="site-panel">
        <div className="adv2876-panel-head">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="screen-title">내 모험단</h1>
            <StatusChip tone="signal">예시 체험</StatusChip>
          </div>
          <DiscordLoginButton size="md" onClick={onStartLogin} />
        </div>
        <Tabs.Root value={sampleTab} onValueChange={handleSampleTabChange}>
          <Tabs.List aria-label="예시 모험단 선택">
            <Tabs.Tab value="all">전체 보기</Tabs.Tab>
            {guilds.map((guild) => (
              <Tabs.Tab key={guild.id} value={guild.id}>
                <span
                  aria-hidden="true"
                  className={`adv2876-dot ${guildColorClass(guild.color)}`}
                />
                {guild.name}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.Root>
      </section>
      <section className="site-panel" aria-label="주간 현황 예시">
        <div className="section-title">
          <h2>주간 현황</h2>
          <span className="section-title-count">{sampleRows.length}</span>
          <div className="section-title-actions">
            <StatusChip tone="neutral">저장되지 않음</StatusChip>
          </div>
        </div>
        <OwnerWeeklyTable
          rows={sampleRows}
          guildsById={guildsById}
          showGuild={sampleTab === 'all'}
          onToggleVisibility={onToggleVisibility}
        />
      </section>
    </>
  )
}

function TermsView({
  onCancel,
  onComplete
}: {
  onCancel: () => void
  onComplete: () => void
}): React.JSX.Element {
  const [agreed, setAgreed] = useState(false)

  function handleChecked(next: boolean): void {
    setAgreed(next)
  }

  return (
    <section className="site-panel mx-auto w-full max-w-[480px]">
      <div className="section-title">
        <h1>Discord 가입</h1>
      </div>
      <div className="flex flex-col gap-6 p-4 md:p-6">
        <div className="flex items-center gap-3 rounded-panel border border-line bg-surface p-3">
          <span aria-hidden="true" className="adv2876-avatar adv2876-avatar-lg">
            {ACCOUNT_PROFILE.initial}
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="font-semibold text-fg">{ACCOUNT_PROFILE.name}</span>
            <span className="text-xs text-fg-subtle">Discord 프로필</span>
          </div>
        </div>

        <div className="divide-y divide-line rounded-panel border border-line">
          <div className="flex items-center justify-between gap-3 p-3">
            <label className="flex cursor-pointer items-center gap-3">
              <Checkbox checked={agreed} onCheckedChange={handleChecked} />
              <span className="font-semibold text-fg">이용약관 동의</span>
              <span className="badge bg-inset text-fg-muted">필수</span>
            </label>
            <Button size="sm" variant="ghost">
              보기
              <ExternalLinkIcon className="size-icon-sm" />
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3 p-3">
            <span className="text-fg-muted">개인정보처리방침 확인</span>
            <Button size="sm" variant="ghost">
              보기
              <ExternalLinkIcon className="size-icon-sm" />
            </Button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button variant="secondary" onClick={onCancel}>
            취소
          </Button>
          <Button variant="primary" disabled={!agreed} onClick={onComplete}>
            가입하기
          </Button>
        </div>
      </div>
    </section>
  )
}

function AccountGuildRow({
  guild,
  count,
  onManage
}: {
  guild: GuildConfig
  count: number
  onManage: (guildId: GuildId) => void
}): React.JSX.Element {
  function handleManage(): void {
    onManage(guild.id)
  }

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-3">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className={`adv2876-dot ${guildColorClass(guild.color)}`} />
        <span className="truncate font-semibold text-fg">{guildDisplayName(guild)}</span>
        <span className="text-xs text-fg-subtle">{guild.name}</span>
        <span className="section-title-count">{count}</span>
      </div>
      <Button size="sm" variant="ghost" onClick={handleManage}>
        관리
      </Button>
    </div>
  )
}

function AccountView({
  guilds,
  members,
  onAddGuild,
  onManageGuild,
  onLogout
}: {
  guilds: readonly GuildConfig[]
  members: readonly BoardMember[]
  onAddGuild: () => void
  onManageGuild: (guildId: GuildId) => void
  onLogout: () => void
}): React.JSX.Element {
  return (
    <>
      <section className="site-panel">
        <div className="section-title">
          <h1>계정 설정</h1>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 md:p-3">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="adv2876-avatar adv2876-avatar-lg">
              {ACCOUNT_PROFILE.initial}
            </span>
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-fg">{ACCOUNT_PROFILE.name}</span>
                <StatusChip tone="success">Discord 연결됨</StatusChip>
              </div>
              <span className="text-xs text-fg-subtle">마지막 활동 기준 30일 유지</span>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={onLogout}>
            로그아웃
          </Button>
        </div>
      </section>

      <section className="site-panel">
        <div className="section-title">
          <h2>연동한 모험단</h2>
          <span className="section-title-count">
            {guilds.length} / {ACCOUNT_PROFILE.maxGuilds}
          </span>
          <div className="section-title-actions">
            <Button size="sm" variant="secondary" onClick={onAddGuild}>
              <PlusIcon className="size-icon-sm" />
              모험단 연동
            </Button>
          </div>
        </div>
        <div className="divide-y divide-line">
          {guilds.map((guild) => (
            <AccountGuildRow
              key={guild.id}
              guild={guild}
              count={members.filter((member) => member.guildId === guild.id).length}
              onManage={onManageGuild}
            />
          ))}
        </div>
      </section>

      <section className="site-panel">
        <div className="section-title">
          <h2>회원 탈퇴</h2>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-3">
          <span className="text-xs text-fg-muted">연동 권한, 개인 설정 삭제, 숨김 상태 유지</span>
          <Button size="sm" variant="danger">
            회원 탈퇴
          </Button>
        </div>
      </section>
    </>
  )
}

function UnlinkedView({
  linkedCount,
  onStartVerification
}: {
  linkedCount: number
  onStartVerification: () => void
}): React.JSX.Element {
  return (
    <section className="site-panel mx-auto w-full max-w-[520px]">
      <div className="section-title">
        <h1>모험단 연동</h1>
        <span className="section-title-count ml-auto">
          {linkedCount} / {ACCOUNT_PROFILE.maxGuilds}
        </span>
      </div>
      <div className="flex flex-col gap-6 p-4 md:p-6">
        <div className="flex flex-col gap-3">
          <TextField>
            <TextFieldLabel>모험단명</TextFieldLabel>
            <TextFieldInput placeholder="모험단명 입력" />
          </TextField>
          <div className="flex justify-end">
            <Button variant="primary" onClick={onStartVerification}>
              인증 시작
            </Button>
          </div>
        </div>

        <dl className="grid gap-3 rounded-panel border border-line bg-surface p-4 text-xs sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <dt className="font-semibold text-fg">1. 대상 추첨</dt>
            <dd className="text-fg-muted">12부위 착용, 명성 상위 5명</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-semibold text-fg">2. 장비 해제</dt>
            <dd className="text-fg-muted">지정 부위 1곳 해제</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-semibold text-fg">3. 수동 확인</dt>
            <dd className="text-fg-muted">10분 유효, 최대 10회</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}

function VerificationView({
  isError,
  onCancel,
  onSubmit
}: {
  isError: boolean
  onCancel: () => void
  onSubmit: () => void
}): React.JSX.Element {
  const remainingAttempts = isError
    ? VERIFICATION_CHALLENGE.maxAttempts - 1
    : VERIFICATION_CHALLENGE.maxAttempts

  return (
    <section className="site-panel mx-auto w-full max-w-[520px]">
      <div className="section-title">
        <h1>모험단 인증</h1>
        <div className="section-title-actions">
          <StatusChip tone={isError ? 'warning' : 'signal'}>
            남은 시간{' '}
            <span className="num">
              {isError
                ? VERIFICATION_CHALLENGE.remainingError
                : VERIFICATION_CHALLENGE.remainingNormal}
            </span>
          </StatusChip>
        </div>
      </div>

      <div className="flex flex-col gap-6 p-4 md:p-6">
        <div className="flex items-center justify-between gap-3">
          <strong className="text-base text-fg">{VERIFICATION_CHALLENGE.guildName}</strong>
          <span className="badge bg-inset text-fg-muted">캐릭터명 비공개</span>
        </div>

        <dl className="grid grid-cols-2 gap-4 rounded-panel border border-line bg-surface p-4">
          <div className="flex flex-col gap-1">
            <dt className="label">서버</dt>
            <dd className="flex items-center gap-2 font-semibold text-fg">
              <ServerBadge serverId={VERIFICATION_CHALLENGE.serverId} />
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="label">직업</dt>
            <dd className="font-semibold text-fg">{VERIFICATION_CHALLENGE.jobName}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="label">명성</dt>
            <dd>
              <CharacterMetric kind="fame" value={VERIFICATION_CHALLENGE.fame} />
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="label">해제할 장비</dt>
            <dd>
              <span className="badge bg-inset font-semibold text-fg">
                {VERIFICATION_CHALLENGE.slot}
              </span>
            </dd>
          </div>
        </dl>

        {isError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-control bg-danger-weak px-3 py-2 text-xs text-fg-danger"
          >
            <WarningIcon className="size-icon-sm shrink-0" />
            <span>캐릭터명 불일치, 재확인 대기 8초</span>
          </div>
        )}

        <TextField invalid={isError}>
          <TextFieldLabel>캐릭터명</TextFieldLabel>
          <TextFieldInput
            defaultValue={isError ? VERIFICATION_CHALLENGE.wrongInput : undefined}
            placeholder="장비를 해제한 캐릭터명 입력"
          />
          {isError && <TextFieldError>캐릭터명이 일치하지 않습니다.</TextFieldError>}
        </TextField>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <span className={`num text-xs ${isError ? 'text-fg-danger' : 'text-fg-muted'}`}>
            남은 확인 {remainingAttempts} / {VERIFICATION_CHALLENGE.maxAttempts}회
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={onCancel}>
              취소
            </Button>
            <Button variant="primary" onClick={onSubmit}>
              확인
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

function ColorSwatchButton({
  option,
  selected,
  onSelect
}: {
  option: GuildColorOption
  selected: boolean
  onSelect: (id: GuildColorId) => void
}): React.JSX.Element {
  function handleClick(): void {
    onSelect(option.id)
  }

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={option.label}
      title={option.label}
      className="adv2876-swatch focus-ring"
      onClick={handleClick}
    >
      <span aria-hidden="true" className={`adv2876-swatch-fill ${option.swatchClass}`} />
    </button>
  )
}

function DraggableGuildChip({
  guild,
  onReorder
}: {
  guild: GuildConfig
  onReorder: (sourceId: GuildId, targetId: GuildId) => void
}): React.JSX.Element {
  function handleDragStart(event: React.DragEvent<HTMLButtonElement>): void {
    event.dataTransfer.setData('text/plain', guild.id)
  }

  function handleDragOver(event: React.DragEvent<HTMLButtonElement>): void {
    event.preventDefault()
  }

  function handleDrop(event: React.DragEvent<HTMLButtonElement>): void {
    event.preventDefault()
    const source = event.dataTransfer.getData('text/plain')

    if ((source === 'guild-1' || source === 'guild-2') && source !== guild.id) {
      onReorder(source, guild.id)
    }
  }

  function handleClick(): void {
    const other: GuildId = guild.id === 'guild-1' ? 'guild-2' : 'guild-1'
    onReorder(guild.id, other)
  }

  return (
    <button
      type="button"
      draggable
      aria-label={`${guildDisplayName(guild)} 순서 변경`}
      className="adv2876-drag-chip focus-ring"
      onClick={handleClick}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <GripIcon />
      <span aria-hidden="true" className={`adv2876-dot ${guildColorClass(guild.color)}`} />
      <span>{guildDisplayName(guild)}</span>
    </button>
  )
}

function GroupedGuildSection({
  guild,
  rows,
  guildsById,
  defaultOpen,
  onOpenManage,
  onToggleVisibility
}: {
  guild: GuildConfig
  rows: readonly BoardMember[]
  guildsById: ReadonlyMap<GuildId, GuildConfig>
  defaultOpen: boolean
  onOpenManage: (guildId: GuildId) => void
  onToggleVisibility: (characterId: string) => void
}): React.JSX.Element {
  const weeklyCount = rows.filter((row) => row.weekly).length

  function handleOpenManage(event: React.MouseEvent<HTMLButtonElement>): void {
    event.preventDefault()
    event.stopPropagation()
    onOpenManage(guild.id)
  }

  return (
    <section className="site-panel">
      <details open={defaultOpen} className="adv2876-group-details">
        <summary className="focus-ring-inset">
          <span className="flex min-w-0 items-center gap-2">
            <ChevronDownIcon aria-hidden="true" className="adv2876-group-chevron" />
            <span aria-hidden="true" className={`adv2876-dot ${guildColorClass(guild.color)}`} />
            <span className="truncate font-semibold text-fg">{guildDisplayName(guild)}</span>
            <span className="text-xs text-fg-subtle">{guild.name}</span>
            <span className="section-title-count">{rows.length}</span>
            <span className="badge bg-inset text-fg-muted max-sm:hidden">숙제 {weeklyCount}</span>
          </span>
          <Button size="sm" variant="ghost" onClick={handleOpenManage}>
            관리
          </Button>
        </summary>
        <OwnerWeeklyTable
          rows={rows}
          guildsById={guildsById}
          onToggleVisibility={onToggleVisibility}
        />
      </details>
    </section>
  )
}

function PublicGuildPanel({
  guildName,
  rows
}: {
  guildName: string
  rows: readonly BoardMember[]
}): React.JSX.Element {
  return (
    <section className="site-panel">
      <header className="adv2876-panel-head border-b border-line">
        <h1 className="screen-title">{guildName}</h1>
      </header>
      <PublicMemberTable rows={rows} />
    </section>
  )
}

export function AdventureBoard({ initialPage }: { initialPage: Page }): React.JSX.Element {
  const [page, setPage] = useState<Page>(initialPage)
  const startsUnlinked =
    initialPage === 'unlinked' || initialPage === 'verification' || initialPage === 'error'
  const [allGuilds, setGuilds] = useState<readonly GuildConfig[]>(INITIAL_GUILDS)
  const [allMembers, setMembers] = useState<readonly BoardMember[]>(INITIAL_MEMBERS)
  const [unlinkedIds, setUnlinkedIds] = useState<readonly GuildId[]>(
    startsUnlinked ? INITIAL_GUILDS.map((guild) => guild.id) : []
  )
  const guilds = allGuilds.filter((guild) => !unlinkedIds.includes(guild.id))
  const members = allMembers.filter((member) => !unlinkedIds.includes(member.guildId))
  const [activeGuildId, setActiveGuildId] = useState<GuildId>('guild-1')
  const [selected, setSelected] = useState<readonly string[]>(() =>
    initialPage === 'settings' ? INITIAL_MEMBERS.slice(0, 2).map((row) => row.characterId) : []
  )

  const guildsById = new Map(guilds.map((guild) => [guild.id, guild]))
  const activeGuild = guildsById.get(activeGuildId) ?? INITIAL_GUILDS[0]!
  const activeGuildMembers = members.filter((member) => member.guildId === activeGuild.id)
  const publicMembers = activeGuildMembers.filter((member) => member.visible)
  const activeGuildLabel =
    page === 'preview' || page === 'public' ? activeGuild.name : guildDisplayName(activeGuild)

  function handleNavigate(next: Page): void {
    if (next === 'guest') {
      handleLogout()

      return
    }

    setPage(next === 'combined' && guilds.length === 0 ? 'unlinked' : next)
  }

  function handleStartLogin(): void {
    setPage('terms')
  }

  function handleCancelTerms(): void {
    setPage('guest')
  }

  function handleCompleteTerms(): void {
    setUnlinkedIds(INITIAL_GUILDS.map((guild) => guild.id))
    setPage('unlinked')
  }

  function handleAddGuild(): void {
    setPage('unlinked')
  }

  function handleStartVerification(): void {
    setPage('verification')
  }

  function handleCancelVerification(): void {
    setPage('unlinked')
  }

  function handleSubmitVerification(): void {
    if (page !== 'error') {
      setPage('error')

      return
    }

    const verified = allGuilds.find((guild) => guild.name === VERIFICATION_CHALLENGE.guildName)
    setUnlinkedIds(unlinkedIds.filter((id) => id !== verified?.id))
    setPage('combined')
  }

  function handleUnlink(): void {
    const remaining = guilds.filter((guild) => guild.id !== activeGuild.id)
    setUnlinkedIds([...unlinkedIds, activeGuild.id])
    setSelected([])
    setActiveGuildId(remaining[0]?.id ?? 'guild-1')
    setPage(remaining.length === 0 ? 'unlinked' : 'combined')
  }

  function handleLogout(): void {
    setUnlinkedIds([])
    setGuilds(INITIAL_GUILDS)
    setMembers(INITIAL_MEMBERS)
    setSelected([])
    setActiveGuildId('guild-1')
    setPage('guest')
  }

  function handleTabChange(value: string): void {
    if (value === 'all') {
      setSelected([])
      setPage('combined')

      return
    }

    if (value === 'guild-1' || value === 'guild-2') {
      setActiveGuildId(value)
      setSelected([])
      setPage('manage')
    }
  }

  function handleViewModeChange(next: ViewMode): void {
    setPage(next)
  }

  function handleOpenManage(guildId: GuildId): void {
    setActiveGuildId(guildId)
    setSelected([])
    setPage('manage')
  }

  function handleOpenActiveManage(): void {
    setSelected([])
    setPage('manage')
  }

  function handleOpenPreview(): void {
    setPage('preview')
  }

  function handleOpenSettings(): void {
    setSelected(activeGuildMembers.slice(0, 2).map((row) => row.characterId))
    setPage('settings')
  }

  function handleToggleVisibility(characterId: string): void {
    setMembers((current) =>
      current.map((row) =>
        row.characterId === characterId ? { ...row, visible: !row.visible } : row
      )
    )
  }

  function handleToggleWeekly(characterId: string): void {
    setMembers((current) =>
      current.map((row) =>
        row.characterId === characterId ? { ...row, weekly: !row.weekly } : row
      )
    )
  }

  function handleSelectRow(characterId: string): void {
    setSelected((current) =>
      current.includes(characterId)
        ? current.filter((id) => id !== characterId)
        : [...current, characterId]
    )
  }

  function handleSelectAll(checked: boolean): void {
    setSelected(checked ? activeGuildMembers.map((row) => row.characterId) : [])
  }

  function applyBulk(change: Partial<Pick<BoardMember, 'visible' | 'weekly'>>): void {
    setMembers((current) =>
      current.map((row) => (selected.includes(row.characterId) ? { ...row, ...change } : row))
    )
    setSelected([])
  }

  function handleBulkShow(): void {
    applyBulk({ visible: true })
  }

  function handleBulkHide(): void {
    applyBulk({ visible: false })
  }

  function handleBulkInclude(): void {
    applyBulk({ weekly: true })
  }

  function handleBulkExclude(): void {
    applyBulk({ weekly: false })
  }

  function handleAliasChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const alias = event.target.value
    setGuilds((current) =>
      current.map((guild) => (guild.id === activeGuild.id ? { ...guild, alias } : guild))
    )
  }

  function handleColorChange(color: GuildColorId): void {
    setGuilds((current) =>
      current.map((guild) => (guild.id === activeGuild.id ? { ...guild, color } : guild))
    )
  }

  function handleDefaultVisibleChange(defaultVisible: boolean): void {
    setGuilds((current) =>
      current.map((guild) => (guild.id === activeGuild.id ? { ...guild, defaultVisible } : guild))
    )
  }

  function handleDefaultWeeklyChange(defaultWeekly: boolean): void {
    setGuilds((current) =>
      current.map((guild) => (guild.id === activeGuild.id ? { ...guild, defaultWeekly } : guild))
    )
  }

  function handleReorderGuilds(sourceId: GuildId, targetId: GuildId): void {
    setGuilds((current) => {
      const sourceIndex = current.findIndex((item) => item.id === sourceId)
      const targetIndex = current.findIndex((item) => item.id === targetId)

      if (sourceIndex < 0 || targetIndex < 0) {
        return current
      }

      const next = [...current]
      const [moved] = next.splice(sourceIndex, 1)

      if (moved !== undefined) {
        next.splice(targetIndex, 0, moved)
      }

      return next
    })
  }

  const isOwnerWorkspace =
    page === 'combined' || page === 'grouped' || page === 'manage' || page === 'settings'
  const currentTab = page === 'combined' || page === 'grouped' ? 'all' : activeGuild.id
  const visibleCount = activeGuildMembers.filter((member) => member.visible).length
  const weeklyMembers = activeGuildMembers.filter((member) => member.weekly)
  const weeklyClearDone = weeklyMembers.reduce(
    (sum, member) =>
      sum + WEEKLY_COLUMNS.filter((column) => isClearedColumn(member, column)).length,
    0
  )
  const weeklyClearTotal = weeklyMembers.length * WEEKLY_COLUMNS.length

  return (
    <AdventureShell
      key={initialPage}
      page={page}
      activeGuildLabel={activeGuildLabel}
      onNavigate={handleNavigate}
    >
      {page === 'guest' && (
        <GuestView
          guilds={guilds}
          members={members}
          guildsById={guildsById}
          onStartLogin={handleStartLogin}
          onToggleVisibility={handleToggleVisibility}
        />
      )}

      {page === 'terms' && (
        <TermsView onCancel={handleCancelTerms} onComplete={handleCompleteTerms} />
      )}

      {page === 'account' && (
        <AccountView
          guilds={guilds}
          members={members}
          onAddGuild={handleAddGuild}
          onManageGuild={handleOpenManage}
          onLogout={handleLogout}
        />
      )}

      {page === 'unlinked' && (
        <UnlinkedView linkedCount={guilds.length} onStartVerification={handleStartVerification} />
      )}

      {(page === 'verification' || page === 'error') && (
        <VerificationView
          isError={page === 'error'}
          onCancel={handleCancelVerification}
          onSubmit={handleSubmitVerification}
        />
      )}

      {page === 'public' && <PublicGuildPanel guildName={activeGuild.name} rows={publicMembers} />}

      {page === 'preview' && (
        <>
          <section className="site-panel adv2876-preview-strip" aria-label="공개 미리보기 안내">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone="signal">공개 미리보기</StatusChip>
              <span className="text-xs text-fg-muted">방문자에게 보이는 화면</span>
            </div>
            <Button size="sm" variant="secondary" onClick={handleOpenActiveManage}>
              관리로 돌아가기
            </Button>
          </section>
          <PublicGuildPanel guildName={activeGuild.name} rows={publicMembers} />
        </>
      )}

      {isOwnerWorkspace && (
        <>
          <section className="site-panel">
            <header className="adv2876-panel-head">
              <div className="flex items-center gap-2">
                <h1 className="screen-title">내 모험단</h1>
                <span className="section-title-count">
                  {guilds.length} / {ACCOUNT_PROFILE.maxGuilds}
                </span>
              </div>
              <Button size="sm" variant="secondary" onClick={handleAddGuild}>
                <PlusIcon className="size-icon-sm" />
                모험단 연동
              </Button>
            </header>

            <Tabs.Root value={currentTab} onValueChange={handleTabChange}>
              <Tabs.List aria-label="모험단 선택">
                <Tabs.Tab value="all">전체 보기</Tabs.Tab>
                {guilds.map((guild) => (
                  <Tabs.Tab key={guild.id} value={guild.id}>
                    <span
                      aria-hidden="true"
                      className={`adv2876-dot ${guildColorClass(guild.color)}`}
                    />
                    {guildDisplayName(guild)}
                  </Tabs.Tab>
                ))}
              </Tabs.List>
            </Tabs.Root>
          </section>

          {page === 'combined' && (
            <section className="site-panel">
              <div className="section-title">
                <h2>전체 캐릭터</h2>
                <span className="section-title-count">{members.length}</span>
                <div className="section-title-actions">
                  <SegmentedChips>
                    <ChipGroup
                      aria-label="전체 보기 방식"
                      items={VIEW_MODE_ITEMS}
                      value="combined"
                      onValueChange={handleViewModeChange}
                    />
                  </SegmentedChips>
                </div>
              </div>
              <OwnerWeeklyTable
                rows={members}
                guildsById={guildsById}
                showGuild
                onToggleVisibility={handleToggleVisibility}
              />
            </section>
          )}

          {page === 'grouped' && (
            <>
              <section className="site-panel">
                <div className="section-title">
                  <h2>모험단별 그룹</h2>
                  <span className="section-title-count">{guilds.length}</span>
                  <div className="section-title-actions">
                    <SegmentedChips>
                      <ChipGroup
                        aria-label="전체 보기 방식"
                        items={VIEW_MODE_ITEMS}
                        value="grouped"
                        onValueChange={handleViewModeChange}
                      />
                    </SegmentedChips>
                  </div>
                </div>
              </section>
              {guilds.map((guild, index) => (
                <GroupedGuildSection
                  key={guild.id}
                  guild={guild}
                  rows={members.filter((member) => member.guildId === guild.id)}
                  guildsById={guildsById}
                  defaultOpen={index === 0}
                  onOpenManage={handleOpenManage}
                  onToggleVisibility={handleToggleVisibility}
                />
              ))}
            </>
          )}

          {page === 'manage' && (
            <>
              <section className="site-panel">
                <div className="adv2876-panel-head">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`adv2876-dot ${guildColorClass(activeGuild.color)}`}
                    />
                    <h2 className="truncate text-xl font-semibold text-fg">{activeGuildLabel}</h2>
                    <span className="text-xs text-fg-subtle">{activeGuild.name}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={handleOpenPreview}>
                      공개 미리보기
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleOpenSettings}>
                      공개 및 숙제 설정
                    </Button>
                  </div>
                </div>
                <dl className="flex flex-wrap gap-6 border-t border-line bg-surface px-4 py-3 md:px-3">
                  <div className="stat">
                    <dt className="stat-label">캐릭터</dt>
                    <dd className="stat-value">{activeGuildMembers.length}</dd>
                  </div>
                  <div className="stat">
                    <dt className="stat-label">공개</dt>
                    <dd className="stat-value">{visibleCount}</dd>
                  </div>
                  <div className="stat">
                    <dt className="stat-label">숙제 포함</dt>
                    <dd className="stat-value">{weeklyMembers.length}</dd>
                  </div>
                  <div className="stat">
                    <dt className="stat-label">주간 클리어</dt>
                    <dd className="stat-value">
                      {weeklyClearDone} / {weeklyClearTotal}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="site-panel">
                <div className="section-title">
                  <h3>주간 현황</h3>
                  <span className="section-title-count">{activeGuildMembers.length}</span>
                </div>
                <OwnerWeeklyTable
                  rows={activeGuildMembers}
                  guildsById={guildsById}
                  onToggleVisibility={handleToggleVisibility}
                />
              </section>
            </>
          )}

          {page === 'settings' && (
            <>
              <section className="site-panel">
                <div className="section-title">
                  <h2>모험단 설정</h2>
                  <span className="text-xs text-fg-subtle">{activeGuild.name}</span>
                  <div className="section-title-actions">
                    <Button size="sm" variant="secondary" onClick={handleOpenActiveManage}>
                      관리로 돌아가기
                    </Button>
                  </div>
                </div>

                <div className="grid gap-6 p-4 md:grid-cols-3 md:p-3">
                  <TextField size="sm">
                    <TextFieldLabel>별칭</TextFieldLabel>
                    <TextFieldInput
                      value={activeGuild.alias}
                      placeholder={activeGuild.name}
                      onChange={handleAliasChange}
                    />
                  </TextField>

                  <div className="flex flex-col gap-2">
                    <span className="field-label">구분 색상</span>
                    <div
                      role="radiogroup"
                      aria-label="구분 색상"
                      className="flex flex-wrap items-center gap-2 pt-1"
                    >
                      {GUILD_COLORS.map((option) => (
                        <ColorSwatchButton
                          key={option.id}
                          option={option}
                          selected={activeGuild.color === option.id}
                          onSelect={handleColorChange}
                        />
                      ))}
                    </div>
                  </div>

                  <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                    <legend className="field-label mb-2">새 캐릭터 기본값</legend>
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-fg">
                        <Switch
                          checked={activeGuild.defaultVisible}
                          onCheckedChange={handleDefaultVisibleChange}
                        />
                        공개
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-fg">
                        <Switch
                          checked={activeGuild.defaultWeekly}
                          onCheckedChange={handleDefaultWeeklyChange}
                        />
                        숙제 포함
                      </label>
                    </div>
                  </fieldset>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4 md:p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="label mr-1">모험단 순서</span>
                    {guilds.map((guild) => (
                      <DraggableGuildChip
                        key={guild.id}
                        guild={guild}
                        onReorder={handleReorderGuilds}
                      />
                    ))}
                  </div>
                  <ConfirmPopover
                    title="모험단 연동을 해제하시겠습니까?"
                    confirmLabel="연동 해제"
                    onConfirm={handleUnlink}
                  >
                    <Popover.Trigger render={<Button size="sm" variant="danger" />}>
                      연동 해제
                    </Popover.Trigger>
                  </ConfirmPopover>
                </div>
              </section>

              <section className="site-panel">
                <div className="section-title">
                  <h3>공개 및 숙제 설정</h3>
                  <span className="section-title-count">{activeGuildMembers.length}</span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2 md:px-3">
                  <span className="num text-xs font-semibold text-fg">
                    {selected.length}명 선택
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={selected.length === 0}
                      onClick={handleBulkShow}
                    >
                      공개
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={selected.length === 0}
                      onClick={handleBulkHide}
                    >
                      숨김
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={selected.length === 0}
                      onClick={handleBulkInclude}
                    >
                      숙제 포함
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={selected.length === 0}
                      onClick={handleBulkExclude}
                    >
                      숙제 제외
                    </Button>
                  </div>
                </div>

                <SettingsMemberTable
                  rows={activeGuildMembers}
                  selected={selected}
                  onSelect={handleSelectRow}
                  onSelectAll={handleSelectAll}
                  onToggleWeekly={handleToggleWeekly}
                  onToggleVisibility={handleToggleVisibility}
                />
              </section>
            </>
          )}
        </>
      )}
    </AdventureShell>
  )
}
