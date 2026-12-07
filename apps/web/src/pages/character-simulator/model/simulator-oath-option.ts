import { oathSetOptionOf, selectableOathSetOptions } from '@dfragon/lib/oath-set-options'
import { setGradeOf } from '@dfragon/lib/set-points'
import type { SimulatorChanges, SimulatorRow } from './simulator-draft'
import type { SimulatorOath } from './simulator-oath'
import { simulatedSetPointsOf } from './simulator-set-points'

/** original은 고르지 않았을 때 API가 쓰는 선택지이고, value는 지금 선택된 선택지다. */
export type SimulatorOathOption = Readonly<{
  options: readonly string[]
  original: string
  value: string
}>

/** 장비 세트와 서약 세트가 달라 고를 것이 없거나 서약 세트 효과가 없으면 null이다. rows와 oath는 고른 세트로 옮긴 줄과 서약이다. */
export function simulatorOathOptionOf(
  rows: readonly SimulatorRow[],
  oath: SimulatorOath,
  changes: SimulatorChanges
): SimulatorOathOption | null {
  const points = simulatedSetPointsOf(rows, oath, changes)

  if (points.oath === null || setGradeOf(points.oath.point) === null) {
    return null
  }

  const oathSetId = Number(points.oath.setKey)
  const equipmentSetId = points.equipment?.setKey ?? null
  const options = selectableOathSetOptions(oathSetId, equipmentSetId)
  const original = oathSetOptionOf(oathSetId, equipmentSetId, [oath.option])

  if (options.length <= 1 || original === null) {
    return null
  }

  const chosen = changes.oathSetOption
  const value = chosen !== null && options.includes(chosen) ? chosen : original

  return { options, original, value }
}

export function oathSetOptionChangeOf(
  oathOption: SimulatorOathOption | null,
  option: string | null
): string | null {
  if (option === null || oathOption === null || option === oathOption.original) {
    return null
  }

  if (!oathOption.options.includes(option)) {
    return null
  }

  return option
}
