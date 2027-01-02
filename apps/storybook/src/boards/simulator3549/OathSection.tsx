import { oathUpgradeSteps, oathVariantsOf } from '@dfragon/lib/equipment-variants'
import { formatNumber } from '@dfragon/lib/number-format'
import { Button, ChipGroup, NumberField, Select } from '@dfragon/ui'
import { useId, useState } from 'react'
import {
  ItemIcon,
  type ItemRarity,
  OATH_UPGRADE_CHOICE_LABELS,
  oathUpgradeChoiceOf,
  tuneNumeral
} from '#entities/character'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import {
  CRYSTAL_GRADES,
  type CrystalState,
  type DraftState,
  EMPTY,
  NORMAL_CRYSTAL_GRADES,
  oathCrystalIconId,
  type OathUpgradeChoiceState,
  type SimulatorExample
} from './simulator3549.fixture'

const CRYSTAL_RARITY: Readonly<Record<string, ItemRarity>> = {
  유니크: 'unique',
  레전더리: 'legendary',
  에픽: 'epic',
  태초: 'primordial'
}

const TUNE_ITEMS = [
  { label: '0', value: '0' },
  { label: 'I', value: '1' },
  { label: 'II', value: '2' },
  { label: 'III', value: '3' }
] as const

function optionDisplayLabel(optionName: string): string {
  const choice = oathUpgradeChoiceOf(optionName)
  if (choice === null) {
    return optionName
  }

  return OATH_UPGRADE_CHOICE_LABELS[choice]
}

