import { ARTIFACT_SLOT_COLORS } from '@dfragon/lib/simulator-catalog'
import { formatNumber } from '@dfragon/lib/number-format'
import { Button, Select, Switch } from '@dfragon/ui'
import { hashKey, useQueries } from '@tanstack/react-query'
import { useState } from 'react'
import { type CharacterDetailView, toScoreView, tuneNumeral } from '#entities/character'
import type { EquipmentSimulationResult } from '#entities/character-detail'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { valueDelta } from '#shared/ui/value-delta'
import { CharacterMetric } from '#widgets/character-table'
import { findCatalogOption } from '#pages/character-simulator/model/simulator-catalog'
import {
  draftOf,
  equipmentSetNameOf,
  NO_CHANGES,
  rowsInEquipmentSet,
  type SimulatorChanges,
  type SimulatorSlot,
  type SlotDraft,
  tuneLimitOf,
  variantChoiceOf,
  weaponTypeOf,
  WEAPON_SLOT_ID
} from '#pages/character-simulator/model/simulator-draft'
import {
  crystalCountsOf,
  oathInSet,
  oathSetNameOf
} from '#pages/character-simulator/model/simulator-oath'
import { upgradeOf } from '#pages/character-simulator/model/simulator-oath-upgrade'
import type {
  SimulatorPreset,
  simulatorPresetStore
} from '#pages/character-simulator/model/simulator-presets'
import {
  type RestoreContext,
  revalidateChanges,
  simulatorCatalogFor
} from '#pages/character-simulator/model/simulator-share'

type Props = {
  changes: SimulatorChanges
  dirty: boolean
  detail: CharacterDetailView
  context: RestoreContext
  narrow: boolean
  simulation: EquipmentSimulationResult
  wornLevel: number | null
  store: NonNullable<ReturnType<typeof simulatorPresetStore>>
  presets: readonly SimulatorPreset[]
}

function weaponSummary(slot: SimulatorSlot, draft: SlotDraft, detail: CharacterDetailView) {
  const choice = variantChoiceOf(slot, draft.variantId)
  const type = weaponTypeOf(slot.weaponTypes, draft.variantId)?.type ?? slot.wornWeaponType
  const rarity =
    choice?.weapon?.rarity ??
    detail.equipment.equipment.find((item) => item.slotId === WEAPON_SLOT_ID)?.itemRarity
  const line = choice?.name ?? slot.itemName
  const parts = [type, rarity, line === rarity ? null : line]
  if (draft.release !== null) {
    parts.push(`개방률 ${formatNumber(draft.release)}%`)
  } else if (draft.tune > 0) {
    parts.push(tuneNumeral(draft.tune))
  }
  parts.push(`(${draft.amplified ? '증폭' : '강화'} +${formatNumber(draft.reinforce)})`)

  return parts.filter(Boolean).join(' ')
}

