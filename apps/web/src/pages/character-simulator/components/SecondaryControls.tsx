import { type BuffSwitching, selectableBuffLevels } from '@dfragon/lib/buff-switching'
import { oathUpgradeSteps } from '@dfragon/lib/equipment-variants'
import { formatNumber } from '@dfragon/lib/number-format'
import { ArrowRightIcon, Button, ChipGroup, NumberField, StatusChip } from '@dfragon/ui'
import { type ReactNode, useId } from 'react'
import { buffSkillIconOf, SkillSprite, useSkillWindowCatalog } from '#entities/catalog'
import { type CharacterDetailView, rarityTextClasses } from '#entities/character'
import { BuffSkillLevels, buffViewOf, SwitchingBars } from '#widgets/character-page-header'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  avatarPresetNameOf,
  BEST_AVATAR_PRESET
} from '#pages/character-simulator/model/simulator-avatar'
import type { SimulatorChanges } from '#pages/character-simulator/model/simulator-draft'
import {
  type SimulatorOathUpgrade,
  upgradeOf
} from '#pages/character-simulator/model/simulator-oath-upgrade'
import {
  buffLevelOf,
  SWITCHING_EQUIPMENT_COPY,
  switchingEquipmentOf
} from '#pages/character-simulator/model/simulator-switching'
import {
  platinumLevelText,
  type SimulatorPlatinum
} from '#pages/character-simulator/model/simulator-platinum'
import { PlatinumLevelSelect } from './PlatinumLevelSelect'
import { TextControl } from './SlotControls'
import type { SlotEditorActions } from './SlotEditor'

type Props = {
  upgrade: SimulatorOathUpgrade | null
  upgradeOptionsShown: boolean
  weaponAvatar: SimulatorPlatinum | null
  avatarPresetAvailable: boolean
  switching: BuffSwitching | null
  changes: SimulatorChanges
  actions: SlotEditorActions
}

const AVATARS = [
  { label: avatarPresetNameOf(null), value: 'worn' },
  { label: avatarPresetNameOf(BEST_AVATAR_PRESET), value: BEST_AVATAR_PRESET }
]

