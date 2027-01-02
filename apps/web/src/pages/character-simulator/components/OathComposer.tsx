import { findOathVariant, PRIMEVAL_OATH_CRYSTAL_LIMIT } from '@dfragon/lib/equipment-variants'
import { formatNumber } from '@dfragon/lib/number-format'
import { Button, NumberField, Select } from '@dfragon/ui'
import { type ReactNode, useId, useState } from 'react'
import { ItemIcon, tuneNumeral } from '#entities/character'
import { bulkStatusOf } from '#pages/character-simulator/model/simulator-bulk'
import type { SimulatorChanges } from '#pages/character-simulator/model/simulator-draft'
import type { SimulatorHistoryAction } from '#pages/character-simulator/model/simulator-history'
import {
  crystalChoicesOf,
  type CrystalCombination,
  crystalCombinationDraft,
  crystalCountsOf,
  crystalDraftOf,
  crystalItemOf,
  crystalsInDisplayOrder,
  crystalTuneLimitOf,
  MAX_CRYSTAL_COMBINATION,
  type NormalCrystal,
  type OathChanges,
  oathBodyChoiceIdOf,
  oathBodyItemOf,
  oathSetNameOf,
  type SimulatorOath,
  type SimulatorOathCrystal
} from '#pages/character-simulator/model/simulator-oath'
import type { SetPointView } from '#pages/character-simulator/model/simulator-set-points'
import { useOathIconOf } from '#pages/character-simulator/model/useOathIconOf'
import type { SimulatorOathOption } from '#pages/character-simulator/model/simulator-oath-option'
import { TextChoiceControl } from './SlotControls'
import { SetText } from './EquipmentList'
import { TuneSelect } from './TuneSelect'

type Props = {
  oath: SimulatorOath
  changes: SimulatorChanges
  setPoint: SetPointView | null
  edit: (action: SimulatorHistoryAction) => void
  onSetChange: (setId: number) => void
  oathOption: SimulatorOathOption | null
  upgradeTrack?: ReactNode
  onOptionChange: (name: string) => void
}

const NORMAL_GRADES = ['유니크', '레전더리', '에픽'] as const
const BEST_OATH = { kind: 'bestOath' } as const
const FIELD = 'flex min-w-0 flex-wrap items-center justify-between gap-2'
const TILE =
  'focus-ring-inset flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-control border disabled:cursor-default disabled:border-line disabled:bg-inset disabled:text-fg-subtle'
const TARGET = 'border-signal bg-signal text-on-signal hover:bg-signal-hover'
const NORMAL =
  'border-line-strong bg-canvas text-fg-muted enabled:hover:border-signal enabled:hover:shadow-selected aria-pressed:border-signal aria-pressed:text-signal aria-pressed:shadow-selected'

function OathSelect<Value extends string | number>({
  label,
  value,
  options,
  children,
  onChange,
  size = 'sm'
}: {
  label: string
  value: Value | null
  options: readonly { id: Value; text: ReactNode }[]
  children: ReactNode
  size?: 'xs' | 'sm'
  onChange: (next: Value) => void
}) {
  function choose(next: Value | null) {
    if (next !== null) {
      onChange(next)
    }
  }

  return (
    <Select.Root value={value} onValueChange={choose} disabled={!options.length}>
      <Select.Trigger aria-label={label} size={size}>
        <span className="flex min-w-0 items-center gap-2">{children}</span>
      </Select.Trigger>
      <Select.Popup>
        {options.map(({ id, text }) => (
          <Select.Item key={id} value={id}>
            <Select.ItemText>{text}</Select.ItemText>
          </Select.Item>
        ))}
      </Select.Popup>
    </Select.Root>
  )
}

function OathFields({
  oath,
  changes,
  setPoint,
  onSetChange,
  oathOption,
  onOptionChange,
  upgradeTrack,
  edit
}: Props) {
  const { body, setId } = oath
  const iconOf = useOathIconOf()
  const setOptions = oath.sets.map((set) => ({ id: set.setId, text: set.name }))
  const bodyId = body && oathBodyChoiceIdOf(body, changes.oath)
  const item = body && oathBodyItemOf(body, changes.oath)
  const bodies =
    body?.choices.filter((choice) => {
      if (setId === null) {
        return !body.empty
      }
      const set = findOathVariant(choice.itemId)?.setId

      return set === setId || set === null
    }) ?? []
  const options = bodies.map(({ id, itemId, name, grade, rarity }) => {
    const icon = iconOf({ itemId, itemName: name, rarity })
    const text = findOathVariant(itemId)?.setId === null ? `${name} (${grade})` : name

    return {
      id,
      text: (
        <span className="flex min-w-0 items-center gap-2">
          <ItemIcon size="sm" itemId={null} src={icon} rarity={rarity} />
          <span className="truncate">{text}</span>
        </span>
      )
    }
  })
  function changeBody(id: string) {
    if (body) {
      edit({ type: 'oathBody', body, id })
    }
  }

  const field = upgradeTrack
    ? 'grid grid-cols-[44px_minmax(0,1fr)] items-center gap-3 text-xs text-fg-muted [&_.select]:w-full [&_.select]:justify-between'
    : FIELD

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className={field}>
        <span>세트</span>
        <OathSelect label="서약 세트" value={setId} options={setOptions} onChange={onSetChange}>
          <SetText name={oathSetNameOf(oath) ?? '비어 있음'} setPoint={setPoint} />
        </OathSelect>
      </div>
      {oathOption && (
        <TextChoiceControl
          label="서약 세트 선택지"
          value={oathOption.value}
          options={oathOption.options.map((name) => ({ id: name, name }))}
          onChange={onOptionChange}
        />
      )}
      <div className={field}>
        <span>본체</span>
        <OathSelect label="서약 본체" value={bodyId} options={options} onChange={changeBody}>
          {options.find(({ id }) => id === bodyId)?.text ?? item?.itemName ?? '미착용'}
        </OathSelect>
      </div>
    </div>
  )
}