function summary(context: RestoreContext, changes: SimulatorChanges, detail: CharacterDetailView) {
  const rows = rowsInEquipmentSet(context.wornRows, changes.equipmentSet)
  const oath = oathInSet(context.wornOath, changes.oath.set)
  let weapon = MISSING_VALUE
  let amplified = 0
  let tuned = 0
  for (const row of rows) {
    if (row.kind !== 'equipment') {
      continue
    }
    const { slot } = row
    const draft = draftOf(slot, changes)
    if (slot.empty && draft.variantId === null) {
      continue
    }

    if (slot.slotId === WEAPON_SLOT_ID) {
      weapon = weaponSummary(slot, draft, detail)
    }

    if (draft.amplified) {
      amplified++
    }

    if (
      variantChoiceOf(slot, draft.variantId)?.weapon?.tuned ||
      (draft.tune > 0 && draft.tune === tuneLimitOf(slot, draft.variantId))
    ) {
      tuned++
    }
  }
  const { primordial } = crystalCountsOf(oath, changes.oath)
  const steps = oath.upgrade ? upgradeOf(oath.upgrade, changes.oath.upgrade).length : 0
  const catalog = simulatorCatalogFor(context, changes)
  const artifacts = ARTIFACT_SLOT_COLORS.map((color) => {
    const choice = catalog?.artifacts[color]
    const optionId = choice ? changes.artifacts?.[color] : undefined
    const selected = findCatalogOption(choice, optionId)
    const worn = detail.creature?.artifact.find((item) => item.slotColor === color)
    const grade = optionId === null ? null : (selected?.itemRarity ?? worn?.itemRarity)
    const label = { RED: '레드', BLUE: '블루', GREEN: '그린' }[color]

    return `${label} ${grade ?? '미착용'}`
  })
  const avatar = changes.avatarPreset ? '종결 아바타와 엠블렘' : '현재 착용'
  const emblemCount =
    (changes.avatarEmblems?.length ?? 0) + Object.keys(changes.buffPlatinum ?? {}).length

  const values: Record<string, string> = {
    '장비 세트': equipmentSetNameOf(context.equipmentSet, changes) ?? MISSING_VALUE,
    무기: weapon,
    증폭: `${formatNumber(amplified)}부위`,
    풀조율: `${formatNumber(tuned)}부위`,
    아티팩트: artifacts.join(', '),
    '서약 세트': oathSetNameOf(oath) ?? MISSING_VALUE,
    '태초 결정': `${formatNumber(primordial)}개`,
    진의: `${formatNumber(steps)}단계`,
    '아바타, 엠블렘': emblemCount > 0 ? `개별 (${formatNumber(emblemCount)})` : avatar
  }

  const equipment = context.switching?.equipment
  if (equipment) {
    const unique = changes.switchingEquipment ?? equipment.count
    values.짙편린 = `유니크 ${formatNumber(unique)}, 레전더리 ${formatNumber(changes.legendarySwitching ?? 0)}`
  }

  return values
}

function useColumns(
  { detail, simulation, context, wornLevel, store, changes, dirty }: Props,
  saved: readonly SimulatorPreset[]
) {
  const role = detail.card?.role ?? null
  const current = simulation.status === 'success' ? simulation.simulation : null
  const worn = {
    slot: 0,
    name: '착용 중',
    fame: current?.fame ? current.fame.baseline : detail.character.fame,
    score: toScoreView({ role, score: current ? current.baseline : (detail.card?.score ?? null) }),
    buff: wornLevel,
    status: null,
    equipment: summary(context, NO_CHANGES, detail)
  }
  const editing = []
  if (dirty) {
    const pending =
      simulation.status === 'loading' || (simulation.status === 'success' && simulation.calculating)
    const data = pending ? null : current
    const status = simulation.status === 'error' ? '계산 실패' : null
    editing.push({
      slot: -1,
      name: '현재 편집 중',
      fame: data?.fame?.simulated ?? null,
      score: toScoreView({ role, score: data?.simulated ?? null }),
      buff: changes.buffLevel ?? wornLevel,
      status: pending ? '계산 중' : status,
      equipment: summary(context, changes, detail)
    })
  }
  const queries = saved.map((preset) => store.simulationQuery(preset, context))
  const keys = queries.map(({ queryKey }) => hashKey(queryKey))
  const unique = new Map(queries.map((query, index) => [keys[index], query]))
  const results = useQueries({ queries: Array.from(unique.values()) })
  const byKey = new Map(Array.from(unique.keys(), (key, index) => [key, results[index]]))

  return [
    worn,
    ...editing,
    ...saved.map((preset, index) => {
      const result = byKey.get(keys[index])
      const changes = revalidateChanges(context, preset.changes)
      const data = result?.isSuccess ? result.data : null
      const score = toScoreView({ role, score: data?.simulated ?? null })
      const name = preset.name ?? `프리셋 ${formatNumber(preset.slotNo)}`
      const fame = data?.fame?.simulated ?? null
      const buff = changes.buffLevel ?? wornLevel
      const status = { error: '계산 실패', pending: '계산 중', success: null }[
        result?.status ?? 'pending'
      ]

      return {
        slot: preset.slotNo,
        name,
        fame,
        score,
        buff,
        status,
        equipment: summary(context, changes, detail)
      }
    })
  ]
}

const cell = 'border-b border-line px-1 py-2 text-center md:py-3'
const heading = 'w-1/5 border-b border-line px-1 py-2 text-left font-medium text-fg-muted md:py-3'

