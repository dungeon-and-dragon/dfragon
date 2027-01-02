import { formatNumber } from '@dfragon/lib/number-format'
import { Button, Select } from '@dfragon/ui'
import { hashKey, useQueries } from '@tanstack/react-query'
import { useState } from 'react'
import { type CharacterDetailView, toScoreView } from '#entities/character'
import type { EquipmentSimulationResult } from '#entities/character-detail'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { valueDelta } from '#shared/ui/value-delta'
import { CharacterMetric } from '#widgets/character-table'
import {
  draftOf,
  NO_CHANGES,
  rowsInEquipmentSet,
  type SimulatorChanges,
  tuneLimitOf,
  variantChoiceOf,
  WEAPON_SLOT_ID
} from '#pages/character-simulator/model/simulator-draft'
import { crystalCountsOf, oathInSet } from '#pages/character-simulator/model/simulator-oath'
import { upgradeOf } from '#pages/character-simulator/model/simulator-oath-upgrade'
import type {
  SimulatorPreset,
  simulatorPresetStore
} from '#pages/character-simulator/model/simulator-presets'
import {
  type RestoreContext,
  revalidateChanges
} from '#pages/character-simulator/model/simulator-share'

type Props = {
  detail: CharacterDetailView
  context: RestoreContext
  narrow: boolean
  simulation: EquipmentSimulationResult
  wornLevel: number | null
  store: NonNullable<ReturnType<typeof simulatorPresetStore>>
  presets: readonly SimulatorPreset[]
}

function summary(context: RestoreContext, changes: SimulatorChanges) {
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
      weapon = `${draft.amplified ? '증폭' : '강화'} +${formatNumber(draft.reinforce)}`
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
  const avatar = changes.avatarPreset ? '종결' : '현재 착용'

  const values: Record<string, string> = {
    무기: weapon,
    증폭: `${formatNumber(amplified)}부위`,
    풀조율: `${formatNumber(tuned)}부위`,
    '태초 결정': `${formatNumber(primordial)}개`,
    진의: `${formatNumber(steps)}단계`,
    아바타: avatar
  }

  return values
}

function useColumns(
  { detail, simulation, context, wornLevel, store }: Props,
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
    equipment: summary(context, NO_CHANGES)
  }
  const queries = saved.map((preset) => store.simulationQuery(preset, context))
  const keys = queries.map(({ queryKey }) => hashKey(queryKey))
  const unique = new Map(queries.map((query, index) => [keys[index], query]))
  const results = useQueries({ queries: Array.from(unique.values()) })
  const byKey = new Map(Array.from(unique.keys(), (key, index) => [key, results[index]]))

  return [
    worn,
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
        equipment: summary(context, changes)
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
  const right = presets.find((preset) => String(preset.slotNo) === target) ?? presets[0]
  const columns = useColumns(props, narrow && right ? [right] : presets)
  const basis = columns.find(({ slot, status }) => slot === base && status === null) ?? columns[0]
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
      <table
        aria-label="프리셋 비교"
        className="num w-full table-fixed border-collapse text-xs md:text-sm"
      >
        <thead>
          <tr>
            <th className={heading}>기준 열</th>
            {columns.map(({ slot, name, status }) => {
              const selected = basis.slot === slot
              const select = () => setBase(slot)

              return (
                <th key={slot} className={`${cell} align-bottom`}>
                  <div className="mb-2 break-all">{name}</div>
                  <Button
                    size="sm"
                    variant={selected ? 'primary' : 'secondary'}
                    aria-label={`${slot === 0 ? '착용 중' : formatNumber(slot)} 기준`}
                    aria-pressed={selected}
                    disabled={status !== null}
                    onClick={select}
                  >
                    {slot > 0 && `${formatNumber(slot)} `}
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
          {Object.keys(basis.equipment).map((label) => (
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
    </>
  )
}
