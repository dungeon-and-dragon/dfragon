import { formatNumber } from '@dfragon/lib/number-format'
import {
  ENCHANT_GRADE_SLOTS,
  type EnchantGradeRole,
  type EnchantGradeSlot
} from '@dfragon/lib/enchant-grades'
import { isSameLabItem, LAB_ITEM_TIERS, type LabItemTier } from '@dfragon/lib/lab-items'
import {
  Button,
  DataTable,
  type DataTableRow,
  MotionChevron,
  Select,
  StatusChip,
  type StatusChipTone,
  Tabs,
  TableScroll,
  TriangleIcon,
  useDataTable
} from '@dfragon/ui'
import { useState } from 'react'
import type { LabCandidateQuery } from '#ops-api/ops-client'
import type {
  LabCandidate,
  LabCandidateBadge,
  LabCandidateKind,
  LabItemCost
} from '#ops-api/ops-schemas'
import { formatDateSecond } from '#ops-app/format'
import {
  useExcludeLabCandidate,
  useLabCandidateIconUrl,
  useLabCandidates,
  useLabItems,
  useReplaceLabItems
} from '#ops-app/ops-queries'
import {
  DEFAULT_SORT,
  detailOf,
  MISSING_VALUE,
  nextSort,
  optionsOf,
  priceChangeOf,
  rarityClassesOf,
  type Sort,
  type SortKey
} from './lab-candidate-display'
import {
  groupsToSave,
  pendingTierChanges,
  savedCostOf,
  isSavedAs,
  savedTierOf,
  type TierChanges,
  type TierSlot,
  tierChangeIdOf
} from './lab-candidate-tiers'
import { CATEGORY_NAMES, ROLE_NAMES } from './lab-item-names'
import { ICON_SIZE } from './lab-fields'
import { LabCandidatePriceHistory } from './LabCandidatePriceHistory'
import { LabCandidateTooltip } from './LabCandidateTooltip'
import { panelClasses } from './panel-classes'

const KIND_TABS: readonly { kind: LabCandidateKind; label: string }[] = [
  { kind: 'TITLE', label: '칭호' },
  { kind: 'CREATURE', label: '크리쳐' },
  { kind: 'AURA', label: '오라' },
  { kind: 'ENCHANT', label: '마법부여' }
]

const ENCHANT_ROLES: readonly EnchantGradeRole[] = ['dealer', 'buffer']

const SLOT_ITEMS = ENCHANT_GRADE_SLOTS.map((value) => ({ value, label: CATEGORY_NAMES[value] }))
const ROLE_ITEMS = ENCHANT_ROLES.map((value) => ({ value, label: ROLE_NAMES[value] }))

const NO_TIER = 'none'

type TierValue = LabItemTier | typeof NO_TIER

const TIER_ITEMS: readonly { value: TierValue; label: string }[] = [
  { value: NO_TIER, label: '없음' },
  ...LAB_ITEM_TIERS.map((value) => ({ value, label: value }))
]

const BADGE_TONES: Readonly<Record<LabCandidateBadge, StatusChipTone>> = {
  미조회: 'neutral',
  '검색 없음': 'danger',
  '매물 없음': 'warning'
}

function queryOf(
  kind: LabCandidateKind,
  category: EnchantGradeSlot,
  role: EnchantGradeRole
): LabCandidateQuery {
  if (kind === 'ENCHANT') {
    return { kind, category, role }
  }

  return { kind }
}

function slotOf(query: LabCandidateQuery): TierSlot {
  if (query.kind === 'ENCHANT') {
    return { category: query.category, role: query.role }
  }

  return { category: query.kind, role: 'all' }
}

// 착용 수는 표를 통째로 바꾸므로 집계 시각이 모든 후보에 같다. 마법부여 후보는 착용 수를 세지 않아 비어 있다.
function WearCountedAt({
  candidates
}: {
  candidates: LabCandidate[] | undefined
}): React.JSX.Element | null {
  const countedAt = candidates?.find(({ wearCountedAt }) => wearCountedAt !== null)?.wearCountedAt

  if (countedAt == null) {
    return null
  }

  return (
    <span className="text-xs text-fg-subtle">
      착용 집계 <b className="num font-medium text-fg-muted">{formatDateSecond(countedAt)}</b>
    </span>
  )
}