export function PresetComparison(props: Props) {
  const { narrow, presets } = props
  const [target, setTarget] = useState('')
  const [base, setBase] = useState(0)
  const [onlyDiff, setOnlyDiff] = useState(true)
  const right = presets.find((preset) => String(preset.slotNo) === target) ?? presets[0]
  const columns = useColumns(props, narrow && right ? [right] : presets)
  const basis = columns.find(({ slot, status }) => slot === base && status === null) ?? columns[0]
  const equipmentRows = Object.keys(basis.equipment).filter(
    (label) =>
      !onlyDiff || columns.some((column) => column.equipment[label] !== basis.equipment[label])
  )
  const stats = [
    { key: 'fame', label: '명성', kind: 'fame' },
    {
      key: 'score',
      label: basis.score.label,
      kind: basis.score.tone === 'buffer' ? 'buff' : 'equipment'
    },
    { key: 'buff', label: '버프 강화', kind: null }
  ] as const

  function changeTarget(value: string | null) {
    if (value === null) {
      return
    }
    setTarget(value)
    setBase(0)
  }

  return (
    <>
      {narrow && right && (
        <div className="mt-3 flex items-center justify-between text-sm">
          비교 대상
          <Select.Root value={String(right.slotNo)} onValueChange={changeTarget}>
            <Select.Trigger aria-label="비교 대상" size="sm">
              {formatNumber(right.slotNo)}
            </Select.Trigger>
            <Select.Popup>
              {presets.map(({ slotNo }) => (
                <Select.Item key={slotNo} value={String(slotNo)}>
                  <Select.ItemText>{formatNumber(slotNo)}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Root>
        </div>
      )}
      <label className="flex cursor-pointer items-center justify-end gap-2 py-3 text-xs text-fg-muted">
        <Switch checked={onlyDiff} onCheckedChange={setOnlyDiff} aria-label="차이만 보기" />
        차이만 보기
      </label>
      <div className="overflow-x-auto">
        <table
          aria-label="프리셋 비교"
          className="num w-full min-w-[540px] table-fixed border-collapse text-xs"
        >
          <thead>
            <tr>
              <th className={heading}>항목</th>
              {columns.map(({ slot, name, status }) => {
                const selected = basis.slot === slot
                const select = () => setBase(slot)

                return (
                  <th key={slot} className={`${cell} align-bottom`}>
                    <div className="mb-2 break-all">{name}</div>
                    <Button
                      size="sm"
                      variant={selected ? 'primary' : 'secondary'}
                      aria-label={`${slot <= 0 ? name : formatNumber(slot)} 기준`}
                      aria-pressed={selected}
                      disabled={status !== null}
                      onClick={select}
                    >
                      {selected ? '기준' : '기준 선택'}
                    </Button>
                    {status && (
                      <div role="status" className="mt-1 text-xs text-fg-muted">
                        {status}
                      </div>
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {stats.map(({ key, label, kind }) => {
              const baseline = key === 'score' ? basis.score.value : basis[key]

              return (
                <tr key={key} className="bg-inset">
                  <th scope="row" className={heading}>
                    {label}
                  </th>
                  {columns.map((column) => {
                    const value = key === 'score' ? column.score.value : column[key]
                    const delta = valueDelta({ baseline, simulated: column.status ? null : value })
                    const approximate = key === 'score' && column.score.approximate
                    const approximateDelta =
                      key === 'score' && (column.score.approximate || basis.score.approximate)

                    return (
                      <td key={column.slot} className={cell}>
                        {kind ? (
                          <CharacterMetric
                            kind={kind}
                            value={value}
                            approximateNote={approximate ? column.score.description : undefined}
                          />
                        ) : (
                          <strong>
                            {value !== null ? `Lv. ${formatNumber(value)}` : MISSING_VALUE}
                          </strong>
                        )}
                        {delta.value !== null && delta.value !== 0 && (
                          <div className={`text-xs font-medium ${delta.tone}`}>
                            <span
                              className={
                                approximateDelta
                                  ? 'border-b border-dotted border-fg-subtle'
                                  : undefined
                              }
                              title={approximateDelta ? '근사값' : undefined}
                            >
                              {delta.text}
                            </span>
                          </div>
                        )}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
            {equipmentRows.map((label) => (
              <tr key={label}>
                <th scope="row" className={heading}>
                  {label}
                </th>
                {columns.map((column) => (
                  <td className={cell} key={column.slot}>
                    {column.equipment[label]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