function CrystalEditor({
  crystal,
  displayNo,
  oath,
  changes,
  edit,
  onSwap,
  swapping,
  canSwap,
  segmented
}: Pick<Props, 'oath' | 'edit'> & {
  crystal: SimulatorOathCrystal
  displayNo: number
  changes: OathChanges
  swapping: boolean
  canSwap: boolean
  segmented: boolean
  onSwap: () => void
}) {
  const label = `결정 ${formatNumber(displayNo)}`
  const { variantId, tune } = crystalDraftOf(crystal, changes)
  const item = crystalItemOf(crystal, changes)
  const maxTune = crystalTuneLimitOf(crystal, variantId)
  const options = crystalChoicesOf(oath, crystal, changes).map(({ id, grade }) => ({
    id,
    text: grade
  }))
  const changeGrade = (id: string) =>
    edit({ type: 'crystal', oath, crystal, draft: { variantId: id } })
  const changeTune = (tune: number) => edit({ type: 'crystal', oath, crystal, draft: { tune } })

  return (
    <div className={`${FIELD} border-t border-line ${segmented ? 'px-4 py-3 text-xs' : 'p-3'}`}>
      <strong className="num">{label}</strong>
      {swapping ? (
        <>
          <span>태초 교환</span>
          <Button size="sm" variant="ghost" onClick={onSwap}>
            취소
          </Button>
        </>
      ) : (
        <>
          <OathSelect
            size={segmented ? 'xs' : 'sm'}
            label={`${label} 등급`}
            value={variantId}
            options={options}
            onChange={changeGrade}
          >
            {options.find(({ id }) => id === variantId)?.text ??
              (item.itemId === null ? '빈칸' : item.itemName)}
          </OathSelect>
          {maxTune > 0 && (
            <TuneSelect
              segmented={segmented}
              includeZero
              label={`${label} 조율`}
              tune={tune}
              maxTune={maxTune}
              onChange={changeTune}
            />
          )}
          {canSwap && item.itemId !== null && item.rarity !== 'primordial' && (
            <Button size="sm" onClick={onSwap}>
              태초 교환
            </Button>
          )}
        </>
      )}
    </div>
  )
}