export function UpgradeTrack({
  upgrade,
  upgradeOptionsShown,
  changes,
  actions,
  inOath = false
}: Pick<Props, 'upgrade' | 'upgradeOptionsShown' | 'changes' | 'actions'> & { inOath?: boolean }) {
  const heading = useId()
  const selections = upgrade ? upgradeOf(upgrade, changes.oath.upgrade) : []
  const current = selections.length
  const steps = upgrade?.steps ?? oathUpgradeSteps()
  const groups = [
    { name: inOath ? '1~4단계' : '최종 데미지', steps: steps.slice(0, 4) },
    { name: inOath ? '5~9단계' : '이동 속도', steps: steps.slice(4) }
  ]

  return (
    <section
      className={inOath ? 'flex min-w-0 flex-col gap-3 border-t border-line p-4' : 'site-panel'}
      aria-labelledby={heading}
    >
      <div
        className={
          inOath ? 'flex items-center justify-between text-xs' : 'section-title justify-between'
        }
      >
        {inOath ? (
          <h3 id={heading}>{upgrade?.title ?? '묵언의 진의'}</h3>
        ) : (
          <h2 id={heading}>{upgrade?.title ?? '묵언의 진의'}</h2>
        )}
        <span className="num text-fg-muted">
          {formatNumber(current)} / {formatNumber(steps.length)}
        </span>
      </div>
      <div
        className={
          inOath ? 'grid grid-cols-[4fr_5fr] gap-3 text-xs' : 'grid grid-cols-[4fr_5fr] gap-4 p-4'
        }
      >
        {groups.map((group) => (
          <div key={group.name} role="group" aria-label={group.name} className="flex gap-1">
            {group.steps.map(({ step }) => {
              function select() {
                if (upgrade) {
                  const boundary = step < current ? step + 1 : step
                  actions.onOathUpgradeUnlockChange(upgrade, boundary, step > current)
                }
              }

              return (
                <button
                  key={step}
                  type="button"
                  aria-label={`진의 ${formatNumber(step)}단계`}
                  aria-pressed={step <= current}
                  disabled={!upgrade}
                  className="num focus-ring-inset min-h-control-sm flex-1 cursor-pointer rounded-control border border-line-strong bg-canvas text-fg-muted enabled:hover:border-signal aria-pressed:border-signal aria-pressed:bg-signal aria-pressed:text-on-signal aria-pressed:hover:bg-signal-hover disabled:cursor-default disabled:border-line disabled:bg-inset disabled:text-fg-subtle"
                  onClick={select}
                >
                  {formatNumber(step)}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      {upgradeOptionsShown && upgrade && current > 0 && (
        <div className={inOath ? 'grid gap-2 border-t border-line pt-3' : 'grid gap-2 px-4 pb-4'}>
          {upgrade.steps.map(({ step, name, options }) => {
            const selection = selections[step - 1]
            if (!selection || !options.length) {
              return null
            }
            const changeOption = (option: string) =>
              actions.onOathUpgradeOptionChange(upgrade, step, option)

            if (inOath) {
              return (
                <div key={step} className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-3">
                  <span className="num text-xs text-fg-muted">{formatNumber(step)}단계</span>
                  <div className="min-w-0 [&_.chip-segmented]:flex [&_.chip-segmented]:w-full [&_.chip-group]:w-full [&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:min-w-0 [&_.chip]:flex-1 [&_.chip]:justify-center [&_.chip]:px-1 [&_.chip]:text-xs">
                    <SegmentedChips>
                      <ChipGroup
                        aria-label={`진의 ${formatNumber(step)}단계 선택`}
                        items={options.map(({ id, name }) => ({ value: id, label: name }))}
                        value={selection.option}
                        onValueChange={changeOption}
                      />
                    </SegmentedChips>
                  </div>
                </div>
              )
            }

            return (
              <div key={step} className="flex items-center justify-between gap-2">
                {name}
                <TextControl
                  label={`${name} 선택지`}
                  value={selection.option}
                  options={options}
                  onChange={changeOption}
                />
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function SwitchingField({
  label,
  name,
  min,
  max,
  value,
  paired = false,
  onChange
}: {
  label: ReactNode
  name: string
  min: number
  max: number
  value: number
  paired?: boolean
  onChange: (value: number) => void
}) {
  const maximize = () => onChange(max)

  return (
    <div
      className={
        paired
          ? 'flex min-w-0 flex-col gap-2 max-[375px]:flex-row max-[375px]:items-center max-[375px]:justify-between'
          : 'flex items-center justify-between gap-2'
      }
    >
      <div className={paired ? 'flex min-h-control-xs items-center text-xs' : 'text-xs'}>
        {label}
      </div>
      <div
        className={paired ? 'flex items-center gap-1 min-[390px]:gap-2' : 'flex items-center gap-2'}
      >
        <NumberField aria-label={name} min={min} max={max} value={value} onValueChange={onChange} />
        <Button size="sm" aria-label={`${name} 최대`} disabled={value === max} onClick={maximize}>
          최대
        </Button>
      </div>
    </div>
  )
}

export function Switching({
  detail,
  switching,
  changes,
  actions
}: Pick<Props, 'changes' | 'actions'> & {
  switching: BuffSwitching
  detail?: CharacterDetailView
}) {
  const heading = useId()
  const { equipment } = switching
  const levels = selectableBuffLevels(switching)
  const current = buffLevelOf(switching, changes.buffLevel)
  function changeLevel(value: number) {
    // 등록 레벨이 선택 범위 밖이면 스테퍼로 그 사이의 불가능한 값을 건너뛴다.
    const next =
      value > current
        ? levels.find((level) => level >= value)
        : levels.findLast((level) => level <= value)
    if (next !== undefined) {
      actions.onBuffLevelChange(switching, next)
    }
  }
  const changeCount = (count: number) => actions.onSwitchingEquipmentChange(switching, count)
  const changeLegendary = (count: number) => actions.onLegendarySwitchingChange(switching, count)
  const legendary = changes.legendarySwitching ?? 0
  const unique = equipment ? switchingEquipmentOf(equipment, changes.switchingEquipment) : 0
  const view = detail ? buffViewOf(detail) : null
  const registered = view?.switching?.filter(({ grade }) => grade !== 'empty').length
  const countChanged =
    changes.switchingEquipment !== null || changes.legendarySwitching !== undefined
  const total = countChanged || registered === undefined ? unique + legendary : registered

  const legendaryBadge = (
    <span className="flex flex-wrap items-center gap-1">
      <strong className={rarityTextClasses.legendary}>레전더리</strong>
      <StatusChip tone="warning">수치 미정</StatusChip>
    </span>
  )
  const legacyLabel = legendary > 0 ? '레전더리 짙편린 (수치 미정)' : '레전더리 짙편린'

  const switchFields = equipment && (
    <>
      <SwitchingField
        paired={!!detail}
        label={
          detail ? (
            <strong className={rarityTextClasses.unique}>유니크</strong>
          ) : (
            SWITCHING_EQUIPMENT_COPY.label
          )
        }
        name={detail ? '유니크 짙편린 부위 수' : SWITCHING_EQUIPMENT_COPY.inputLabel}
        min={0}
        max={equipment.max}
        value={unique}
        onChange={changeCount}
      />
      <SwitchingField
        paired={!!detail}
        label={detail ? legendaryBadge : legacyLabel}
        name="레전더리 짙편린 부위 수"
        min={0}
        max={equipment.max}
        value={legendary}
        onChange={changeLegendary}
      />
    </>
  )

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <div className="section-title justify-between gap-2">
        <h2 id={heading}>{detail ? '버프 강화, 스위칭' : '스위칭'}</h2>
        {detail ? (
          <SwitchingSkill
            character={detail.character}
            skillName={switching.skillName}
            level={switching.level}
          />
        ) : (
          <span className="text-xs text-fg-muted">{switching.skillName}</span>
        )}
      </div>
      <div className="flex flex-col gap-3 p-4">
        {view && <BuffSkillLevels leveling={view.leveling} inline />}
        <SwitchingField
          label={detail ? '버프 레벨' : '버프 강화'}
          name="스위칭 레벨"
          min={Math.min(...levels)}
          max={Math.max(...levels)}
          value={current}
          onChange={changeLevel}
        />
        {detail && equipment ? (
          <section
            aria-label={SWITCHING_EQUIPMENT_COPY.label}
            className="flex flex-col gap-3 rounded-control border border-line bg-surface p-3"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <strong className="font-semibold">{SWITCHING_EQUIPMENT_COPY.label}</strong>
              <output className="num flex items-center gap-1 text-fg-muted">
                {registered !== undefined && registered !== total && (
                  <>
                    {formatNumber(registered)}
                    <span className="sr-only">에서 </span>
                    <ArrowRightIcon className="size-icon-sm" />
                  </>
                )}
                <strong className="font-semibold text-signal">{formatNumber(total)}</strong>
                {' / '}
                {formatNumber(equipment.max)}부위
              </output>
            </div>
            <div className="grid grid-cols-2 gap-2 min-[420px]:gap-4 max-[375px]:grid-cols-1">
              {switchFields}
            </div>
            {view?.switching && (
              <div className="flex flex-col gap-3 border-t border-line pt-3">
                <SwitchingBars inline switching={view.switching} />
              </div>
            )}
          </section>
        ) : (
          switchFields
        )}
      </div>
    </section>
  )
}

function SwitchingSkill({
  character,
  skillName,
  level
}: {
  character: CharacterDetailView['character']
  skillName: string
  level: number
}) {
  const catalog = useSkillWindowCatalog(character.jobName)
  const icon =
    catalog.status === 'success' && catalog.value
      ? buffSkillIconOf(catalog.value, character, skillName)
      : null

  return (
    <span className="flex min-w-0 items-center gap-2 text-xs">
      {icon && <SkillSprite icon={icon} />}
      <span className="truncate font-medium">{skillName}</span>
      <span className="num shrink-0 text-fg-muted">Lv. {formatNumber(level)}</span>
    </span>
  )
}

export function SecondaryControls({
  upgrade,
  upgradeOptionsShown,
  weaponAvatar,
  avatarPresetAvailable,
  switching,
  changes,
  actions
}: Props) {
  const heading = useId()
  const changeWeaponAvatar = (level: number | null) =>
    actions.onPlatinumLevelChange('weaponAvatar', level)
  const chooseAvatar = (value: string) =>
    actions.onAvatarPresetChange(value === BEST_AVATAR_PRESET ? BEST_AVATAR_PRESET : null)

  return (
    <div className="flex min-w-0 flex-col gap-(--site-panel-gap)">
      <UpgradeTrack
        upgrade={upgrade}
        upgradeOptionsShown={upgradeOptionsShown}
        changes={changes}
        actions={actions}
      />
      {avatarPresetAvailable && (
        <section className="site-panel" aria-labelledby={heading}>
          <div className="section-title">
            <h2 id={heading}>아바타</h2>
          </div>
          <div className="flex flex-col items-start gap-3 p-4 max-md:[&_.chip]:px-2">
            <SegmentedChips>
              <ChipGroup
                aria-label="아바타"
                items={AVATARS}
                value={changes.avatarPreset ?? 'worn'}
                onValueChange={chooseAvatar}
              />
            </SegmentedChips>
            {weaponAvatar && (
              <>
                <span className="label">
                  레어 무기 아바타
                  {weaponAvatar.value !== null && ` ${platinumLevelText(weaponAvatar.value)}`}
                </span>
                <PlatinumLevelSelect
                  label="레어 무기 아바타 레벨"
                  platinum={weaponAvatar}
                  onChange={changeWeaponAvatar}
                />
              </>
            )}
          </div>
        </section>
      )}
      {switching && <Switching switching={switching} changes={changes} actions={actions} />}
    </div>
  )
}
