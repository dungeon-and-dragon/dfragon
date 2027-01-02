import { formatNumber } from '@dfragon/lib/number-format'
import {
  BottomSheet,
  Button,
  Chip,
  ChipGroup,
  CloseIcon,
  IconButton,
  NumberField,
  Select,
  Tooltip
} from '@dfragon/ui'
import { Fragment, useId, useState } from 'react'
import {
  enhancementTextClasses,
  formatCount,
  ItemIcon,
  ItemName,
  type ItemRarity,
  raritySolidOf,
  tuneNumeral
} from '#entities/character'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  activeEnchantOf,
  activeWeaponCandidate,
  applyBulkReinforce,
  applyFullTune,
  type DraftState,
  EMPTY,
  type EnchantCandidate,
  type EquipmentCandidate,
  type EquipmentRowState,
  resolvedRowItem,
  setPointOf,
  type SimulatorExample,
  switchSetRows,
  type WeaponCandidate,
  type WeaponGrowth
} from './simulator3549.fixture'

const ROW_GRID =
  'grid grid-cols-[56px_minmax(0,1.3fr)_172px_216px_minmax(0,1fr)] items-center gap-3 border-b border-line px-3 py-2'
const PICK_BTN =
  'flex w-full min-w-0 min-h-control-sm cursor-pointer items-center gap-2 rounded-control border border-transparent px-2 py-1 text-left transition-colors hover:border-line-strong hover:bg-canvas focus-ring-inset'

const GLASS_BASE_STYLE: React.CSSProperties = {
  backdropFilter: 'blur(2px)',
  WebkitBackdropFilter: 'blur(2px)',
  background: 'rgb(30 30 30 / 70%)',
  textShadow: '0 1px 2px rgb(0 0 0 / 85%)'
}

const GLASS_ENHANCE_STYLE: React.CSSProperties = {
  ...GLASS_BASE_STYLE,
  color: '#9ef2ff'
}

const GLASS_AMPLIFY_STYLE: React.CSSProperties = {
  ...GLASS_BASE_STYLE,
  color: '#ffa0f8'
}

function numericTuneOf(row: EquipmentRowState): 0 | 1 | 2 | 3 {
  if (typeof row.tune !== 'number') {
    return 0
  }

  if (row.tune === 1 || row.tune === 2 || row.tune === 3) {
    return row.tune
  }

  return 0
}

function mobileExtraGrowthLabelOf(row: EquipmentRowState): string | null {
  if (row.isWeapon) {
    if (activeWeaponCandidate(row)?.supportsRelease) {
      return `개방률 ${row.release}%`
    }

    if (row.tune === 'complete') {
      return '조율 완료'
    }
  }

  return null
}

const TUNE_BARS: Record<1 | 2 | 3, readonly number[]> = {
  1: [0],
  2: [0, 3],
  3: [0, 3, 6]
}

function TuneStageIcon({ stage }: { stage: 1 | 2 | 3 }) {
  const gradId = useId()
  const width = stage * 3 - 1.5
  const bars = TUNE_BARS[stage]

  return (
    <svg
      width={width}
      height={9}
      viewBox={`0 0 ${width} 9`}
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_2px_rgb(0_0_0/85%)]"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="18%" stopColor="#ffff9c" />
          <stop offset="38%" stopColor="#ffe752" />
          <stop offset="68%" stopColor="#efad29" />
          <stop offset="100%" stopColor="#d67308" />
        </linearGradient>
      </defs>
      {bars.map((x) => (
        <rect key={x} x={x} y={0} width={1.5} height={9} rx={0.4} fill={`url(#${gradId})`} />
      ))}
    </svg>
  )
}

function MobileItemIcon({
  itemId,
  rarity,
  kind,
  level,
  tuneStage
}: {
  itemId: string | null
  rarity: ItemRarity | null
  kind: '강화' | '증폭'
  level: number
  tuneStage: 0 | 1 | 2 | 3
}) {
  const glassStyle = kind === '증폭' ? GLASS_AMPLIFY_STYLE : GLASS_ENHANCE_STYLE
  const showOverlay = level > 0 || tuneStage > 0

  return (
    <span
      className={`relative inline-flex size-[48px] shrink-0 overflow-hidden rounded-icon border bg-inset ${raritySolidOf(rarity)}`}
    >
      <span className="block size-full [&>*]:size-full [&>*]:rounded-none [&>*]:border-0">
        <ItemIcon itemId={itemId} rarity={rarity} />
      </span>
      {showOverlay && (
        <span
          className="num pointer-events-none absolute inset-x-0 bottom-0 flex h-[18px] items-center justify-between px-[5px] text-[11px] font-bold leading-none"
          style={glassStyle}
        >
          <span className="flex items-center">
            {tuneStage !== 0 && <TuneStageIcon stage={tuneStage} />}
          </span>
          {level > 0 && (
            <span>
              <span className="sr-only">{kind} </span>+{formatNumber(level)}
            </span>
          )}
        </span>
      )}
    </span>
  )
}

