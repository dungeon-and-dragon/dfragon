import { oathSetOptionOf, selectableOathSetOptions } from '@dfragon/lib/oath-set-options'
import { type MainSetPoint, setGradeOf } from '@dfragon/lib/set-points'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { CharacterPayload } from '@dfragon/server-core/domain/character-detail/index.js'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { appliedSimulation, type OathUpgrade, records } from '#domain/equipment-simulation/index.js'

function setItemInfoOf(
  worn: readonly CharacterPayload[],
  main: MainSetPoint | null
): CharacterPayload[] {
  const grade = main !== null ? setGradeOf(main.point) : null

  if (main === null || grade === null) {
    return []
  }

  const kept = worn.find((info) => info.setItemId === main.setKey) ?? { setItemId: main.setKey }

  return [{ ...kept, setItemRarityName: grade }]
}

function oathSetInfoOf(
  worn: unknown,
  main: MainSetPoint | null,
  equipmentSetId: string | null,
  oathSetOption: string | null
): CharacterPayload | undefined {
  const grade = main !== null ? setGradeOf(main.point) : null

  if (main === null || grade === null) {
    return undefined
  }

  const setId = Number(main.setKey)
  const kept = isRecord(worn) && worn.setId === setId ? worn : { setId }
  const setOptionName = oathSetOptionOf(setId, equipmentSetId, [oathSetOption, kept.setOptionName])

  return { ...kept, setOptionName, setRarityName: grade }
}

function withOathSetOption(
  character: ScoreEngineInput,
  oathSetOption: string | null
): ScoreEngineInput {
  const { oath } = character.oath

  if (oathSetOption === null || !isRecord(oath) || !isRecord(oath.setInfo)) {
    return character
  }

  const { setInfo } = oath
  const oathSetId = Number(setInfo.setId)
  const selectable = records(character.equipment.setItemInfo).some(({ setItemId }) =>
    selectableOathSetOptions(oathSetId, String(setItemId)).includes(oathSetOption)
  )

  if (!selectable) {
    return character
  }

  const changed = { ...oath, setInfo: { ...setInfo, setOptionName: oathSetOption } }

  return { ...character, oath: { ...character.oath, oath: changed } }
}

function oathInfoOf(info: unknown, upgrade: OathUpgrade | undefined): unknown {
  if (!isRecord(info) || upgrade === undefined) {
    return info
  }

  const options = upgrade.map(({ option }) => ({ optionName: option }))

  return { ...info, oathUpgrade: { options } }
}

/**
 * 엔진에 넘기던 `simulation`을 Neople 응답에 그대로 적용한 캐릭터를 만든다. 장비 세트와 서약 세트의 등급은 바꾼 장비와 서약으로
 * 시뮬레이터와 같은 세트 포인트 규칙으로 다시 정한다. 서약 세트 선택지는 고른 것, 착용한 것, 가운데 선택지 순서로 바꾼 세트에서
 * 고를 수 있는 것을 쓴다. Neople 응답에 적용하는 규칙을 확인하지 않은 버프 강화 레벨, 스위칭 장비 수를 바꾸면 null이다.
 */
export function simulatedCharacter(
  input: ScoreEngineInput,
  oathSetOption: string | null
): ScoreEngineInput | null {
  const { simulation = { equipment: [] }, ...worn } = input
  const wornOath = worn.oath.oath

  if (simulation.buff?.level !== undefined || simulation.buff?.switchingEquipment !== undefined) {
    return null
  }

  const applied = appliedSimulation(worn, simulation)
  const { avatar, creature, buffAvatar } = applied
  const character = { ...worn, avatar, creature, buff_equip_avatar: buffAvatar }
  // 응답에 서약 세트가 없는 캐릭터는 선택지만 골라도 세트 포인트로 서약 세트를 정해야 선택지를 넣을 수 있다.
  const missesOathSet = isRecord(wornOath) && !isRecord(wornOath.setInfo)
  const changesSets =
    simulation.equipment.length > 0 ||
    simulation.oath !== undefined ||
    (oathSetOption !== null && missesOathSet)

  if (!changesSets) {
    return withOathSetOption(character, oathSetOption)
  }

  const points = applied.setPoints
  const setItemInfo = setItemInfoOf(records(worn.equipment.setItemInfo), points.equipment)
  const equipment = { ...worn.equipment, equipment: applied.equipment, setItemInfo }
  const equipmentSetId = points.equipment?.setKey ?? null
  const setInfo = oathSetInfoOf(applied.oath.setInfo, points.oath, equipmentSetId, oathSetOption)
  const hasOath = isRecord(wornOath) || simulation.oath !== undefined
  const info = oathInfoOf(applied.oath.info, simulation.oath?.upgrade)
  const oath = hasOath ? { ...worn.oath, oath: { ...applied.oath, info, setInfo } } : worn.oath

  return { ...character, equipment, oath }
}
