import { formatNumber } from '@dfragon/lib/number-format'
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  IconButton,
  Popover,
  Tooltip,
  WarningIcon
} from '@dfragon/ui'
import { useState } from 'react'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import {
  buffSkillIconOf,
  SkillSprite,
  useSkillWindowCatalog,
  type SkillIconImage
} from '#entities/catalog'
import { rarityTextClasses, type CharacterDetailView } from '#entities/character'
import { BUFF_GROUPS, type BuffView, type SwitchingGrade } from './buff-view'

const GRADE_LABEL: Readonly<Record<SwitchingGrade, string>> = {
  legendary: '레전더리',
  unique: '유니크',
  empty: '미장착'
}

const GRADE_TEXT_CLASS: Readonly<Record<SwitchingGrade, string>> = {
  legendary: rarityTextClasses.legendary,
  unique: rarityTextClasses.unique,
  empty: 'text-fg-subtle'
}

type LevelingState = 'ok' | 'warn' | 'danger' | 'unknown'

const LEVELING_GAIN_CLASS: Readonly<Record<LevelingState, string>> = {
  unknown: 'text-fg-subtle',
  ok: 'text-fg',
  warn: 'text-fg-warning',
  danger: 'text-fg-danger'
}

function gainText(gain: number | null): string {
  if (gain === null) {
    return MISSING_VALUE
  }

  return `+${gain}`
}

function levelingStateOf(gain: number | null, target: number): LevelingState {
  if (gain === null) {
    return 'unknown'
  }

  if (gain >= target) {
    return 'ok'
  }

  if (gain === 0) {
    return 'danger'
  }

  return 'warn'
}

function LevelingStateIcon({ state }: { state: LevelingState }): React.JSX.Element | null {
  switch (state) {
    case 'unknown':
      return null
    case 'ok':
      return <CheckIcon className="size-icon-sm text-fg-success" />
    case 'danger':
      return <CloseIcon className="size-icon-sm text-fg-danger" />
    case 'warn':
      return <WarningIcon className="size-icon-sm text-fg-warning" />
  }
}

const GRADE_BG = {
  legendary: 'bg-rarity-legendary',
  unique: 'bg-rarity-unique',
  empty: 'bg-control'
}
const TILE_CLASS = {
  unknown: 'border-line bg-surface',
  ok: 'border-line bg-surface',
  warn: 'bg-warning-weak border-fg-warning/30',
  danger: 'bg-danger-weak border-fg-danger/30'
}

export function BuffStrip({
  view,
  character,
  simulated = false
}: {
  view: BuffView
  character: CharacterDetailView['character']
  simulated?: boolean
}): React.JSX.Element {
  const catalog = useSkillWindowCatalog(character.jobName)
  const icon =
    catalog.status === 'success' && catalog.value !== null
      ? buffSkillIconOf(catalog.value, character, view.skillName)
      : null

  return <BuffButton view={view} icon={icon} simulated={simulated} />
}

