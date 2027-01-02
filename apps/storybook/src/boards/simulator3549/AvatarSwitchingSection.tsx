import { formatNumber } from '@dfragon/lib/number-format'
import {
  Button,
  CheckIcon,
  ChipGroup,
  CloseIcon,
  NumberField,
  Select,
  StatusChip,
  Tooltip,
  WarningIcon
} from '@dfragon/ui'
import { useId, useState } from 'react'
import { SkillSprite } from '#entities/catalog'
import { ItemIcon, ItemName, rarityTextClasses } from '#entities/character'
import { BUFF_GROUPS, type BuffView, type SwitchingGrade } from '#pages/character'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  type ArtifactColor,
  bestAvatarOf,
  BUFF_PLATINUM_CATALOG,
  type DraftState,
  EMBLEM_CATALOG,
  type EmblemColor,
  EMPTY,
  PLATINUM_CATALOG,
  type SimulatorExample,
  SKILL_ICONS,
  summarizeAvatarEmblems
} from './simulator3549.fixture'

const ARTIFACT_DOT_CLASS: Readonly<Record<ArtifactColor, string>> = {
  RED: 'bg-fg-danger',
  BLUE: 'bg-score-dealer',
  GREEN: 'bg-fg-success'
}

const EMBLEM_COLORS: readonly EmblemColor[] = ['붉은빛', '노란빛', '녹색빛', '푸른빛']

const EMBLEM_DOT_CLASS: Readonly<Record<EmblemColor, string>> = {
  붉은빛: 'bg-fg-danger',
  노란빛: 'bg-fg-warning',
  녹색빛: 'bg-fg-success',
  푸른빛: 'bg-signal'
}

const GRADE_BG: Readonly<Record<SwitchingGrade, string>> = {
  legendary: 'bg-rarity-legendary',
  unique: 'bg-rarity-unique',
  empty: 'bg-control'
}

const GRADE_LABEL: Readonly<Record<SwitchingGrade, string>> = {
  legendary: '레전더리',
  unique: '유니크',
  empty: '미장착'
}

const GRADE_TEXT: Readonly<Record<SwitchingGrade, string>> = {
  legendary: rarityTextClasses.legendary,
  unique: rarityTextClasses.unique,
  empty: 'text-fg-subtle'
}

const TILE_CLASS = {
  ok: 'border-line bg-surface',
  warn: 'border-fg-warning/30 bg-warning-weak',
  danger: 'border-fg-danger/30 bg-danger-weak'
} as const

function shortPlatinum(name: string): string {
  return name.replace('플래티넘 엠블렘', '')
}