const MOBILE_MODES = [
  { label: '기본', value: '기본' },
  { label: '강화, 증폭', value: '강화, 증폭' },
  { label: '조율', value: '조율' }
] as const

const NORMAL_TUNES = [
  { label: '0', value: '0' },
  { label: 'I', value: '1' },
  { label: 'II', value: '2' },
  { label: 'III', value: '3' }
] as const

const WEAPON_TUNES_WITH_COMPLETE = [
  { label: '0', value: '0' },
  { label: 'I', value: '1' },
  { label: 'II', value: '2' },
  { label: 'III', value: '3' },
  { label: '완료', value: 'complete' }
] as const

const BULK_GRADE_ITEMS = [
  { label: '에픽', value: '에픽' },
  { label: '잠식', value: '잠식' },
  { label: '축성', value: '축성' },
  { label: '흑아', value: '흑아' }
] as const

const BULK_ENCHANT_ITEMS = [
  { label: '종결', value: '종결' },
  { label: '준종결', value: '준종결' }
] as const

type BulkGrade = (typeof BULK_GRADE_ITEMS)[number]['value']
type BulkEnchantTier = (typeof BULK_ENCHANT_ITEMS)[number]['value']

type OpenPanel =
  | { kind: 'bulk' }
  | { kind: 'item'; slotId: string }
  | { kind: 'enchant'; slotId: string }
  | null

function mobileGrowthSummaryOf(row: EquipmentRowState): string {
  if (row.isWeapon) {
    if (activeWeaponCandidate(row)?.supportsRelease) {
      return `개방률 ${row.release}%`
    }

    if (row.tune === 'complete') {
      return '조율 완료'
    }
  }

  const numericTune = typeof row.tune === 'number' ? row.tune : 0

  return `조율 ${tuneNumeral(numericTune) ?? '0'}`
}

function ReinforceInline({
  slotLabel,
  kind,
  level,
  onChange
}: {
  slotLabel: string
  kind: '강화' | '증폭'
  level: number
  onChange: (patch: { kind?: '강화' | '증폭'; level?: number }) => void
}) {
  const tone = enhancementTextClasses[kind === '증폭' ? 'amplify' : 'enhance']

  function changeKind(next: string | null) {
    if (next === '강화' || next === '증폭') {
      onChange({ kind: next })
    }
  }

  function changeLevel(next: number) {
    onChange({ level: next })
  }

  return (
    <div className="flex h-control-sm items-center gap-2">
      <Select.Root value={kind} onValueChange={changeKind}>
        <Select.Trigger aria-label={`${slotLabel} 강화 방식`} size="xs">
          {kind}
        </Select.Trigger>
        <Select.Popup>
          {(['강화', '증폭'] as const).map((opt) => (
            <Select.Item key={opt} value={opt}>
              <Select.ItemText>{opt}</Select.ItemText>
            </Select.Item>
          ))}
        </Select.Popup>
      </Select.Root>
      <div className={tone}>
        <NumberField
          aria-label={`${slotLabel} 수치`}
          value={level}
          min={0}
          max={20}
          format={{ signDisplay: 'always' }}
          onValueChange={changeLevel}
        />
      </div>
    </div>
  )
}

function WeaponGrowthInline({
  row,
  onUpdate
}: {
  row: EquipmentRowState
  onUpdate: (patch: Partial<EquipmentRowState>) => void
}) {
  const candidate = activeWeaponCandidate(row)
  if (!candidate) {
    return null
  }

  function changeRelease(release: number) {
    onUpdate({ release })
  }

  function changeCompleteTune(val: string) {
    onUpdate({ tune: val === 'complete' ? 'complete' : (Number(val) as WeaponGrowth) })
  }

  function changeNumericTune(val: string) {
    onUpdate({ tune: Number(val) as WeaponGrowth })
  }

  if (candidate.supportsRelease) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-fg-muted">개방률</span>
        <div className="w-[96px]">
          <NumberField
            aria-label="무기 개방률"
            value={row.release}
            min={0}
            max={100}
            onValueChange={changeRelease}
          />
        </div>
        <span className="num text-xs text-fg-muted">%</span>
      </div>
    )
  }

  if (candidate.supportsComplete) {
    return (
      <div className="[&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:min-w-[28px] [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs">
        <SegmentedChips>
          <ChipGroup
            aria-label="무기 조율 단계"
            items={[...WEAPON_TUNES_WITH_COMPLETE]}
            value={String(row.tune)}
            onValueChange={changeCompleteTune}
          />
        </SegmentedChips>
      </div>
    )
  }

  if (candidate.maxTune === 0) {
    return <span className="text-xs text-fg-subtle">—</span>
  }

  return (
    <div className="[&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:min-w-control-sm [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs">
      <SegmentedChips>
        <ChipGroup
          aria-label="무기 조율"
          items={[...NORMAL_TUNES]}
          value={String(typeof row.tune === 'number' ? row.tune : 0)}
          onValueChange={changeNumericTune}
        />
      </SegmentedChips>
    </div>
  )
}