export function BuffButton({
  view,
  icon,
  simulated = false,
  defaultOpen = false
}: {
  view: BuffView
  icon: SkillIconImage | null
  simulated?: boolean
  defaultOpen?: boolean
}): React.JSX.Element {
  const { switching, level, maxLevel, skillName, leveling } = view
  const counts: Record<SwitchingGrade, number> = { legendary: 0, unique: 0, empty: 0 }

  if (switching !== null) {
    for (const item of switching) {
      counts[item.grade] += 1
    }
  }

  const mainGrades = (['legendary', 'unique'] as const).filter((grade) => counts[grade] > 0)
  const sprite =
    icon !== null ? (
      <SkillSprite icon={icon} />
    ) : (
      <span className="size-game-icon rounded-icon bg-control" aria-hidden="true" />
    )
  const levels = (
    <span className="num whitespace-nowrap font-semibold text-fg">
      {level}
      <span className="font-normal text-fg-subtle"> / {maxLevel}</span>
    </span>
  )
  const grades = mainGrades.map((grade) => `${GRADE_LABEL[grade]} ${counts[grade]}`).join(', ')

  return (
    <Popover.Root defaultOpen={defaultOpen}>
      <Popover.Trigger
        aria-label={
          simulated ? `버프 강화 ${skillName} Lv. ${level}` : `${skillName} ${level} / ${maxLevel}`
        }
        aria-description={grades || undefined}
        className="group focus-ring col-span-full inline-flex flex-nowrap items-center gap-2 whitespace-nowrap rounded-badge border border-line bg-surface px-2 py-1 text-sm text-fg cursor-pointer hover:bg-control hover:border-line-strong data-[popup-open]:bg-inset data-[popup-open]:border-signal"
      >
        {sprite}
        {levels}
        {switching !== null && mainGrades.length > 0 ? (
          <>
            <span aria-hidden="true" className="w-px h-3 shrink-0 bg-line-strong" />
            <span className="inline-flex items-center gap-2 text-xs">
              {mainGrades.map((grade) => (
                <span
                  key={grade}
                  aria-label={`${GRADE_LABEL[grade]} ${counts[grade]}`}
                  className="inline-flex items-center gap-1"
                >
                  <span className={`h-[7px] w-[10px] shrink-0 rounded-[2px] ${GRADE_BG[grade]}`} />
                  <span className="num font-semibold text-fg">{counts[grade]}</span>
                </span>
              ))}
            </span>
          </>
        ) : null}

        <ChevronDownIcon
          aria-hidden="true"
          className="size-icon-sm text-fg-subtle transition-transform group-data-[popup-open]:rotate-180"
        />
      </Popover.Trigger>
      <Popover.Popup
        sideOffset={9}
        render={
          <div className="relative w-[min(520px,var(--available-width),calc(100vw-24px))] rounded-control before:absolute before:left-[36px] before:size-[10px] before:rotate-45 before:border-line-strong before:bg-canvas data-[side=bottom]:before:-top-[6px] data-[side=bottom]:before:border-t data-[side=bottom]:before:border-l data-[side=top]:before:-bottom-[6px] data-[side=top]:before:border-r data-[side=top]:before:border-b" />
        }
      >
        <div className="flex max-h-[calc(var(--available-height)-16px)] flex-col gap-4 overflow-y-auto px-4 pb-4 max-[480px]:px-3 max-[480px]:pb-3">
          <div className="flex min-h-[44px] items-center justify-between gap-2 border-b border-line">
            <div className="flex min-w-0 items-center gap-2 text-xs">
              {sprite}
              <Popover.Title>{skillName}</Popover.Title>
              {levels}
            </div>
            <Popover.Close
              render={
                <IconButton
                  aria-label="닫기"
                  size="sm"
                  icon={<CloseIcon className="size-icon-sm" />}
                />
              }
            />
          </div>
          {switching !== null && <SwitchingBars switching={switching} counts={counts} />}
          <BuffSkillLevels leveling={leveling} bordered={switching !== null} />
        </div>
      </Popover.Popup>
    </Popover.Root>
  )
}

