import { artifactDisplayName } from '#shared/lib/artifact-name'
import { AVATAR_SLOT_LABELS } from '@dfragon/lib/avatar-look'
import {
  AVATAR_EMBLEM_COLORS,
  AVATAR_PRESET_PARTS,
  type AvatarEmblemColor
} from '@dfragon/lib/avatar-presets'
import { formatNumber } from '@dfragon/lib/number-format'
import {
  ARTIFACT_SLOT_COLORS,
  type ArtifactSlotColor,
  PLATINUM_AVATAR_SLOTS
} from '@dfragon/lib/simulator-catalog'
import { Button, ChipGroup, Select } from '@dfragon/ui'
import { type ReactNode, useId, useState } from 'react'
import {
  type CharacterDetailView,
  ItemIcon,
  ItemName,
  itemRarityOfGrade
} from '#entities/character'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { BEST_AVATAR_PRESET } from '#pages/character-simulator/model/simulator-avatar'
import {
  type CatalogChoice,
  findCatalogOption,
  type SimulatorCatalogView
} from '#pages/character-simulator/model/simulator-catalog'
import type {
  EnchantChoicesStatus,
  SimulatorChanges
} from '#pages/character-simulator/model/simulator-draft'
import type { SimulatorHistoryAction } from '#pages/character-simulator/model/simulator-history'

const EMBLEM_TONES: Record<AvatarEmblemColor, string> = {
  붉은빛: 'bg-fg-danger',
  노란빛: 'bg-fg-warning',
  녹색빛: 'bg-fg-success',
  푸른빛: 'bg-signal',
  다색: 'bg-fg-muted'
}
const ARTIFACT_SLOTS: Record<ArtifactSlotColor, { label: string; tone: string }> = {
  RED: { label: '레드', tone: 'bg-fg-danger' },
  BLUE: { label: '블루', tone: 'bg-score-dealer' },
  GREEN: { label: '그린', tone: 'bg-fg-success' }
}
const AVATAR_PRESETS = [
  { label: '현재 착용', value: 'worn' },
  { label: '종결', value: BEST_AVATAR_PRESET }
]

const WORN = 'equipped:'
const EMPTY = 'empty:'
const OPTION_PREFIX = 'option:'

type ChoiceId = string | null | undefined
type Socket = SimulatorCatalogView['sockets'][number]
type EditorProps = {
  detail: CharacterDetailView
  catalog: SimulatorCatalogView | undefined
  catalogStatus: EnchantChoicesStatus
  changes: SimulatorChanges
  edit: (action: SimulatorHistoryAction) => void
}

function effectiveChoice(choice: CatalogChoice, value: ChoiceId): ChoiceId {
  if (value === null) {
    return null
  }

  if (value !== undefined) {
    return findCatalogOption(choice, value)?.id
  }

  return choice.options.find(({ itemId }) => itemId !== null && itemId === choice.wornItemId)?.id
}

function choiceName(choice: CatalogChoice, value: ChoiceId, emptyLabel: string): string {
  const option = findCatalogOption(choice, value)

  if (option?.itemName) {
    return option.itemName
  }

  if (option) {
    return option.itemRarity
  }

  if (value !== null && choice.wornItemName !== null) {
    return choice.wornItemName
  }

  return emptyLabel
}

function shortEmblemName(name: string) {
  const option = name.split('엠블렘[')[1]

  if (option?.endsWith(']')) {
    return option.slice(0, -1)
  }

  return name
}