export function OathComposer(props: Props) {
  const { oath, changes, edit, upgradeTrack } = props
  const heading = useId()
  const crystals = crystalsInDisplayOrder(oath, changes.oath)
  const [slot, setSlot] = useState(crystals[0].slotNo)
  const [swapSource, setSwapSource] = useState<OathChanges | null>(null)
  const [pending, setPending] = useState<{
    source: OathChanges['crystals']
    combination: CrystalCombination
  } | null>(null)
  const current = crystalCombinationDraft(oath, changes.oath)
  const initial = upgradeTrack ? current : { ...current, tune: MAX_CRYSTAL_COMBINATION.tune }
  const hasPending = pending?.source === changes.oath.crystals
  const combination = hasPending ? pending.combination : initial
  const setCombination = (next: CrystalCombination) =>
    setPending({ source: changes.oath.crystals, combination: next })
  const { body, setId } = oath
  const { empty, primordial } = crystalCountsOf(oath, changes.oath)
  const count = crystals.length - empty
  const primevalMax = Math.min(count, PRIMEVAL_OATH_CRYSTAL_LIMIT)
  const primeval = Math.min(combination.primeval, primevalMax)
  const pendingDiffers =
    primeval !== primordial ||
    crystals.some((crystal) => {
      const { itemId, rarity } = crystalItemOf(crystal, changes.oath)
      if (!itemId || rarity === 'primordial') {
        return false
      }
      const { variantId, tune } = crystalDraftOf(crystal, changes.oath)

      return (
        tune !== combination.tune ||
        crystal.choices.find(({ id }) => id === variantId)?.grade !== combination.grade
      )
    })
  const highlightApply = upgradeTrack ? pendingDiffers : hasPending
  const activeIndex = crystals.findIndex((crystal) => crystal.slotNo === slot)
  const active = crystals[activeIndex]
  const ready = setId !== null && body !== null && (!body.empty || changes.oath.body !== null)
  const swapping = swapSource === changes.oath
  if (swapSource && !swapping) {
    setSwapSource(null)
  }

  const target = { rows: [], oath }
  const complete = () => {
    edit({ type: 'bulk', bulk: BEST_OATH, ...target })
    setCombination(MAX_CRYSTAL_COMBINATION)
  }
  const fillEmpty = () => edit({ type: 'fillEmptyCrystals', oath, choice: combination })
  const apply = () =>
    edit({ type: 'combineCrystals', oath, combination: { ...combination, primeval } })
  const changeGrade = (grade: NormalCrystal['grade']) => setCombination({ ...combination, grade })
  const changeTune = (tune: number) => setCombination({ ...combination, tune })
  const changePrimeval = (value: number) => setCombination({ ...combination, primeval: value })
  const toggleSwap = () => setSwapSource(swapping ? null : changes.oath)

  return (
    <section
      className={`site-panel min-w-0 [&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs ${upgradeTrack ? '[&_.chip]:min-w-[28px]' : '[&_.chip]:min-w-control-sm'} [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs`}
      aria-labelledby={heading}
    >
      <div className="section-title gap-2">
        <h2 className="me-auto" id={heading}>
          서약
        </h2>
        {empty > 0 && (
          <Button size="sm" disabled={!ready} onClick={fillEmpty}>
            빈칸 채우기
          </Button>
        )}
        <Button
          size="sm"
          disabled={!body || bulkStatusOf(BEST_OATH, target, changes) !== 'available'}
          onClick={complete}
        >
          서약 종결
        </Button>
      </div>
      <OathFields {...props} />
      <div className="flex flex-col gap-3 border-y border-line bg-surface px-4 py-3">
        <div className={FIELD}>
          <strong className="text-xs">광휘 결정</strong>
          <span className="num text-xs text-fg-muted">
            {formatNumber(count)} / {formatNumber(crystals.length)}
          </span>
        </div>
        <div className={FIELD}>
          <span className="text-xs text-fg-muted">태초</span>
          <NumberField
            aria-label="태초 개수"
            min={0}
            max={primevalMax}
            value={primeval}
            disabled={!ready || !count}
            onValueChange={changePrimeval}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg-muted">나머지</span>
          <OathSelect
            label="나머지 등급"
            size="xs"
            options={NORMAL_GRADES.map((grade) => ({ id: grade, text: grade }))}
            value={combination.grade}
            onChange={changeGrade}
          >
            {combination.grade}
          </OathSelect>
          <TuneSelect
            includeZero
            segmented={!!upgradeTrack}
            label="나머지 조율"
            tune={combination.tune}
            maxTune={MAX_CRYSTAL_COMBINATION.tune}
            onChange={changeTune}
          />
          <div className="ms-auto">
            <Button
              size="sm"
              variant={highlightApply ? 'primary' : 'secondary'}
              disabled={!ready || !count}
              onClick={apply}
            >
              일괄 적용
            </Button>
          </div>
        </div>
      </div>
      <div
        role="group"
        aria-label="광휘 결정"
        className="grid grid-cols-4 gap-2 p-3 md:grid-cols-6 md:p-4"
      >
        {crystals.map((crystal, index) => {
          const { slotNo } = crystal
          const { tune, variantId } = crystalDraftOf(crystal, changes.oath)
          const { itemId, rarity, itemName } = crystalItemOf(crystal, changes.oath)
          const grade =
            crystal.choices.find(({ id }) => id === variantId)?.grade ??
            (itemId === null ? '빈칸' : itemName)
          const exchange = swapping && rarity === 'primordial'
          function choose() {
            if (exchange) {
              edit({ type: 'swapPrimeval', oath, from: slotNo, to: slot })
              setSwapSource(null)
            } else {
              setSlot(slotNo)
            }
          }

          return (
            <button
              type="button"
              key={slotNo}
              className={`${TILE} ${exchange ? TARGET : NORMAL}`}
              aria-label={`결정 ${formatNumber(index + 1)} ${grade}${exchange ? ' 교환' : ''}`}
              aria-pressed={ready && !swapping && slot === slotNo}
              disabled={!ready || (swapping && !exchange)}
              onClick={choose}
            >
              {itemId !== null ? (
                <ItemIcon itemId={itemId} rarity={rarity} size={upgradeTrack ? 'sm' : 'md'} />
              ) : (
                <strong className="text-xs">빈칸</strong>
              )}
              {tune > 0 && (
                <span className={upgradeTrack ? 'text-2xs' : 'text-xs'}>{tuneNumeral(tune)}</span>
              )}
            </button>
          )
        })}
      </div>
      {ready && active && (
        <CrystalEditor
          crystal={active}
          displayNo={activeIndex + 1}
          changes={changes.oath}
          oath={oath}
          edit={edit}
          swapping={swapping}
          onSwap={toggleSwap}
          segmented={!!upgradeTrack}
          canSwap={primordial === PRIMEVAL_OATH_CRYSTAL_LIMIT}
        />
      )}
      {upgradeTrack}
    </section>
  )
}