function SortHeader({
  label,
  sortKey,
  sort,
  numeric,
  onSort
}: {
  label: string
  sortKey: SortKey
  sort: Sort
  numeric: boolean
  onSort: (key: SortKey) => void
}): React.JSX.Element {
  const sorted = sort.key === sortKey
  const ascending = sort.direction === 'asc'
  const direction = ascending ? 'ascending' : 'descending'
  const ariaSort = sorted ? direction : undefined

  function handleClick(): void {
    onSort(sortKey)
  }

  return (
    <th scope="col" aria-sort={ariaSort} className={numeric ? 'table-num' : undefined}>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex cursor-pointer items-center gap-1 focus-ring"
      >
        {label}
        {sorted && <MotionChevron variant="flip" open={ascending} aria-hidden="true" />}
      </button>
    </th>
  )
}

const ICON_SIZE_CLASSES = { md: 'size-game-icon', sm: 'size-[24px]' } as const

function CandidateIcon({
  candidate,
  size
}: {
  candidate: LabCandidate
  size: keyof typeof ICON_SIZE_CLASSES
}): React.JSX.Element {
  const iconUrl = useLabCandidateIconUrl()
  const { icon } = rarityClassesOf(candidate.itemRarity)
  const { hasIcon, iconUpdatedAt, itemName } = candidate

  return (
    <span
      aria-hidden="true"
      className={`relative ${ICON_SIZE_CLASSES[size]} shrink-0 select-none box-border overflow-hidden rounded-icon border bg-inset ${icon}`}
      style={{ borderColor: 'currentColor' }}
    >
      {hasIcon && iconUpdatedAt !== null && (
        <img
          src={iconUrl(itemName, iconUpdatedAt)}
          alt=""
          width={ICON_SIZE}
          height={ICON_SIZE}
          loading="lazy"
          className="block size-full object-contain"
        />
      )}
    </span>
  )
}

function PriceCell({
  candidate,
  expanded,
  onToggle
}: {
  candidate: LabCandidate
  expanded: boolean
  onToggle: () => void
}): React.JSX.Element {
  const change = priceChangeOf(candidate)

  return (
    <td className="table-num">
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={`${candidate.itemName} 가격 이력`}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-end gap-1 text-right focus-ring"
      >
        <span>
          {candidate.unitPrice !== null ? (
            <span className="block num whitespace-nowrap font-semibold">
              {formatNumber(candidate.unitPrice)}
            </span>
          ) : (
            <span className="text-fg-subtle">{MISSING_VALUE}</span>
          )}
          {change !== null && (
            <span
              className={`block text-2xs ${change.direction === 'up' ? 'text-fg-danger' : 'text-fg-success'}`}
            >
              <TriangleIcon
                role="img"
                aria-hidden={false}
                aria-label={change.direction === 'up' ? '상승' : '하락'}
                className={`mr-1 inline-block align-middle${change.direction === 'down' ? ' rotate-180' : ''}`}
              />
              {change.percent}
            </span>
          )}
        </span>
        <MotionChevron variant="tree" open={expanded} aria-hidden="true" className="size-icon-sm" />
      </button>
    </td>
  )
}