function CatalogSelect({
  label,
  choice: loaded,
  value,
  onChange,
  mixed = false,
  artifact = false,
  equipped
}: {
  label: string
  choice: CatalogChoice | undefined
  value: ChoiceId
  onChange: (value: ChoiceId) => void
  mixed?: boolean
  artifact?: boolean
  equipped?:
    | { itemId: string | null; itemName: string | null; itemRarity: string | null }
    | undefined
}) {
  const choice = loaded ?? {
    wornItemId: equipped?.itemId ?? null,
    wornItemName: artifact
      ? artifactDisplayName(equipped?.itemName ?? null)
      : (equipped?.itemName ?? null),
    options: []
  }
  const equippedRarity = equipped?.itemId === choice.wornItemId ? equipped?.itemRarity : null
  const selected = loaded && effectiveChoice(loaded, value)
  const emptyLabel = artifact ? '미착용' : '빈칸'
  const active = findCatalogOption(choice, selected)
  const shown = mixed ? '혼합' : choiceName(choice, selected, emptyLabel)
  const hasWorn = choice.wornItemId !== null || choice.wornItemName !== null
  const showWorn = hasWorn && !choice.wornHidden && effectiveChoice(choice, undefined) === undefined
  let selectedValue: string | null = null
  if (!mixed) {
    if (active) {
      selectedValue = OPTION_PREFIX + active.id
    } else if (selected === null || !hasWorn) {
      selectedValue = EMPTY
    } else if (showWorn) {
      selectedValue = WORN
    }
  }
  const wornIcon = active ? active.itemId : choice.wornItemId
  const wornRarity = selected === undefined ? equippedRarity : null
  const rarity = itemRarityOfGrade(active?.itemRarity ?? wornRarity ?? null)
  const options = choice.options.map((option) => ({
    id: OPTION_PREFIX + option.id,
    name: option.itemName ?? option.itemRarity,
    itemId: option.itemId,
    grade: artifact ? option.itemRarity : null,
    pending: option.status === 'pending'
  }))
  if (showWorn) {
    options.unshift({
      id: WORN,
      name: choice.wornItemName ?? '현재 착용',
      itemId: choice.wornItemId,
      grade: artifact ? (equippedRarity ?? null) : null,
      pending: false
    })
  }
  options.unshift({ id: EMPTY, name: emptyLabel, itemId: null, grade: null, pending: false })

  function choose(next: string | null) {
    if (next === WORN) {
      onChange(undefined)
    } else if (next === EMPTY) {
      onChange(null)
    } else if (next !== null) {
      onChange(next.slice(OPTION_PREFIX.length))
    }
  }

  return (
    <Select.Root
      value={selectedValue}
      onValueChange={choose}
      disabled={!loaded || (!mixed && !active && !hasWorn && !choice.options.length)}
    >
      <Select.Trigger aria-label={label} size={artifact ? 'sm' : 'xs'}>
        <span className="flex min-w-0 items-center gap-2">
          {artifact && (
            <ItemIcon size="sm" itemId={selected !== null ? wornIcon : null} rarity={rarity} />
          )}
          <span className="truncate">
            {artifact || equipped ? (
              <ItemName
                name={artifact ? shown : shortEmblemName(shown)}
                rarity={rarity}
                weight="normal"
              />
            ) : (
              shortEmblemName(shown)
            )}
          </span>
        </span>
      </Select.Trigger>
      <Select.Popup>
        {options.map(({ id, name, itemId, grade, pending }) => {
          const optionRarity = itemRarityOfGrade(grade)
          const status = pending ? ', 수치 미정' : ''
          const accessibleName = grade ? `${name}, ${grade}${status}` : undefined

          return (
            <Select.Item key={id} value={id} aria-label={accessibleName}>
              {artifact && <ItemIcon size="sm" itemId={itemId} rarity={optionRarity} />}
              <Select.ItemText>
                {grade ? <ItemName name={name} rarity={optionRarity} weight="normal" /> : name}
                {pending ? ' (수치 미정)' : ''}
              </Select.ItemText>
            </Select.Item>
          )
        })}
      </Select.Popup>
    </Select.Root>
  )
}