function WeaponIconPicker({
  row,
  mobile,
  onUpdate
}: {
  row: EquipmentRowState
  mobile: boolean
  onUpdate: (patch: Partial<EquipmentRowState>) => void
}) {
  const candidates = row.weaponCandidatesByType[row.weaponType] ?? []
  const active = activeWeaponCandidate(row)
  const groups = ['유니크', '레전더리', '에픽', '태초'] as const

  function switchType(nextType: string) {
    const nextList = row.weaponCandidatesByType[nextType] ?? []
    const matched =
      nextList.find((c) => c.line === active?.line && c.rarityLabel === active?.rarityLabel) ??
      nextList[nextList.length - 1]
    if (!matched) {
      return
    }

    onUpdate({
      weaponType: nextType,
      candidateId: matched.id,
      tune: matched.supportsComplete && row.tune === 'complete' ? 'complete' : 0
    })
  }

  function pickWeapon(candidate: WeaponCandidate) {
    const numericTune = typeof row.tune === 'number' ? row.tune : 0
    const nextTune = candidate.supportsRelease
      ? 0
      : (Math.min(numericTune, candidate.maxTune) as WeaponGrowth)

    onUpdate({
      candidateId: candidate.id,
      tune: nextTune,
      release: candidate.supportsRelease ? 100 : row.release
    })
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      {row.weaponTypes.length > 1 && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-fg-subtle">무기 종류</span>
          <SegmentedChips>
            <ChipGroup
              aria-label="무기 종류"
              items={row.weaponTypes.map((t) => ({ label: t, value: t }))}
              value={row.weaponType}
              onValueChange={switchType}
            />
          </SegmentedChips>
        </div>
      )}

      {active && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-canvas px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <ItemIcon itemId={resolvedRowItem(row).itemId} rarity={active.rarity} size="sm" />
            <ItemName name={resolvedRowItem(row).itemName} rarity={active.rarity} />
            <span className="text-fg-subtle">
              {active.rarityLabel} {active.line}
            </span>
          </div>
        </div>
      )}

      <Tooltip.Provider>
        <div className={mobile ? 'flex flex-col gap-3' : 'flex flex-wrap gap-6'}>
          {groups.map((group) => {
            const list = candidates.filter((c) => c.group === group)
            if (list.length === 0) {
              return null
            }

            return (
              <div key={group} className="flex flex-col gap-2">
                <span className="text-xs font-medium text-fg-subtle">{group}</span>
                {mobile ? (
                  <div className="chip-list" role="group" aria-label={`${group} 무기`}>
                    {list.map((c) => {
                      function chooseMobile(on: boolean) {
                        if (on) {
                          pickWeapon(c)
                        }
                      }

                      return (
                        <Chip
                          key={c.id}
                          pressed={c.id === row.candidateId}
                          onPressedChange={chooseMobile}
                        >
                          <ItemIcon itemId={c.item.itemId} rarity={c.rarity} />
                          <ItemName
                            name={`${c.line} (${c.item.itemName})`}
                            rarity={c.rarity}
                            weight="normal"
                          />
                        </Chip>
                      )
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2" role="group" aria-label={`${group} 무기`}>
                    {list.map((c) => {
                      const selected = c.id === row.candidateId
                      function chooseDesktop() {
                        pickWeapon(c)
                      }

                      return (
                        <Tooltip.Root key={c.id}>
                          <Tooltip.Trigger
                            render={
                              <button
                                type="button"
                                aria-label={`${c.rarityLabel} ${c.line} ${c.item.itemName}`}
                                aria-pressed={selected}
                                onClick={chooseDesktop}
                                className={`focus-ring-inset flex cursor-pointer flex-col items-center gap-1 rounded-control border p-2 transition-colors ${
                                  selected
                                    ? 'border-signal bg-surface shadow-selected'
                                    : 'border-line bg-canvas hover:border-line-strong'
                                }`}
                              >
                                <ItemIcon itemId={c.item.itemId} rarity={c.rarity} />
                                <span className="text-xs text-fg-muted">{c.line}</span>
                              </button>
                            }
                          />
                          <Tooltip.Popup>
                            <div className="flex flex-col gap-1 py-1 text-left">
                              <ItemName name={c.item.itemName} rarity={c.rarity} />
                              <span className="text-xs text-fg-muted">
                                {c.rarityLabel} {c.line}
                                {c.supportsComplete ? ', 조율 0~III, 완료' : ''}
                                {c.supportsRelease ? ', 개방률 0~100%' : ''}
                              </span>
                            </div>
                          </Tooltip.Popup>
                        </Tooltip.Root>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Tooltip.Provider>
    </div>
  )
}

function ArmorIconPicker({
  row,
  mobile,
  onUpdate
}: {
  row: EquipmentRowState
  mobile: boolean
  onUpdate: (patch: Partial<EquipmentRowState>) => void
}) {
  const active = row.candidates.find((c) => c.id === row.candidateId)
  const groups = [...new Set(row.candidates.map((c) => c.group))]

  function pick(candidate: EquipmentCandidate) {
    const currentTune = typeof row.tune === 'number' ? row.tune : 0
    onUpdate({
      candidateId: candidate.id,
      tune: Math.min(currentTune, candidate.maxTune) as WeaponGrowth
    })
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      {active && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-canvas px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <ItemIcon itemId={active.item.itemId} rarity={active.rarity} size="sm" />
            <ItemName name={active.item.itemName} rarity={active.rarity} />
            <span className="text-fg-subtle">{active.rarityLabel}</span>
          </div>
          {active.conversionPrice && (
            <span className="num text-fg-warning">{active.conversionPrice}</span>
          )}
        </div>
      )}

      <Tooltip.Provider>
        <div className="flex flex-wrap gap-6">
          {groups.map((group) => {
            const list = row.candidates.filter((c) => c.group === group)

            return (
              <div key={group} className="flex flex-col gap-2">
                <span className="text-xs font-medium text-fg-subtle">{group}</span>
                {mobile ? (
                  <div className="chip-list" role="group" aria-label={`${row.slot} ${group}`}>
                    {list.map((c) => {
                      function chooseMobile(on: boolean) {
                        if (on) {
                          pick(c)
                        }
                      }

                      return (
                        <Chip
                          key={c.id}
                          pressed={c.id === row.candidateId}
                          onPressedChange={chooseMobile}
                        >
                          <ItemIcon itemId={c.item.itemId} rarity={c.rarity} />
                          <ItemName name={c.item.itemName} rarity={c.rarity} weight="normal" />
                        </Chip>
                      )
                    })}
                  </div>
                ) : (
                  <div
                    className="flex flex-wrap gap-2"
                    role="group"
                    aria-label={`${row.slot} ${group}`}
                  >
                    {list.map((c) => {
                      const selected = c.id === row.candidateId
                      function chooseDesktop() {
                        pick(c)
                      }

                      return (
                        <Tooltip.Root key={c.id}>
                          <Tooltip.Trigger
                            render={
                              <button
                                type="button"
                                aria-label={c.item.itemName ?? c.rarityLabel}
                                aria-pressed={selected}
                                onClick={chooseDesktop}
                                className={`focus-ring-inset flex cursor-pointer items-center justify-center rounded-control border p-2 transition-colors ${
                                  selected
                                    ? 'border-signal bg-surface shadow-selected'
                                    : 'border-line bg-canvas hover:border-line-strong'
                                }`}
                              >
                                <ItemIcon itemId={c.item.itemId} rarity={c.rarity} />
                              </button>
                            }
                          />
                          <Tooltip.Popup>
                            <div className="flex flex-col gap-1 py-1 text-left">
                              <ItemName name={c.item.itemName} rarity={c.rarity} />
                              <span className="text-xs text-fg-muted">{c.rarityLabel}</span>
                              {c.conversionPrice && (
                                <span className="num text-xs text-fg-warning">
                                  {c.conversionPrice}
                                </span>
                              )}
                            </div>
                          </Tooltip.Popup>
                        </Tooltip.Root>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Tooltip.Provider>
    </div>
  )
}

function EnchantPicker({
  row,
  onSelect
}: {
  row: EquipmentRowState
  onSelect: (enchantId: string) => void
}) {
  const tiers = ['종결', '준종결', '배럭'] as const
  const wornMatched = row.wornEnchantId !== null

  function selectWorn() {
    onSelect('worn')
  }

  return (
    <Tooltip.Provider>
      <div className="flex flex-col gap-3 p-4">
        {!wornMatched && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-fg-subtle">현재</span>
            <button
              type="button"
              aria-pressed={row.enchantId === 'worn'}
              onClick={selectWorn}
              className={`focus-ring-inset flex cursor-pointer items-center gap-3 rounded-control border px-3 py-2 text-left text-xs ${
                row.enchantId === 'worn'
                  ? 'border-signal bg-surface'
                  : 'border-line bg-canvas hover:border-line-strong'
              }`}
            >
              <ItemIcon itemId={null} rarity={null} size="sm" />
              <span className="min-w-0 grow text-fg">{row.wornEnchantLabel}</span>
              <span className="rounded-badge bg-inset px-2 py-1 text-xs text-fg-muted">
                착용 중
              </span>
            </button>
          </div>
        )}

        {tiers.map((tier) => {
          const list = row.enchantChoices.filter((c) => c.tier === tier)
          if (list.length === 0) {
            return null
          }

          return (
            <div key={tier} className="flex flex-col gap-2">
              <span className="text-xs font-medium text-fg-subtle">{tier}</span>
              <div
                className="grid gap-2 md:grid-cols-2"
                role="group"
                aria-label={`${tier} 마법부여`}
              >
                {list.map((choice: EnchantCandidate) => {
                  const selected = row.enchantId === choice.id
                  const isWorn = row.wornEnchantId === choice.id
                  function selectChoice() {
                    onSelect(choice.id)
                  }

                  return (
                    <Tooltip.Root key={choice.id}>
                      <Tooltip.Trigger
                        render={
                          <button
                            type="button"
                            aria-pressed={selected}
                            onClick={selectChoice}
                            className={`focus-ring-inset flex min-w-0 cursor-pointer items-center gap-3 rounded-control border px-3 py-2 text-left transition-colors ${
                              selected
                                ? 'border-signal bg-surface shadow-selected'
                                : 'border-line bg-canvas hover:border-line-strong'
                            }`}
                          >
                            <ItemIcon
                              itemId={choice.cardItemId}
                              rarity={choice.cardRarity}
                              size="sm"
                            />
                            <div className="flex min-w-0 grow flex-col gap-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-xs font-medium text-fg">
                                  {choice.primaryLabel}
                                </span>
                                {isWorn && (
                                  <span className="shrink-0 rounded-badge bg-inset px-2 py-1 text-2xs font-medium text-signal">
                                    착용 중
                                  </span>
                                )}
                              </div>
                              <div className="num flex flex-wrap items-center gap-2 text-2xs text-fg-muted">
                                <span className="text-fg-warning">{choice.priceText}</span>
                                {choice.altPriceText && <span>{choice.altPriceText}</span>}
                              </div>
                            </div>
                          </button>
                        }
                      />
                      <Tooltip.Popup>
                        <div className="flex flex-col gap-1 py-1 text-left">
                          <ItemName name={choice.cardName} rarity={choice.cardRarity} />
                          <div className="flex flex-col gap-1 text-xs text-fg-muted">
                            {choice.allLabels.map((lbl) => (
                              <span key={lbl}>{lbl}</span>
                            ))}
                          </div>
                        </div>
                      </Tooltip.Popup>
                    </Tooltip.Root>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </Tooltip.Provider>
  )
}

export function EquipmentSection({
  example,
  draft,
  mobile,
  initialPanel,
  onEdit,
  undo,
  mobileFooter
}: {
  example: SimulatorExample
  draft: DraftState
  mobile: boolean
  initialPanel: OpenPanel
  onEdit: (next: DraftState) => void
  undo?: () => void
  mobileFooter?: React.ReactNode
}) {
  const heading = useId()
  const [panel, setPanel] = useState<OpenPanel>(initialPanel)
  const [mobileMode, setMobileMode] = useState<'기본' | '강화, 증폭' | '조율'>('기본')
  const [bulkKind, setBulkKind] = useState<'강화' | '증폭'>('증폭')
  const [bulkLevel, setBulkLevel] = useState(12)
  const [bulkGrade, setBulkGrade] = useState<string>('')
  const [bulkEnchantTier, setBulkEnchantTier] = useState<string>('')
  const [mobileSheetTab, setMobileSheetTab] = useState<'item' | 'enchant'>('item')

  const currentSet = example.equipmentSets.find((s) => s.setItemId === draft.equipmentSetId)
  const setPoint = setPointOf(draft)
  const lowerCount = draft.rows.filter((r) => !r.isWeapon && r.level > bulkLevel).length

  function updateRow(slotId: string, patch: Partial<EquipmentRowState>) {
    onEdit({
      ...draft,
      rows: draft.rows.map((r) => (r.slotId === slotId ? { ...r, ...patch } : r))
    })
  }

  function applyBulkGrade(grade: BulkGrade) {
    setBulkGrade(grade)
    onEdit({
      ...draft,
      rows: draft.rows.map((row) => {
        if (row.isWeapon) {
          return row
        }

        const matched = row.candidates.find((c) => c.group === grade)
        if (!matched) {
          return row
        }

        const currentTune = typeof row.tune === 'number' ? row.tune : 0

        return {
          ...row,
          candidateId: matched.id,
          tune: Math.min(currentTune, matched.maxTune) as WeaponGrowth
        }
      })
    })
  }

  function applyBulkEnchants(tier: BulkEnchantTier) {
    setBulkEnchantTier(tier)
    onEdit({
      ...draft,
      rows: draft.rows.map((row) => {
        const matched =
          row.enchantChoices.find((c) => c.tier === tier) ??
          row.enchantChoices.find((c) => c.tier === '종결')
        if (!matched) {
          return row
        }

        return { ...row, enchantId: matched.id }
      })
    })
  }

  function changeBulkGrade(next: string) {
    applyBulkGrade(next as BulkGrade)
  }

  function changeBulkEnchant(next: string) {
    applyBulkEnchants(next as BulkEnchantTier)
  }

  function openSlot(kind: 'item' | 'enchant', slotId: string) {
    if (!mobile && panel?.kind === kind && panel.slotId === slotId) {
      setPanel(null)

      return
    }

    setMobileSheetTab(kind)
    setPanel({ kind, slotId })
  }

  function changeSet(next: string | null) {
    if (next) {
      onEdit({
        ...draft,
        equipmentSetId: next,
        rows: switchSetRows(draft.rows, next)
      })
    }
  }

  function toggleBulkPanel() {
    setPanel(panel?.kind === 'bulk' ? null : { kind: 'bulk' })
  }

  function closePanel() {
    setPanel(null)
  }

  function changeBulkReinforce(patch: { kind?: '강화' | '증폭'; level?: number }) {
    if (patch.kind) {
      setBulkKind(patch.kind)
    }

    if (patch.level !== undefined) {
      setBulkLevel(patch.level)
    }
  }

  function runBulkReinforce() {
    onEdit(applyBulkReinforce(draft, bulkKind, bulkLevel))
  }

  function runFullTune() {
    onEdit(applyFullTune(draft))
  }

  function changeMobileMode(v: string) {
    setMobileMode(v as '기본' | '강화, 증폭' | '조율')
  }

  function handleSheetOpenChange(open: boolean) {
    if (!open) {
      setPanel(null)
    }
  }

  const activeRow =
    panel && (panel.kind === 'item' || panel.kind === 'enchant')
      ? draft.rows.find((r) => r.slotId === panel.slotId)
      : undefined

  function changeSheetTab(v: string) {
    if (!activeRow) {
      return
    }

    const next = v as 'item' | 'enchant'
    setMobileSheetTab(next)
    setPanel({ kind: next, slotId: activeRow.slotId })
  }

  function renderPanelBody(targetPanel: OpenPanel) {
    if (!targetPanel) {
      return null
    }

    if (targetPanel.kind === 'bulk') {
      return (
        <div className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="w-[72px] text-xs font-medium text-fg-subtle">장비 등급</span>
            <SegmentedChips>
              <ChipGroup
                aria-label="장비 등급 일괄 변경"
                items={[...BULK_GRADE_ITEMS]}
                value={bulkGrade}
                onValueChange={changeBulkGrade}
              />
            </SegmentedChips>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="w-[72px] text-xs font-medium text-fg-subtle">마법부여</span>
            <SegmentedChips>
              <ChipGroup
                aria-label="마법부여 일괄 변경"
                items={[...BULK_ENCHANT_ITEMS]}
                value={bulkEnchantTier}
                onValueChange={changeBulkEnchant}
              />
            </SegmentedChips>
          </div>
        </div>
      )
    }

    const row = draft.rows.find((r) => r.slotId === targetPanel.slotId)
    if (!row) {
      return null
    }

    const { slotId } = row

    function updateTargetRow(patch: Partial<EquipmentRowState>) {
      updateRow(slotId, patch)
    }

    function selectTargetEnchant(enchantId: string) {
      updateRow(slotId, { enchantId })
    }

    if (targetPanel.kind === 'enchant') {
      return <EnchantPicker row={row} onSelect={selectTargetEnchant} />
    }

    if (row.isWeapon) {
      return <WeaponIconPicker row={row} mobile={mobile} onUpdate={updateTargetRow} />
    }

    return <ArmorIconPicker row={row} mobile={mobile} onUpdate={updateTargetRow} />
  }

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <header className="section-title gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 id={heading}>장비</h2>
          <Select.Root value={draft.equipmentSetId} onValueChange={changeSet}>
            <Select.Trigger aria-label="장비 세트 선택" size="sm">
              <span className="flex min-w-0 items-center gap-2">
                <ItemName name={currentSet?.setItemName ?? EMPTY} rarity="epic" weight="normal" />
                <span className="num text-xs text-fg-subtle">{formatCount(setPoint)}</span>
              </span>
            </Select.Trigger>
            <Select.Popup>
              {example.equipmentSets.map((s) => (
                <Select.Item key={s.setItemId} value={s.setItemId}>
                  <Select.ItemText>{s.setItemName}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
        </div>
        <div className="ms-auto">
          <Button size="sm" aria-expanded={panel?.kind === 'bulk'} onClick={toggleBulkPanel}>
            일괄 변경
          </Button>
        </div>
      </header>

      {!mobile && panel?.kind === 'bulk' && (
        <aside aria-label="일괄 변경" className="border-b border-line bg-inset">
          <div className="section-title justify-between bg-inset">
            <h3>일괄 변경</h3>
            <IconButton aria-label="닫기" size="sm" icon={<CloseIcon />} onClick={closePanel} />
          </div>
          {renderPanelBody(panel)}
        </aside>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-inset px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <ReinforceInline
            slotLabel="일괄"
            kind={bulkKind}
            level={bulkLevel}
            onChange={changeBulkReinforce}
          />
          <Button size="sm" variant="primary" onClick={runBulkReinforce}>
            일괄 적용 (무기 제외)
          </Button>
          {lowerCount > 0 && (
            <span className="num text-xs text-fg-muted">{lowerCount}부위 하락</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={runFullTune}>
            풀조율
          </Button>
          {mobile && (
            <SegmentedChips>
              <ChipGroup
                aria-label="빠른 편집"
                items={[...MOBILE_MODES]}
                value={mobileMode}
                onValueChange={changeMobileMode}
              />
            </SegmentedChips>
          )}
        </div>
      </div>

      {!mobile && (
        <div className={`${ROW_GRID} text-xs font-medium text-fg-subtle`}>
          <span>부위</span>
          <span>장비명</span>
          <span>강화, 증폭</span>
          <span>조율, 개방률</span>
          <span>마법부여</span>
        </div>
      )}

      {draft.rows.map((row) => {
        const item = resolvedRowItem(row)
        const enchant = activeEnchantOf(row)
        const itemOpen = !mobile && panel?.kind === 'item' && panel.slotId === row.slotId
        const enchantOpen = !mobile && panel?.kind === 'enchant' && panel.slotId === row.slotId
        const armorCandidate = row.candidates.find((c) => c.id === row.candidateId)

        function patchThisRow(patch: Partial<EquipmentRowState>) {
          updateRow(row.slotId, patch)
        }

        function changeRowTune(val: string) {
          updateRow(row.slotId, { tune: Number(val) as WeaponGrowth })
        }

        function openItemPanel() {
          openSlot('item', row.slotId)
        }

        function openEnchantPanel() {
          openSlot('enchant', row.slotId)
        }

        function renderTuningControl(): React.ReactNode {
          if (row.isWeapon) {
            return <WeaponGrowthInline row={row} onUpdate={patchThisRow} />
          }

          if (armorCandidate && armorCandidate.maxTune > 0) {
            return (
              <div className="[&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:min-w-control-sm [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs">
                <SegmentedChips>
                  <ChipGroup
                    aria-label={`${row.slot} 조율`}
                    items={[...NORMAL_TUNES]}
                    value={String(typeof row.tune === 'number' ? row.tune : 0)}
                    onValueChange={changeRowTune}
                  />
                </SegmentedChips>
              </div>
            )
          }

          return <span className="text-xs text-fg-subtle">—</span>
        }

        const tuningControl = renderTuningControl()

        if (mobile) {
          const tuneStage = numericTuneOf(row)
          const extraGrowth = mobileExtraGrowthLabelOf(row)

          return (
            <div key={row.slotId} className="flex flex-col border-b border-line px-3 py-2">
              <button
                type="button"
                className="focus-ring-inset flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-control border border-transparent px-1 py-1 text-left transition-colors hover:border-line-strong hover:bg-canvas"
                aria-label={`${row.slot} 장비 선택 (${row.kind} +${row.level}, ${mobileGrowthSummaryOf(row)})`}
                onClick={openItemPanel}
              >
                <MobileItemIcon
                  itemId={item.itemId}
                  rarity={item.rarity}
                  kind={row.kind}
                  level={row.level}
                  tuneStage={tuneStage}
                />
                <div className="flex min-w-0 grow flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                    <span>{row.slot}</span>
                    {extraGrowth && <span className="num">{extraGrowth}</span>}
                  </div>
                  <ItemName name={item.itemName} rarity={item.rarity} weight="normal" />
                </div>
              </button>
              {mobileMode === '기본' ? (
                <button
                  type="button"
                  className="focus-ring-inset flex w-full min-w-0 cursor-pointer items-center rounded-control border border-transparent py-1 pr-1 pl-[64px] text-left transition-colors hover:border-line-strong hover:bg-canvas"
                  aria-label={`${row.slot} 마법부여 선택`}
                  onClick={openEnchantPanel}
                >
                  <span className="truncate text-xs text-fg-muted">{enchant.label}</span>
                </button>
              ) : (
                <div className="flex items-center justify-between gap-2 px-1 pt-2">
                  <span className="truncate text-xs text-fg-muted">{enchant.label}</span>
                  {mobileMode === '조율' ? (
                    tuningControl
                  ) : (
                    <ReinforceInline
                      slotLabel={row.slot}
                      kind={row.kind}
                      level={row.level}
                      onChange={patchThisRow}
                    />
                  )}
                </div>
              )}
            </div>
          )
        }

        return (
          <Fragment key={row.slotId}>
            <div className={`${ROW_GRID} hover:bg-inset`}>
              <span className="text-xs text-fg-muted">{row.slot}</span>
              <button
                type="button"
                className={PICK_BTN}
                aria-label={`${row.slot} 장비 선택`}
                aria-expanded={itemOpen}
                onClick={openItemPanel}
              >
                <ItemIcon itemId={item.itemId} rarity={item.rarity} />
                <ItemName name={item.itemName} rarity={item.rarity} weight="normal" />
              </button>
              <ReinforceInline
                slotLabel={row.slot}
                kind={row.kind}
                level={row.level}
                onChange={patchThisRow}
              />
              <div>{tuningControl}</div>
              <button
                type="button"
                className={PICK_BTN}
                aria-label={`${row.slot} 마법부여 선택`}
                aria-expanded={enchantOpen}
                onClick={openEnchantPanel}
              >
                <span className="truncate text-xs text-fg">{enchant.label}</span>
              </button>
            </div>
            {(itemOpen || enchantOpen) && (
              <aside
                aria-label={itemOpen ? `${row.slot} 장비` : `${row.slot} 마법부여`}
                className="border-b border-line bg-inset"
              >
                <div className="section-title justify-between bg-inset">
                  <h3>{itemOpen ? `${row.slot} 장비` : `${row.slot} 마법부여`}</h3>
                  <IconButton
                    aria-label="닫기"
                    size="sm"
                    icon={<CloseIcon />}
                    onClick={closePanel}
                  />
                </div>
                {renderPanelBody(panel)}
              </aside>
            )}
          </Fragment>
        )
      })}

      <div className="grid gap-3 p-3 md:grid-cols-3">
        {draft.extras.map((extra, idx) => {
          function changeExtra(nextName: string | null) {
            if (!nextName) {
              return
            }

            const chosen = extra.choices.find((c) => c.itemName === nextName)
            onEdit({
              ...draft,
              extras: draft.extras.map((e, ei) =>
                ei === idx && chosen
                  ? {
                      ...e,
                      itemId: chosen.itemId,
                      itemName: chosen.itemName,
                      rarity: chosen.rarity
                    }
                  : e
              )
            })
          }

          return (
            <div key={extra.slot} className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-fg-muted">{extra.slot}</span>
              <Select.Root value={extra.itemName} onValueChange={changeExtra}>
                <Select.Trigger aria-label={`${extra.slot} 선택`} size="sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <ItemIcon itemId={extra.itemId} rarity={extra.rarity} size="sm" />
                    <span className="truncate">{extra.itemName}</span>
                  </span>
                </Select.Trigger>
                <Select.Popup>
                  {[extra.itemName, ...extra.choices.map((c) => c.itemName)]
                    .filter((v, i, arr) => arr.indexOf(v) === i)
                    .map((name) => (
                      <Select.Item key={name} value={name}>
                        <Select.ItemText>{name}</Select.ItemText>
                      </Select.Item>
                    ))}
                </Select.Popup>
              </Select.Root>
            </div>
          )
        })}
      </div>

      {mobile && panel && (
        <BottomSheet
          open
          title={panel.kind === 'bulk' ? '일괄 변경' : (activeRow?.slot ?? '')}
          bodyPadding="none"
          onOpenChange={handleSheetOpenChange}
          footer={
            <div className="flex w-full items-center justify-between gap-2">
              <div className="min-w-0 grow">{mobileFooter}</div>
              {undo && (
                <Button size="sm" variant="ghost" onClick={undo}>
                  되돌리기
                </Button>
              )}
            </div>
          }
        >
          {activeRow && (
            <div className="flex justify-center border-b border-line px-4 py-2">
              <SegmentedChips>
                <ChipGroup
                  aria-label="편집 항목"
                  items={[
                    { label: '장비', value: 'item' },
                    { label: '마법부여', value: 'enchant' }
                  ]}
                  value={mobileSheetTab}
                  onValueChange={changeSheetTab}
                />
              </SegmentedChips>
            </div>
          )}
          {renderPanelBody(panel)}
        </BottomSheet>
      )}
    </section>
  )
}