function TierSelect({
  itemName,
  tier,
  pending,
  locked,
  onChange
}: {
  itemName: string
  tier: LabItemTier | null
  pending: boolean
  locked: boolean
  onChange: (itemName: string, tier: LabItemTier | null) => void
}): React.JSX.Element {
  const label = `${itemName} 등급`

  function handleChange(value: string | null): void {
    const item = TIER_ITEMS.find((candidate) => candidate.value === value)

    if (item === undefined) {
      return
    }

    onChange(itemName, item.value === NO_TIER ? null : item.value)
  }

  return (
    <span className="inline-flex items-center">
      <Select.Root
        value={tier ?? NO_TIER}
        onValueChange={handleChange}
        items={TIER_ITEMS}
        disabled={locked}
      >
        <Select.Trigger size="sm" aria-label={label}>
          <Select.Value />
        </Select.Trigger>
        <Select.Popup aria-label={label}>
          {TIER_ITEMS.map((item) => (
            <Select.Item key={item.value} value={item.value}>
              <Select.ItemText>{item.label}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
      {pending && (
        <span
          role="img"
          aria-label="저장 전"
          className="ml-1 inline-block size-[6px] rounded-badge bg-signal"
        />
      )}
    </span>
  )
}

function CandidateName({
  candidate,
  role
}: {
  candidate: LabCandidate
  role: EnchantGradeRole
}): React.JSX.Element {
  const { name } = rarityClassesOf(candidate.itemRarity)

  return (
    <LabCandidateTooltip
      candidate={candidate}
      role={role}
      icon={<CandidateIcon candidate={candidate} size="sm" />}
    >
      <div tabIndex={0} className="flex min-w-0 items-center gap-3 focus-ring-inset">
        <CandidateIcon candidate={candidate} size="md" />
        <span className="flex min-w-0 flex-col">
          <span className={`min-w-0 truncate font-semibold ${name}`}>{candidate.itemName}</span>
          <span className="text-2xs text-fg-subtle">{detailOf(candidate)}</span>
        </span>
      </div>
    </LabCandidateTooltip>
  )
}

function ExcludeButton({
  itemName,
  disabled,
  onExclude
}: {
  itemName: string
  disabled: boolean
  onExclude: (itemName: string) => void
}): React.JSX.Element {
  function handleExclude(): void {
    onExclude(itemName)
  }

  return (
    <Button size="sm" disabled={disabled} aria-label={`${itemName} 제외`} onClick={handleExclude}>
      제외
    </Button>
  )
}

function EnchantFilters({
  category,
  role,
  onCategoryChange,
  onRoleChange
}: {
  category: EnchantGradeSlot
  role: EnchantGradeRole
  onCategoryChange: (category: EnchantGradeSlot) => void
  onRoleChange: (role: EnchantGradeRole) => void
}): React.JSX.Element {
  function handleCategoryChange(value: EnchantGradeSlot | null): void {
    if (value !== null) {
      onCategoryChange(value)
    }
  }

  function handleRoleChange(value: EnchantGradeRole | null): void {
    if (value !== null) {
      onRoleChange(value)
    }
  }

  return (
    <>
      <span aria-hidden="true" className="divider-v" />
      <div className="field">
        <span className="field-label">부위</span>
        <Select.Root value={category} onValueChange={handleCategoryChange} items={SLOT_ITEMS}>
          <Select.Trigger size="sm" aria-label="부위">
            <Select.Value />
          </Select.Trigger>
          <Select.Popup aria-label="부위">
            {SLOT_ITEMS.map((item) => (
              <Select.Item key={item.value} value={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
      </div>
      <div className="field">
        <span className="field-label">역할</span>
        <Select.Root value={role} onValueChange={handleRoleChange} items={ROLE_ITEMS}>
          <Select.Trigger size="sm" aria-label="역할">
            <Select.Value />
          </Select.Trigger>
          <Select.Popup aria-label="역할">
            {ROLE_ITEMS.map((item) => (
              <Select.Item key={item.value} value={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Root>
      </div>
    </>
  )
}

type CandidateTableProps = {
  slot: TierSlot
  candidates: readonly LabCandidate[]
  role: EnchantGradeRole
  sort: Sort
  tierOf: (itemName: string) => LabItemTier | null
  isPending: (itemName: string) => boolean
  isSelected: (itemName: string) => boolean
  locked: boolean
  onSort: (key: SortKey) => void
  onTierChange: (itemName: string, tier: LabItemTier | null) => void
  onExclude: (itemName: string) => void
}

function CandidateTable({
  slot,
  candidates,
  role,
  sort,
  tierOf,
  isPending,
  isSelected,
  locked,
  onSort,
  onTierChange,
  onExclude
}: CandidateTableProps): React.JSX.Element {
  const rowSelection: Record<string, boolean> = {}

  for (const candidate of candidates) {
    if (tierOf(candidate.itemName) !== null) {
      rowSelection[tierChangeIdOf(slot, candidate.itemName)] = true
    }
  }

  const table = useDataTable({
    data: candidates,
    getRowId: (candidate) => tierChangeIdOf(slot, candidate.itemName),
    sort: { id: sort.key, desc: sort.direction === 'desc' },
    enableExpanding: true,
    singleExpand: true,
    enableRowSelection: true,
    rowSelection,
    columns: [
      {
        id: 'name',
        col: <col className="w-[240px]" />,
        header: (
          <SortHeader label="이름" sortKey="name" sort={sort} numeric={false} onSort={onSort} />
        ),
        compare: (left, right) => left.itemName.localeCompare(right.itemName),
        cell: (candidate) => (
          <td>
            <CandidateName candidate={candidate} role={role} />
          </td>
        )
      },
      {
        id: 'fame',
        col: <col className="w-[76px]" />,
        header: <SortHeader label="명성" sortKey="fame" sort={sort} numeric onSort={onSort} />,
        sortValue: ({ fame }) => fame,
        cell: ({ fame }) => (
          <td className="table-num">{fame !== null ? formatNumber(fame) : MISSING_VALUE}</td>
        )
      },
      {
        id: 'options',
        header: <th scope="col">옵션</th>,
        cell: (candidate) => {
          const options = optionsOf(candidate)

          return (
            <td>
              <span className="block truncate" title={options}>
                {options !== '' ? options : MISSING_VALUE}
              </span>
            </td>
          )
        }
      },
      {
        id: 'buff',
        col: <col className="w-[150px]" />,
        header: <th scope="col">버프</th>,
        cell: ({ buffLines }) => {
          const buff = buffLines.join(', ')

          return (
            <td>
              <span className="block truncate text-fg-muted">
                {buff !== '' ? buff : MISSING_VALUE}
              </span>
            </td>
          )
        }
      },
      {
        id: 'price',
        col: <col className="w-[160px]" />,
        header: <SortHeader label="최저가" sortKey="price" sort={sort} numeric onSort={onSort} />,
        sortValue: ({ unitPrice }) => unitPrice,
        cell: (candidate, _index, _column, rowState) => {
          function handleToggleExpand(): void {
            rowState.toggleExpanded()
          }

          return (
            <PriceCell
              candidate={candidate}
              expanded={rowState.expanded}
              onToggle={handleToggleExpand}
            />
          )
        }
      },
      {
        id: 'wear',
        col: <col className="w-[64px]" />,
        header: <SortHeader label="착용" sortKey="wear" sort={sort} numeric onSort={onSort} />,
        sortValue: ({ wearCount }) => wearCount,
        cell: ({ wearCount }) => (
          <td className="table-num">
            {wearCount !== null ? formatNumber(wearCount) : MISSING_VALUE}
          </td>
        )
      },
      {
        id: 'status',
        col: <col className="w-[112px]" />,
        header: <th scope="col">상태</th>,
        cell: ({ badge }) => (
          <td>{badge !== null && <StatusChip tone={BADGE_TONES[badge]}>{badge}</StatusChip>}</td>
        )
      },
      {
        id: 'recommendation',
        col: <col className="w-[72px]" />,
        header: (
          <th scope="col" className="text-center">
            추천
          </th>
        ),
        cell: ({ recommendedTier }) => (
          <td className="text-center text-fg-muted">{recommendedTier ?? MISSING_VALUE}</td>
        )
      },
      {
        id: 'tier',
        col: <col className="w-[112px]" />,
        header: <th scope="col">등급</th>,
        cell: ({ itemName }) => (
          <td>
            <TierSelect
              itemName={itemName}
              tier={tierOf(itemName)}
              pending={isPending(itemName)}
              locked={locked}
              onChange={onTierChange}
            />
          </td>
        )
      },
      {
        id: 'exclude',
        col: <col className="w-[88px]" />,
        header: <th scope="col" aria-label="제외" />,
        cell: ({ itemName }) => (
          <td className="table-num">
            <ExcludeButton
              itemName={itemName}
              disabled={locked || isSelected(itemName)}
              onExclude={onExclude}
            />
          </td>
        )
      }
    ]
  })

  function renderHistory({ original }: DataTableRow<LabCandidate>) {
    return <LabCandidatePriceHistory itemName={original.priceItemName} />
  }

  return (
    <TableScroll>
      <div className="table-wide">
        <DataTable table={table} fixed wrap renderDetail={renderHistory} />
      </div>
    </TableScroll>
  )
}

export function LabCandidatePanel(): React.JSX.Element {
  const [kind, setKind] = useState<LabCandidateKind>('TITLE')
  const [category, setCategory] = useState<EnchantGradeSlot>('WEAPON')
  const [role, setRole] = useState<EnchantGradeRole>('dealer')
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT)
  const [changes, setChanges] = useState<TierChanges>(new Map())
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const query = queryOf(kind, category, role)
  const slot = slotOf(query)
  const candidates = useLabCandidates(query)
  const labItems = useLabItems()
  const replaceLabItems = useReplaceLabItems()
  const excludeLabCandidate = useExcludeLabCandidate()
  const groups = labItems.data?.groups ?? []
  // 저장된 묶음을 읽기 전에 저장하면 빈 묶음에서 시작한 목록이 다른 아이템을 지운다.
  const ready = candidates.data !== undefined && labItems.data !== undefined && !labItems.isError
  const pending = pendingTierChanges(groups, changes)
  const pendingIds = new Set(pending.map((change) => tierChangeIdOf(change, change.itemName)))

  function tierOf(itemName: string): LabItemTier | null {
    const change = changes.get(tierChangeIdOf(slot, itemName))

    if (change !== undefined) {
      return change.tier
    }

    return savedTierOf(groups, slot, itemName)
  }

  function isPending(itemName: string): boolean {
    return pendingIds.has(tierChangeIdOf(slot, itemName))
  }

  function isSelected(itemName: string): boolean {
    return groups.some(({ items }) =>
      items.some((item) => isSameLabItem(kind, item.itemName, itemName))
    )
  }

  function exclude(itemName: string): void {
    excludeLabCandidate.mutate(itemName, {
      onSuccess: () => {
        setChanges((current) => {
          const next = new Map(current)

          for (const [id, change] of current) {
            if (change.itemName === itemName) {
              next.delete(id)
            }
          }

          return next
        })
      }
    })
  }

  function changeTier(itemName: string, tier: LabItemTier | null): void {
    const id = tierChangeIdOf(slot, itemName)
    const next = new Map(changes)

    if (isSavedAs(groups, slot, itemName, tier)) {
      next.delete(id)
    } else {
      const cost = changeCostOf(itemName)
      next.set(id, { ...slot, itemName, tier, cost })
    }

    setChanges(next)
  }

  function changeCostOf(itemName: string): LabItemCost | null {
    const saved = savedCostOf(groups, slot, itemName)

    if (saved !== null) {
      return saved
    }

    const change = changes.get(tierChangeIdOf(slot, itemName))

    if (change === undefined) {
      return null
    }

    return change.cost
  }

  function applyRecommendations(): void {
    if (!ready || saving) {
      return
    }

    const next = new Map(changes)

    for (const { itemName, recommendedTier } of candidates.data.candidates) {
      if (recommendedTier !== null && tierOf(itemName) === null) {
        const cost = changeCostOf(itemName)
        next.set(tierChangeIdOf(slot, itemName), { ...slot, itemName, tier: recommendedTier, cost })
      }
    }

    setChanges(next)
  }

  function changeSort(key: SortKey): void {
    setSort(nextSort(sort, key))
  }

  function handleKindChange(value: unknown): void {
    const tab = KIND_TABS.find((candidate) => candidate.kind === value)

    if (tab !== undefined) {
      setKind(tab.kind)
    }
  }

  async function save(): Promise<void> {
    if (!ready) {
      return
    }

    setSaving(true)
    setSaveFailed(false)

    try {
      for (const group of groupsToSave(groups, changes)) {
        await replaceLabItems.mutateAsync(group)
      }

      setChanges(new Map())
    } catch {
      setSaveFailed(true)
    } finally {
      setSaving(false)
    }
  }

  function body(): React.JSX.Element {
    if (candidates.isError) {
      return (
        <p role="alert" className="state state-error">
          실험실 후보를 읽지 못했습니다.
        </p>
      )
    }

    if (labItems.isError) {
      return (
        <p role="alert" className="state state-error">
          실험실 아이템을 읽지 못했습니다.
        </p>
      )
    }

    if (candidates.data === undefined || labItems.data === undefined) {
      return (
        <div role="status" className="state state-pending">
          <span aria-hidden="true" className="loading-line">
            <span />
          </span>
        </div>
      )
    }

    if (candidates.data.candidates.length === 0) {
      return <p className="state">후보가 없습니다. 데이터 묶음을 import하면 보입니다.</p>
    }

    return (
      <CandidateTable
        key={`${slot.category}:${slot.role}`}
        slot={slot}
        candidates={candidates.data.candidates}
        role={role}
        sort={sort}
        tierOf={tierOf}
        isPending={isPending}
        isSelected={isSelected}
        locked={saving || excludeLabCandidate.isPending}
        onSort={changeSort}
        onTierChange={changeTier}
        onExclude={exclude}
      />
    )
  }

  return (
    <section aria-label="실험실 후보" className={panelClasses.box}>
      <h2 className="section-title">실험실 후보</h2>
      <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
        <Tabs.Root value={kind} onValueChange={handleKindChange}>
          <Tabs.List aria-label="후보 종류" render={<div className="shadow-none" />}>
            {KIND_TABS.map((tab) => (
              <Tabs.Tab key={tab.kind} value={tab.kind}>
                {tab.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.Root>
        {kind === 'ENCHANT' && (
          <EnchantFilters
            category={category}
            role={role}
            onCategoryChange={setCategory}
            onRoleChange={setRole}
          />
        )}
        <span className="grow" />
        <WearCountedAt candidates={candidates.data?.candidates} />
        {pending.length > 0 && (
          <span className="text-xs text-fg-subtle">
            변경 <b className="num">{formatNumber(pending.length)}</b>
          </span>
        )}
        <Button size="sm" disabled={!ready || saving} onClick={applyRecommendations}>
          추천 적용
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={!ready || saving || pending.length === 0}
          onClick={save}
        >
          저장
        </Button>
      </div>
      {saveFailed && (
        <p role="alert" className="state state-error">
          저장하지 못했습니다.
        </p>
      )}
      {excludeLabCandidate.isError && (
        <p role="alert" className="state state-error">
          제외하지 못했습니다.
        </p>
      )}
      {body()}
    </section>
  )
}