export function BuffSkillLevels({
  leveling,
  bordered = false,
  inline = false
}: {
  leveling: BuffView['leveling']
  bordered?: boolean
  inline?: boolean
}): React.JSX.Element {
  const gainSum = leveling.reduce<number | null>((sum, item) => {
    if (sum === null || item.gain === null) {
      return null
    }

    return sum + item.gain
  }, 0)
  const targetSum = leveling.reduce((sum, item) => sum + item.target, 0)
  const hasThreeLevelingSlots = leveling.length === 3

  const dealerTiles = inline ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-4'
  const tiles = hasThreeLevelingSlots ? 'grid-cols-3' : dealerTiles

  return (
    <Tooltip.Provider>
      <section
        aria-label="스킬 레벨"
        className={`flex flex-col gap-2 ${bordered ? 'border-t border-line pt-3' : ''}`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-fg">스킬 레벨</span>
          <span className="num text-xs text-fg-muted">
            <strong className="font-semibold text-signal">{gainText(gainSum)}</strong> / +
            {formatNumber(targetSum)}
          </span>
        </div>

        <div className={`grid gap-2 ${inline ? '' : 'max-sm:grid-cols-2'} ${tiles}`}>
          {leveling.map((item) => {
            const state = levelingStateOf(item.gain, item.target)
            const gainColor = LEVELING_GAIN_CLASS[state]
            const spanClass =
              !inline && hasThreeLevelingSlots && item.slot === '칭호' ? 'max-sm:col-span-full' : ''

            return (
              <Tooltip.Root key={item.slot}>
                <Tooltip.Trigger
                  render={
                    <button
                      type="button"
                      className={`focus-ring flex flex-col justify-between gap-1 rounded-control border px-3 py-2 text-left cursor-pointer transition-colors hover:border-signal ${TILE_CLASS[state]} ${spanClass}`}
                      data-state={state}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-fg">{item.slot}</span>
                        <LevelingStateIcon state={state} />
                      </div>
                      <div className="flex items-baseline gap-1 whitespace-nowrap">
                        <span
                          className={`num ${inline ? 'text-sm' : 'text-base'} font-semibold ${gainColor}`}
                        >
                          {gainText(item.gain)}
                        </span>
                        <span className="num text-2xs text-fg-subtle">
                          / +{formatNumber(item.target)}
                        </span>
                      </div>
                      {inline && (
                        <span className="truncate text-2xs text-fg-muted">{item.itemName}</span>
                      )}
                    </button>
                  }
                />
                <Tooltip.Popup>
                  <div className="flex flex-col gap-1 py-1 text-left whitespace-normal">
                    <div className="flex items-baseline justify-between gap-3">
                      <span
                        className={`font-semibold ${
                          item.gain === 0 ? 'text-fg-subtle' : 'text-fg'
                        }`}
                      >
                        {item.itemName}
                      </span>
                      <span className="text-2xs text-fg-muted">{item.slot}</span>
                    </div>
                    <span className="text-xs text-fg-muted">{item.detail}</span>
                  </div>
                </Tooltip.Popup>
              </Tooltip.Root>
            )
          })}
        </div>
      </section>
    </Tooltip.Provider>
  )
}

export function SwitchingBars({
  switching,
  counts,
  inline = false
}: {
  inline?: boolean
  switching: NonNullable<BuffView['switching']>
  counts: Record<SwitchingGrade, number>
}): React.JSX.Element {
  const [selectedSlot, setSelectedSlot] = useState('무기')
  const filledCount = counts.legendary + counts.unique
  const visibleGrades = (['legendary', 'unique', 'empty'] as const).filter(
    (grade) => counts[grade] > 0
  )

  const activeItem = switching.find((item) => item.slot === selectedSlot) ?? switching[0]

  function handleSlotSelect(event: React.SyntheticEvent<HTMLButtonElement>): void {
    setSelectedSlot(event.currentTarget.value)
  }

  return (
    <section aria-label="짙편린" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-fg">짙편린</span>
        <span className="num text-xs text-fg-muted">
          <strong className="font-semibold text-signal">{formatNumber(filledCount)}</strong> /
          12부위
        </span>
      </div>

      <div
        className={
          inline
            ? 'grid grid-cols-2 gap-2 sm:grid-cols-4'
            : 'grid w-full grid-cols-[1fr_5fr_3fr_3fr] gap-2'
        }
      >
        {BUFF_GROUPS.map((group) => {
          const groupItems = switching.filter((item) =>
            group.slots.some(([, slot]) => slot === item.slot)
          )

          return (
            <div
              key={group.label}
              className={`flex min-w-0 gap-1 ${inline ? 'flex-col-reverse' : 'flex-col'}`}
            >
              <div className="grid grid-flow-col auto-cols-fr gap-1">
                {groupItems.map((item) => (
                  <button
                    key={item.slot}
                    type="button"
                    aria-label={`${item.slot} ${GRADE_LABEL[item.grade]}`}
                    className={`focus-ring relative h-[7px] cursor-pointer rounded-[2px] before:absolute before:-inset-y-2 before:inset-x-0 transition-transform data-[selected=true]:scale-y-[1.4] hover:scale-y-[1.4] ${GRADE_BG[item.grade]}`}
                    value={item.slot}
                    data-grade={item.grade}
                    data-selected={item === activeItem}
                    onMouseEnter={handleSlotSelect}
                    onFocus={handleSlotSelect}
                    onClick={handleSlotSelect}
                  />
                ))}
              </div>
              <span className="whitespace-nowrap text-2xs text-fg-subtle">{group.label}</span>
            </div>
          )
        })}
      </div>

      {!inline && (
        <div className="flex flex-wrap items-center gap-3">
          {visibleGrades.map((grade) => (
            <span key={grade} className="inline-flex items-center gap-1 text-xs">
              <span className={`h-[7px] w-[10px] shrink-0 rounded-[2px] ${GRADE_BG[grade]}`} />
              <span
                className={`${GRADE_TEXT_CLASS[grade]} ${
                  grade === 'empty' ? 'font-normal' : 'font-semibold'
                }`}
              >
                {GRADE_LABEL[grade]}
              </span>
              <span
                className={`num font-semibold ${grade === 'empty' ? 'text-fg-subtle' : 'text-fg'}`}
              >
                {formatNumber(counts[grade])}
              </span>
            </span>
          ))}
        </div>
      )}

      {activeItem !== undefined ? (
        <div className="flex items-baseline justify-between gap-2 rounded-badge border border-line bg-surface px-3 py-2 text-xs">
          <span className={`min-w-0 truncate font-semibold ${GRADE_TEXT_CLASS[activeItem.grade]}`}>
            {activeItem.itemName}
          </span>
          <span className="shrink-0 text-2xs text-fg-subtle">
            {activeItem.slot}, {GRADE_LABEL[activeItem.grade]}
          </span>
        </div>
      ) : null}
    </section>
  )
}