function ColorLabel({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <span className="flex shrink-0 items-center gap-2 text-xs text-fg-muted">
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-badge ${tone}`} />
      {children}
    </span>
  )
}

function CatalogStatus({ status }: { status: EnchantChoicesStatus }) {
  if (status === 'success') {
    return null
  }

  return (
    <span role="status" className="text-xs font-normal text-fg-muted">
      {status === 'loading' ? '목록 불러오는 중' : '목록 조회 실패'}
    </span>
  )
}

function equippedPlatinum(avatar: CharacterDetailView['avatar'] | undefined, slotId: string) {
  return avatar
    ?.find((part) => part.slotId === slotId)
    ?.emblems.find((emblem) => emblem.slotColor === '플래티넘')
}

export function AvatarEmblemEditor({
  detail,
  catalog,
  catalogStatus,
  changes,
  edit,
  presetAvailable
}: EditorProps & { presetAvailable: boolean }) {
  const heading = useId()
  const [expanded, setExpanded] = useState(false)
  const sockets = catalog?.sockets ?? []
  const colored = sockets.filter(({ color }) => color !== '플래티넘')
  const bySlot = Map.groupBy(colored, ({ slotId }) => slotId)
  const order = [...AVATAR_PRESET_PARTS, 'SKIN', 'AURORA'] as const
  const parts = order.flatMap((slotId) => {
    const entries = bySlot.get(slotId)

    if (!entries) {
      return []
    }

    return [{ slotId, entries }]
  })
  const groups = AVATAR_EMBLEM_COLORS.flatMap((color) => {
    const entries = colored.filter((socket) => socket.color === color)

    if (entries.length === 0) {
      return []
    }

    return [{ color, entries }]
  })

  function socketValue({ slotId, slotNo }: Socket) {
    return changes.avatarEmblems?.find(
      (change) => change.slotId === slotId && change.slotNo === slotNo
    )?.optionId
  }
  function changeSocket(socket: Socket, optionId: ChoiceId) {
    if (catalog) {
      edit({
        type: 'avatarEmblem',
        catalog,
        slotId: socket.slotId,
        slotNo: socket.slotNo,
        optionId
      })
    }
  }
  const toggleSockets = () => setExpanded(!expanded)

  function choosePreset(value: string) {
    edit({
      type: 'avatarPreset',
      preset: value === 'worn' ? null : BEST_AVATAR_PRESET,
      resetEmblems: true
    })
  }

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <div className="section-title justify-between gap-2">
        <h2 id={heading}>아바타, 엠블렘</h2>
        {presetAvailable && (
          <SegmentedChips>
            <ChipGroup
              aria-label="아바타 프리셋"
              items={AVATAR_PRESETS}
              value={
                changes.avatarEmblems?.length || Object.keys(changes.buffPlatinum ?? {}).length
                  ? 'custom'
                  : (changes.avatarPreset ?? 'worn')
              }
              onValueChange={choosePreset}
            />
          </SegmentedChips>
        )}
      </div>
      <div className="flex flex-col gap-3 p-4 [&_.select]:w-full [&_.select]:justify-between">
        <CatalogStatus status={catalogStatus} />
        {groups.length > 0 && (
          <div className="grid gap-2 rounded-control border border-line bg-surface p-3 text-xs sm:grid-cols-2">
            {groups.map(({ color, entries }) => {
              const grouped = Map.groupBy(entries, (socket) =>
                choiceName(socket, effectiveChoice(socket, socketValue(socket)), '빈칸')
              )

              return (
                <div key={color} className="flex items-start gap-2">
                  <ColorLabel tone={EMBLEM_TONES[color]}>{color}</ColorLabel>
                  <span className="min-w-0 text-fg-muted">
                    {[...grouped]
                      .map(
                        ([name, group]) => `${shortEmblemName(name)} ×${formatNumber(group.length)}`
                      )
                      .join(', ')}
                  </span>
                </div>
              )
            })}
          </div>
        )}
        {groups.length > 0 && catalog && (
          <div className="grid gap-2 sm:grid-cols-2">
            {groups.map(({ color, entries }) => {
              const first = entries[0]!
              const value = effectiveChoice(first, socketValue(first))
              const name = choiceName(first, value, '빈칸')
              const mixed = entries.some(
                (socket) =>
                  choiceName(socket, effectiveChoice(socket, socketValue(socket)), '빈칸') !== name
              )
              const choice = {
                ...first,
                options: [
                  ...new Map(
                    entries.flatMap(({ options }) =>
                      options.map((option) => [option.id, option] as const)
                    )
                  ).values()
                ]
              }
              const choose = (optionId: ChoiceId) =>
                edit({ type: 'emblemColor', catalog, color, optionId })

              return (
                <div key={color} className="grid grid-cols-[60px_minmax(0,1fr)] items-center gap-2">
                  <ColorLabel tone={EMBLEM_TONES[color]}>{color}</ColorLabel>
                  <CatalogSelect
                    label={`${color} 엠블렘 일괄 선택`}
                    choice={choice}
                    value={value}
                    mixed={mixed}
                    onChange={choose}
                  />
                </div>
              )
            })}
          </div>
        )}
        {parts.length > 0 && (
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={toggleSockets}>
              {expanded ? '부위별 접기' : '부위별 소켓'}
            </Button>
          </div>
        )}
        <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
          {PLATINUM_AVATAR_SLOTS.map((slotId) => {
            const socket = sockets.find(
              (entry) => entry.slotId === slotId && entry.color === '플래티넘'
            )
            const label = `${AVATAR_SLOT_LABELS[slotId]} 플래티넘`
            const choose = (optionId: ChoiceId) => {
              if (socket) {
                changeSocket(socket, optionId)
              }
            }

            return (
              <div key={slotId} className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2">
                <span className="text-xs text-fg-muted">{label}</span>
                <CatalogSelect
                  label={`${label} 엠블렘`}
                  choice={socket}
                  equipped={equippedPlatinum(detail.avatar, slotId)}
                  value={socket && socketValue(socket)}
                  onChange={choose}
                />
              </div>
            )
          })}
          {PLATINUM_AVATAR_SLOTS.map((slotId) => {
            const label = `버프강화 ${AVATAR_SLOT_LABELS[slotId]}`
            const choose = (optionId: ChoiceId) => {
              if (catalog) {
                edit({ type: 'buffPlatinum', catalog, slotId, optionId })
              }
            }

            return (
              <div key={slotId} className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2">
                <span className="text-xs text-fg-muted">{label}</span>
                <CatalogSelect
                  label={`${label} 플래티넘`}
                  choice={catalog?.buffPlatinum[slotId]}
                  equipped={equippedPlatinum(detail.buff.avatar?.avatar, slotId)}
                  value={changes.buffPlatinum?.[slotId]}
                  onChange={choose}
                />
              </div>
            )
          })}
        </div>
        {expanded && parts.length > 0 && (
          <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
            {parts.map(({ slotId, entries }) => {
              const title = AVATAR_SLOT_LABELS[slotId]
              const ability = detail.avatar.find((part) => part.slotId === slotId)?.optionAbility

              return (
                <div
                  key={slotId}
                  className="flex min-w-0 flex-col gap-2 rounded-control border border-line bg-canvas p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong>{title}</strong>
                    {ability && <span className="truncate text-2xs text-fg-muted">{ability}</span>}
                  </div>
                  {entries.map((socket, index) => {
                    const label = `${socket.color} ${formatNumber(index + 1)}`
                    const choose = (optionId: ChoiceId) => changeSocket(socket, optionId)

                    return (
                      <div
                        key={socket.slotNo}
                        className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2"
                      >
                        <span className="flex shrink-0 items-center gap-1 text-2xs text-fg-muted">
                          {socket.color !== '플래티넘' && (
                            <span
                              aria-hidden="true"
                              className={`size-2 rounded-badge ${EMBLEM_TONES[socket.color]}`}
                            />
                          )}
                          {label}
                        </span>
                        <CatalogSelect
                          label={`${title} ${label}`}
                          choice={socket}
                          value={socketValue(socket)}
                          onChange={choose}
                        />
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

export function ArtifactEditor({ detail, catalog, catalogStatus, changes, edit }: EditorProps) {
  const heading = useId()

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <div className="section-title">
        <h2 id={heading}>크리쳐 아티팩트</h2>
      </div>
      <div className="grid gap-2 p-4 [&_.select]:w-full [&_.select]:justify-between">
        <CatalogStatus status={catalogStatus} />
        {ARTIFACT_SLOT_COLORS.map((color) => {
          const { label, tone } = ARTIFACT_SLOTS[color]
          const equipped = detail.creature?.artifact.find(({ slotColor }) => slotColor === color)
          const choose = (optionId: ChoiceId) => {
            if (catalog) {
              edit({ type: 'artifact', catalog, color, optionId })
            }
          }

          return (
            <div key={color} className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-3">
              <ColorLabel tone={tone}>{label}</ColorLabel>
              <CatalogSelect
                label={`아티팩트 ${label} 선택`}
                choice={catalog?.artifacts[color]}
                value={changes.artifacts?.[color]}
                onChange={choose}
                artifact
                equipped={equipped}
              />
            </div>
          )
        })}
      </div>
    </section>
  )
}