export function OathSection({
  example,
  draft,
  onEdit
}: {
  example: SimulatorExample
  draft: DraftState
  onEdit: (next: DraftState) => void
}) {
  const heading = useId()
  const { crystals, oathSetId, oathBody, oathUpgrades } = draft
  const currentPrimordials = crystals.filter((c) => c.grade === '태초').length
  const majorityNormal = crystals.find((c) => c.grade !== '태초' && c.grade !== EMPTY) ?? {
    grade: '에픽',
    tune: 1
  }

  // 태초 개수, 나머지 등급, 나머지 조율 모두 임시 입력으로 두고 '일괄 적용' 시에만 한 번에 반영한다.
  const [pendingPrimeval, setPendingPrimeval] = useState(currentPrimordials)
  const [pendingGrade, setPendingGrade] = useState(majorityNormal.grade)
  const [pendingTune, setPendingTune] = useState(majorityNormal.tune)
  const [selectedSlot, setSelectedSlot] = useState(0)

  const variants = oathVariantsOf(oathSetId)
  const bodyOptions = variants.map((v) => v.item.itemName)
  const steps = oathUpgradeSteps()
  const stepGroups = [
    { name: '1~4단계', steps: steps.slice(0, 4) },
    { name: '5~9단계', steps: steps.slice(4) }
  ]
  const unlockedCount = oathUpgrades.length
  const activeCrystal = crystals[selectedSlot]
  const pendingDiffers =
    pendingPrimeval !== currentPrimordials ||
    crystals.some(
      (c) =>
        c.grade !== '태초' &&
        c.grade !== EMPTY &&
        (c.grade !== pendingGrade || c.tune !== pendingTune)
    )

  function applyBulkCrystals() {
    const next: CrystalState[] = crystals.map((crystal, idx) => {
      if (crystal.grade === EMPTY) {
        return crystal
      }

      if (idx < pendingPrimeval) {
        return { grade: '태초', tune: 0 }
      }

      return { grade: pendingGrade, tune: pendingTune }
    })

    onEdit({ ...draft, crystals: next })
  }

  function applyBestOath() {
    const bestBody = variants.find((v) => v.rarity === '태초')?.item.itemName ?? oathBody
    const next: CrystalState[] = crystals.map((_, idx) =>
      idx < 3 ? { grade: '태초', tune: 0 } : { grade: '에픽', tune: 3 }
    )
    setPendingPrimeval(3)
    setPendingGrade('에픽')
    setPendingTune(3)
    onEdit({ ...draft, oathBody: bestBody, crystals: next })
  }

  function updateCrystal(patch: Partial<CrystalState>) {
    onEdit({
      ...draft,
      crystals: crystals.map((c, idx) => (idx === selectedSlot ? { ...c, ...patch } : c))
    })
  }

  function changeOathSet(next: string | null) {
    if (!next) {
      return
    }

    const nextId = Number(next)
    const nextVariants = oathVariantsOf(nextId)
    onEdit({
      ...draft,
      oathSetId: nextId,
      oathBody: nextVariants[nextVariants.length - 1]?.item.itemName ?? oathBody
    })
  }

  function changeOathBody(next: string | null) {
    if (next) {
      onEdit({ ...draft, oathBody: next })
    }
  }

  function changePendingGrade(next: string | null) {
    if (next) {
      setPendingGrade(next)
    }
  }

  function changePendingTune(v: string) {
    setPendingTune(Number(v))
  }

  function changeActiveGrade(next: string | null) {
    if (next) {
      updateCrystal({ grade: next, tune: next === '태초' ? 0 : activeCrystal.tune })
    }
  }

  function changeActiveTune(v: string) {
    updateCrystal({ tune: Number(v) })
  }

  function setUnlockedSteps(targetCount: number) {
    const next: OathUpgradeChoiceState[] = steps.slice(0, targetCount).map((s) => {
      const existing = oathUpgrades.find((u) => u.step === s.step)
      if (existing) {
        return existing
      }

      return { step: s.step, option: s.options[0].option }
    })

    onEdit({ ...draft, oathUpgrades: next })
  }

  function changeStepOption(stepNum: number, option: string) {
    const next = oathUpgrades.map((u) => (u.step === stepNum ? { ...u, option } : u))
    onEdit({ ...draft, oathUpgrades: next })
  }

  return (
    <section className="site-panel min-w-0" aria-labelledby={heading}>
      <div className="section-title justify-between gap-2">
        <h2 id={heading}>서약</h2>
        <Button size="sm" onClick={applyBestOath}>
          서약 종결
        </Button>
      </div>

      <div className="flex flex-col gap-3 p-4 [&_.select]:w-full [&_.select]:justify-between">
        <div className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-3">
          <span className="text-xs text-fg-muted">세트</span>
          <Select.Root value={String(oathSetId)} onValueChange={changeOathSet}>
            <Select.Trigger aria-label="서약 세트" size="sm">
              {example.oathSets.find((s) => s.setId === oathSetId)?.name ?? EMPTY}
            </Select.Trigger>
            <Select.Popup>
              {example.oathSets.map((s) => (
                <Select.Item key={s.setId} value={String(s.setId)}>
                  <Select.ItemText>{s.name}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
        </div>

        <div className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-3">
          <span className="text-xs text-fg-muted">본체</span>
          <Select.Root value={oathBody} onValueChange={changeOathBody}>
            <Select.Trigger aria-label="서약 본체" size="sm">
              <span className="truncate">{oathBody}</span>
            </Select.Trigger>
            <Select.Popup>
              {[oathBody, ...bodyOptions]
                .filter((v, i, arr) => arr.indexOf(v) === i)
                .map((name) => (
                  <Select.Item key={name} value={name}>
                    <Select.ItemText>{name}</Select.ItemText>
                  </Select.Item>
                ))}
            </Select.Popup>
          </Select.Root>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-y border-line bg-inset px-4 py-3">
        <div className="flex items-center justify-between">
          <strong className="text-xs">광휘 결정</strong>
          <span className="num text-xs text-fg-muted">
            {formatNumber(crystals.filter((c) => c.grade !== EMPTY).length)} / 11
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-fg-muted">태초</span>
          <NumberField
            aria-label="태초 개수"
            min={0}
            max={3}
            value={pendingPrimeval}
            onValueChange={setPendingPrimeval}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg-muted">나머지</span>
          <Select.Root value={pendingGrade} onValueChange={changePendingGrade}>
            <Select.Trigger aria-label="나머지 등급" size="xs">
              {pendingGrade}
            </Select.Trigger>
            <Select.Popup>
              {NORMAL_CRYSTAL_GRADES.map((g) => (
                <Select.Item key={g} value={g}>
                  <Select.ItemText>{g}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
          <div className="[&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:min-w-[28px] [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs">
            <SegmentedChips>
              <ChipGroup
                aria-label="나머지 조율"
                items={[...TUNE_ITEMS]}
                value={String(pendingTune)}
                onValueChange={changePendingTune}
              />
            </SegmentedChips>
          </div>
          <div className="ms-auto">
            <Button
              size="sm"
              variant={pendingDiffers ? 'primary' : 'secondary'}
              onClick={applyBulkCrystals}
            >
              일괄 적용
            </Button>
          </div>
        </div>
      </div>

      <div
        className="grid grid-cols-4 gap-2 p-3 md:grid-cols-6 md:p-4"
        role="group"
        aria-label="광휘 결정"
      >
        {crystals.map((crystal, idx) => {
          const rarity = CRYSTAL_RARITY[crystal.grade] ?? null
          const iconId = oathCrystalIconId(oathSetId, crystal.grade)
          function pickSlot() {
            setSelectedSlot(idx)
          }

          return (
            <button
              key={idx}
              type="button"
              aria-label={`결정 ${idx + 1} ${crystal.grade}`}
              aria-pressed={selectedSlot === idx}
              onClick={pickSlot}
              className={`focus-ring-inset flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-control border transition-colors ${
                selectedSlot === idx
                  ? 'border-signal bg-surface text-signal shadow-selected'
                  : 'border-line-strong bg-canvas text-fg-muted hover:border-signal'
              }`}
            >
              {iconId ? (
                <ItemIcon itemId={iconId} rarity={rarity} size="sm" />
              ) : (
                <strong className="text-xs">{crystal.grade}</strong>
              )}
              {crystal.tune > 0 && <span className="text-2xs">{tuneNumeral(crystal.tune)}</span>}
            </button>
          )
        })}
      </div>

      {activeCrystal && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
          <strong className="num text-xs">결정 {selectedSlot + 1}</strong>
          <div className="flex flex-wrap items-center gap-2">
            <Select.Root value={activeCrystal.grade} onValueChange={changeActiveGrade}>
              <Select.Trigger aria-label={`결정 ${selectedSlot + 1} 등급`} size="xs">
                {activeCrystal.grade}
              </Select.Trigger>
              <Select.Popup>
                {CRYSTAL_GRADES.map((g) => (
                  <Select.Item key={g} value={g}>
                    <Select.ItemText>{g}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Popup>
            </Select.Root>
            {activeCrystal.grade !== '태초' && (
              <div className="[&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:min-w-[28px] [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs">
                <SegmentedChips>
                  <ChipGroup
                    aria-label={`결정 ${selectedSlot + 1} 조율`}
                    items={[...TUNE_ITEMS]}
                    value={String(activeCrystal.tune)}
                    onValueChange={changeActiveTune}
                  />
                </SegmentedChips>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-line p-4">
        <div className="flex items-center justify-between">
          <strong className="text-xs">묵언의 진의</strong>
          <span className="num text-xs text-fg-muted">
            {formatNumber(unlockedCount)} / {formatNumber(steps.length)}
          </span>
        </div>
        <div className="grid grid-cols-[4fr_5fr] gap-3">
          {stepGroups.map((group) => (
            <div key={group.name} role="group" aria-label={group.name} className="flex gap-1">
              {group.steps.map(({ step }) => {
                function pickStep() {
                  setUnlockedSteps(step === unlockedCount ? step - 1 : step)
                }

                return (
                  <button
                    key={step}
                    type="button"
                    aria-label={`진의 ${step}단계`}
                    aria-pressed={step <= unlockedCount}
                    onClick={pickStep}
                    className="num focus-ring-inset min-h-control-sm flex-1 cursor-pointer rounded-control border border-line-strong bg-canvas text-xs text-fg-muted hover:border-signal aria-pressed:border-signal aria-pressed:bg-signal aria-pressed:text-on-signal"
                  >
                    {step}
                  </button>
                )
              })}
            </div>
          ))}
        </div>

        {oathUpgrades.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            {steps.slice(0, unlockedCount).map((stepDef) => {
              const selected = oathUpgrades.find((u) => u.step === stepDef.step)
              const value = selected?.option ?? stepDef.options[0].option
              const items = stepDef.options.map((opt) => ({
                label: optionDisplayLabel(opt.option),
                value: opt.option
              }))
              function chooseOption(next: string) {
                changeStepOption(stepDef.step, next)
              }

              return (
                <div
                  key={stepDef.step}
                  className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-3"
                >
                  <span className="num text-xs text-fg-muted">{stepDef.step}단계</span>
                  <div className="min-w-0 [&_.chip-segmented]:flex [&_.chip-segmented]:w-full [&_.chip-group]:w-full [&_.chip-group]:flex-nowrap [&_.chip-group]:gap-1 [&_.chip]:h-control-xs [&_.chip]:flex-1 [&_.chip]:justify-center [&_.chip]:px-2 [&_.chip]:text-xs">
                    <SegmentedChips>
                      <ChipGroup
                        aria-label={`진의 ${stepDef.step}단계 선택`}
                        items={items}
                        value={value}
                        onValueChange={chooseOption}
                      />
                    </SegmentedChips>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