function AvatarPanel({
  example,
  draft,
  worn,
  defaultExpanded,
  onEdit
}: {
  example: SimulatorExample
  draft: DraftState
  worn: DraftState
  defaultExpanded: boolean
  onEdit: (next: DraftState) => void
}) {
  const heading = useId()
  const [showSockets, setShowSockets] = useState(defaultExpanded)
  const { role } = example
  const { avatar } = draft
  const summary = summarizeAvatarEmblems(avatar, role)

  function switchPreset(value: string) {
    if (value === 'best') {
      onEdit({ ...draft, avatar: bestAvatarOf(avatar, role) })

      return
    }

    onEdit({ ...draft, avatar: worn.avatar })
  }

  function applyColorBatch(color: EmblemColor, emblemId: string) {
    onEdit({
      ...draft,
      avatar: {
        ...avatar,
        preset: 'worn',
        parts: avatar.parts.map((part) => ({
          ...part,
          sockets: part.sockets.map((socket) =>
            socket.color === color ? { ...socket, emblemId } : socket
          )
        }))
      }
    })
  }

  function updateSingleSocket(slotId: string, socketIndex: number, emblemId: string) {
    onEdit({
      ...draft,
      avatar: {
        ...avatar,
        preset: 'worn',
        parts: avatar.parts.map((part) =>
          part.slotId === slotId
            ? {
                ...part,
                sockets: part.sockets.map((s, idx) =>
                  idx === socketIndex ? { ...s, emblemId } : s
                )
              }
            : part
        )
      }
    })
  }

  function colorValueOf(color: EmblemColor): string {
    const ids = new Set<string>()
    for (const part of avatar.parts) {
      for (const s of part.sockets) {
        if (s.color === color) {
          ids.add(s.emblemId)
        }
      }
    }

    if (ids.size === 1) {
      return [...ids][0]
    }

    return 'mixed'
  }

  function toggleSockets() {
    setShowSockets(!showSockets)
  }

  function changePlatinumTop(next: string | null) {
    if (next) {
      onEdit({ ...draft, avatar: { ...avatar, preset: 'worn', platinumTop: next } })
    }
  }

  function changePlatinumBottom(next: string | null) {
    if (next) {
      onEdit({ ...draft, avatar: { ...avatar, preset: 'worn', platinumBottom: next } })
    }
  }

  function changeBuffPlatinumTop(next: string | null) {
    if (next) {
      onEdit({ ...draft, avatar: { ...avatar, preset: 'worn', buffPlatinumTop: next } })
    }
  }

  function changeBuffPlatinumBottom(next: string | null) {
    if (next) {
      onEdit({ ...draft, avatar: { ...avatar, preset: 'worn', buffPlatinumBottom: next } })
    }
  }

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <div className="section-title justify-between gap-2">
        <h2 id={heading}>아바타, 엠블렘</h2>
        <SegmentedChips>
          <ChipGroup
            aria-label="아바타 프리셋"
            items={[
              { label: '현재 착용', value: 'worn' },
              { label: '종결', value: 'best' }
            ]}
            value={avatar.preset}
            onValueChange={switchPreset}
          />
        </SegmentedChips>
      </div>

      <div className="flex flex-col gap-3 p-4">
        <div className="grid gap-2 rounded-control border border-line bg-inset p-3 text-xs sm:grid-cols-2">
          {summary.map(({ color, items }) => (
            <div key={color} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className={`mt-1 size-2 shrink-0 rounded-badge ${EMBLEM_DOT_CLASS[color]}`}
              />
              <span className="min-w-0 text-fg-muted">
                <strong className="mr-1 font-medium text-fg">{color}</strong>
                {items.map((item, idx) => (
                  <span key={item.label} className={item.empty ? 'text-fg-danger' : undefined}>
                    {idx > 0 ? ', ' : ''}
                    {item.label} ×{item.count}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 [&_.select]:w-full [&_.select]:justify-between">
          <div className="grid gap-2 sm:grid-cols-2">
            {EMBLEM_COLORS.map((color) => {
              const current = colorValueOf(color)
              const options = EMBLEM_CATALOG[role][color]
              const currentLabel =
                current === 'mixed'
                  ? '혼합'
                  : (options.find((o) => o.id === current)?.shortLabel ?? '빈칸')
              function changeColor(next: string | null) {
                if (next) {
                  applyColorBatch(color, next)
                }
              }

              return (
                <div key={color} className="grid grid-cols-[60px_minmax(0,1fr)] items-center gap-2">
                  <span className="flex shrink-0 items-center gap-2 text-xs text-fg-muted">
                    <span
                      aria-hidden="true"
                      className={`size-2 rounded-badge ${EMBLEM_DOT_CLASS[color]}`}
                    />
                    {color}
                  </span>
                  <Select.Root
                    value={current === 'mixed' ? null : current}
                    onValueChange={changeColor}
                  >
                    <Select.Trigger aria-label={`${color} 엠블렘 일괄 선택`} size="xs">
                      <span className="truncate">{currentLabel}</span>
                    </Select.Trigger>
                    <Select.Popup>
                      {options.map((opt) => (
                        <Select.Item key={opt.id} value={opt.id}>
                          <Select.ItemText>{opt.shortLabel}</Select.ItemText>
                        </Select.Item>
                      ))}
                    </Select.Popup>
                  </Select.Root>
                </div>
              )
            })}
          </div>
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" aria-expanded={showSockets} onClick={toggleSockets}>
              {showSockets ? '부위별 접기' : '부위별 소켓'}
            </Button>
          </div>
        </div>

        <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2 [&_.select]:w-full [&_.select]:justify-between">
          <div className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2">
            <span className="shrink-0 text-xs text-fg-muted">상의 플래티넘</span>
            <Select.Root value={avatar.platinumTop} onValueChange={changePlatinumTop}>
              <Select.Trigger aria-label="상의 플래티넘 엠블렘" size="xs">
                <span className="truncate">{shortPlatinum(avatar.platinumTop)}</span>
              </Select.Trigger>
              <Select.Popup>
                {PLATINUM_CATALOG[role].map((name) => (
                  <Select.Item key={name} value={name}>
                    <Select.ItemText>{shortPlatinum(name)}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
          </div>
          <div className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2">
            <span className="shrink-0 text-xs text-fg-muted">하의 플래티넘</span>
            <Select.Root value={avatar.platinumBottom} onValueChange={changePlatinumBottom}>
              <Select.Trigger aria-label="하의 플래티넘 엠블렘" size="xs">
                <span className="truncate">{shortPlatinum(avatar.platinumBottom)}</span>
              </Select.Trigger>
              <Select.Popup>
                {PLATINUM_CATALOG[role].map((name) => (
                  <Select.Item key={name} value={name}>
                    <Select.ItemText>{shortPlatinum(name)}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
          </div>
          <div className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2">
            <span className="shrink-0 text-xs text-fg-muted">버프강화 상의</span>
            <Select.Root value={avatar.buffPlatinumTop} onValueChange={changeBuffPlatinumTop}>
              <Select.Trigger aria-label="버프강화 상의 플래티넘" size="xs">
                <span className="truncate">{shortPlatinum(avatar.buffPlatinumTop)}</span>
              </Select.Trigger>
              <Select.Popup>
                {BUFF_PLATINUM_CATALOG[role].map((name) => (
                  <Select.Item key={name} value={name}>
                    <Select.ItemText>{shortPlatinum(name)}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
          </div>
          <div className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2">
            <span className="shrink-0 text-xs text-fg-muted">버프강화 하의</span>
            <Select.Root value={avatar.buffPlatinumBottom} onValueChange={changeBuffPlatinumBottom}>
              <Select.Trigger aria-label="버프강화 하의 플래티넘" size="xs">
                <span className="truncate">{shortPlatinum(avatar.buffPlatinumBottom)}</span>
              </Select.Trigger>
              <Select.Popup>
                {BUFF_PLATINUM_CATALOG[role].map((name) => (
                  <Select.Item key={name} value={name}>
                    <Select.ItemText>{shortPlatinum(name)}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
          </div>
        </div>

        {showSockets && (
          <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2 [&_.select]:w-full [&_.select]:justify-between">
            {avatar.parts.map((part) => (
              <div
                key={part.slotId}
                className="flex flex-col gap-2 rounded-control border border-line bg-canvas p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-fg">{part.slotName}</strong>
                  <span className="truncate text-2xs text-fg-subtle">{part.optionAbility}</span>
                </div>
                <div className="flex flex-col gap-1">
                  {part.sockets.map((socket, sIdx) => {
                    const opts = EMBLEM_CATALOG[role][socket.color]
                    const label = opts.find((o) => o.id === socket.emblemId)?.shortLabel ?? '빈칸'
                    function changeSocket(next: string | null) {
                      if (next) {
                        updateSingleSocket(part.slotId, sIdx, next)
                      }
                    }

                    return (
                      <div
                        key={sIdx}
                        className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2"
                      >
                        <span className="flex shrink-0 items-center gap-1 text-2xs text-fg-muted">
                          <span
                            aria-hidden="true"
                            className={`size-2 rounded-badge ${EMBLEM_DOT_CLASS[socket.color]}`}
                          />
                          {socket.color} {sIdx + 1}
                        </span>
                        <Select.Root value={socket.emblemId} onValueChange={changeSocket}>
                          <Select.Trigger
                            aria-label={`${part.slotName} ${socket.color} ${sIdx + 1}`}
                            size="xs"
                          >
                            <span className="truncate">{label}</span>
                          </Select.Trigger>
                          <Select.Popup>
                            {opts.map((o) => (
                              <Select.Item key={o.id} value={o.id}>
                                <Select.ItemText>{o.shortLabel}</Select.ItemText>
                              </Select.Item>
                            ))}
                          </Select.Popup>
                        </Select.Root>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

function levelStateOf(gain: number, target: number): 'ok' | 'warn' | 'danger' {
  if (gain >= target) {
    return 'ok'
  }

  if (gain === 0) {
    return 'danger'
  }

  return 'warn'
}

function LevelStateIcon({ state }: { state: 'ok' | 'warn' | 'danger' }) {
  if (state === 'ok') {
    return <CheckIcon className="size-icon-sm text-fg-success" />
  }

  if (state === 'danger') {
    return <CloseIcon className="size-icon-sm text-fg-danger" />
  }

  return <WarningIcon className="size-icon-sm text-fg-warning" />
}

function BuffSwitchingPanel({
  example,
  draft,
  onEdit
}: {
  example: SimulatorExample
  draft: DraftState
  onEdit: (next: DraftState) => void
}) {
  const heading = useId()
  const { buffView, role } = example
  const [selectedSlot, setSelectedSlot] = useState('무기')
  const icon = SKILL_ICONS[buffView.skillName] ?? null

  const switching: NonNullable<BuffView['switching']> | null = buffView.switching
  const counts: Record<SwitchingGrade, number> = { legendary: 0, unique: 0, empty: 0 }
  if (switching) {
    for (const item of switching) {
      counts[item.grade] += 1
    }
  }

  const gainSum = buffView.leveling.reduce((sum, item) => sum + (item.gain ?? 0), 0)
  const targetSum = buffView.leveling.reduce((sum, item) => sum + item.target, 0)
  const maxBuffLevel = role === 'buffer' ? 33 : 20
  const minBuffLevel = 10
  const activeSwitchingSlot =
    switching?.find((item) => item.slot === selectedSlot) ?? switching?.[0]

  function changeUnique(next: number) {
    const clamped = Math.max(0, Math.min(12, next))
    const nextLegendary = Math.min(draft.legendarySwitching, 12 - clamped)
    onEdit({ ...draft, uniqueSwitching: clamped, legendarySwitching: nextLegendary })
  }

  function changeLegendary(next: number) {
    const clamped = Math.max(0, Math.min(12, next))
    const nextUnique = Math.min(draft.uniqueSwitching, 12 - clamped)
    onEdit({ ...draft, legendarySwitching: clamped, uniqueSwitching: nextUnique })
  }

  function changeBuffLevel(buffLevel: number) {
    onEdit({ ...draft, buffLevel })
  }

  function maxBuff() {
    onEdit({ ...draft, buffLevel: maxBuffLevel })
  }

  function maxUnique() {
    changeUnique(12)
  }

  function maxLegendary() {
    changeLegendary(12)
  }

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <div className="section-title justify-between gap-2">
        <h2 id={heading}>버프 강화, 스위칭</h2>
        <div className="flex items-center gap-2 text-xs">
          {icon && <SkillSprite icon={icon} />}
          <span className="font-medium text-fg">{buffView.skillName}</span>
          <span className="num text-fg-muted">Lv. {buffView.level}</span>
        </div>
      </div>

      <div className="flex flex-col gap-4 p-4">
        <Tooltip.Provider>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between text-xs">
              <strong className="text-fg">스킬 레벨</strong>
              <span className="num text-fg-muted">
                <strong className="font-semibold text-signal">+{formatNumber(gainSum)}</strong> / +
                {formatNumber(targetSum)}
              </span>
            </div>
            <div
              className={`grid gap-2 ${
                buffView.leveling.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
              }`}
            >
              {buffView.leveling.map((item) => {
                const gain = item.gain ?? 0
                const state = levelStateOf(gain, item.target)

                return (
                  <Tooltip.Root key={item.slot}>
                    <Tooltip.Trigger
                      render={
                        <button
                          type="button"
                          className={`focus-ring flex cursor-pointer flex-col justify-between gap-1 rounded-control border px-3 py-2 text-left transition-colors hover:border-signal ${TILE_CLASS[state]}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-fg">{item.slot}</span>
                            <LevelStateIcon state={state} />
                          </div>
                          <div className="flex items-baseline gap-1 whitespace-nowrap">
                            <span className="num text-sm font-semibold text-fg">
                              +{formatNumber(gain)}
                            </span>
                            <span className="num text-2xs text-fg-subtle">
                              / +{formatNumber(item.target)}
                            </span>
                          </div>
                          <span className="truncate text-2xs text-fg-muted">{item.itemName}</span>
                        </button>
                      }
                    />
                    <Tooltip.Popup>
                      <div className="flex flex-col gap-1 py-1 text-left">
                        <strong className="text-xs text-fg">{item.itemName}</strong>
                        <span className="text-xs text-fg-muted">{item.detail}</span>
                      </div>
                    </Tooltip.Popup>
                  </Tooltip.Root>
                )
              })}
            </div>
          </div>
        </Tooltip.Provider>

        {switching && (
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <div className="flex items-baseline justify-between text-xs">
              <strong className="text-fg">짙편린</strong>
              <span className="num text-fg-muted">
                {formatNumber(counts.legendary + counts.unique)} / 12
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {BUFF_GROUPS.map((group) => (
                <div key={group.label} className="flex flex-col gap-1">
                  <span className="text-2xs text-fg-subtle">{group.label}</span>
                  <div className="flex gap-1">
                    {group.slots.map(([, slotLabel]) => {
                      const entry = switching.find((s) => s.slot === slotLabel)
                      const grade = entry?.grade ?? 'empty'
                      const selected = selectedSlot === slotLabel
                      function pickSlot() {
                        setSelectedSlot(slotLabel)
                      }

                      return (
                        <button
                          key={slotLabel}
                          type="button"
                          aria-label={`${slotLabel} ${entry?.itemName ?? '미장착'}`}
                          aria-pressed={selected}
                          onClick={pickSlot}
                          className={`h-2 flex-1 cursor-pointer rounded-[2px] transition-opacity ${GRADE_BG[grade]} ${
                            selected ? 'ring-2 ring-signal ring-offset-1' : 'hover:opacity-80'
                          }`}
                        />
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            {activeSwitchingSlot && (
              <div className="flex items-center justify-between gap-2 rounded-control bg-inset px-3 py-2 text-xs">
                <span className="text-fg-subtle">{activeSwitchingSlot.slot}</span>
                <span className={`truncate font-medium ${GRADE_TEXT[activeSwitchingSlot.grade]}`}>
                  {activeSwitchingSlot.itemName}
                </span>
                <span className="shrink-0 text-2xs text-fg-muted">
                  {GRADE_LABEL[activeSwitchingSlot.grade]}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <div className="flex items-center gap-2">
            <span className="me-auto text-xs font-medium text-fg">버프 레벨</span>
            <NumberField
              aria-label="스위칭 레벨"
              min={minBuffLevel}
              max={maxBuffLevel}
              value={draft.buffLevel}
              onValueChange={changeBuffLevel}
            />
            <Button size="sm" disabled={draft.buffLevel === maxBuffLevel} onClick={maxBuff}>
              최대
            </Button>
          </div>

          {role === 'dealer' && (
            <div className="flex flex-col gap-2 rounded-control border border-line bg-inset p-3">
              <div className="flex items-center justify-between text-xs">
                <strong className="text-fg">짙편린</strong>
                <span className="num text-fg-muted">
                  {formatNumber(draft.uniqueSwitching + draft.legendarySwitching)} / 12
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`me-auto text-xs font-medium ${rarityTextClasses.unique}`}>
                  유니크
                </span>
                <NumberField
                  aria-label="유니크 짙편린 부위 수"
                  min={0}
                  max={12}
                  value={draft.uniqueSwitching}
                  onValueChange={changeUnique}
                />
                <Button size="sm" disabled={draft.uniqueSwitching === 12} onClick={maxUnique}>
                  최대
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <div className="me-auto flex items-center gap-2">
                  <span className={`text-xs font-medium ${rarityTextClasses.legendary}`}>
                    레전더리
                  </span>
                  <StatusChip tone="warning">수치 미정</StatusChip>
                </div>
                <NumberField
                  aria-label="레전더리 짙편린 부위 수"
                  min={0}
                  max={12}
                  value={draft.legendarySwitching}
                  onValueChange={changeLegendary}
                />
                <Button size="sm" disabled={draft.legendarySwitching === 12} onClick={maxLegendary}>
                  최대
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function ArtifactPanel({
  draft,
  onEdit
}: {
  draft: DraftState
  onEdit: (next: DraftState) => void
}) {
  const heading = useId()

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <div className="section-title">
        <h2 id={heading}>크리쳐 아티팩트</h2>
      </div>
      <div className="flex flex-col gap-2 p-4 [&_.select]:w-full [&_.select]:justify-between">
        {draft.artifacts.map((artifact) => {
          const chosen = artifact.choices.find((c) => c.id === artifact.candidateId)
          function changeArtifact(nextId: string | null) {
            if (!nextId) {
              return
            }

            onEdit({
              ...draft,
              artifacts: draft.artifacts.map((a) =>
                a.color === artifact.color ? { ...a, candidateId: nextId } : a
              )
            })
          }

          return (
            <div
              key={artifact.color}
              className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-3"
            >
              <span className="flex shrink-0 items-center gap-2 text-xs text-fg-muted">
                <span
                  aria-hidden="true"
                  className={`size-2 rounded-badge ${ARTIFACT_DOT_CLASS[artifact.color]}`}
                />
                {artifact.colorLabel}
              </span>
              <Select.Root value={artifact.candidateId} onValueChange={changeArtifact}>
                <Select.Trigger aria-label={`아티팩트 ${artifact.colorLabel} 선택`} size="sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <ItemIcon
                      itemId={chosen?.itemId ?? null}
                      rarity={chosen?.rarity ?? null}
                      size="sm"
                    />
                    <span className="truncate">
                      <ItemName
                        name={chosen?.itemName ?? EMPTY}
                        rarity={chosen?.rarity ?? null}
                        weight="normal"
                      />
                    </span>
                  </span>
                </Select.Trigger>
                <Select.Popup>
                  {artifact.choices.map((c) => (
                    <Select.Item key={c.id} value={c.id}>
                      <Select.ItemText>
                        <span className="flex items-center gap-2">
                          <ItemName name={c.itemName} rarity={c.rarity} weight="normal" />
                          <span className="text-2xs text-fg-subtle">{c.rarityLabel}</span>
                        </span>
                      </Select.ItemText>
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Root>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function AvatarSwitchingSection({
  example,
  draft,
  worn,
  expandAvatarSockets,
  onEdit
}: {
  example: SimulatorExample
  draft: DraftState
  worn: DraftState
  expandAvatarSockets: boolean
  onEdit: (next: DraftState) => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-(--site-panel-gap)">
      <AvatarPanel
        example={example}
        draft={draft}
        worn={worn}
        defaultExpanded={expandAvatarSockets}
        onEdit={onEdit}
      />
      <BuffSwitchingPanel example={example} draft={draft} onEdit={onEdit} />
      <ArtifactPanel draft={draft} onEdit={onEdit} />
    </div>
  )
}
