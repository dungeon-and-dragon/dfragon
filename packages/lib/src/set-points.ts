// 장비 세트가 이 포인트에 모자라면 그만큼 서약 포인트에서 끌어온다(보정 포인트).
const MAIN_SET_TARGET = 2550

/** 묵언의 진의의 서약 포인트 선택지 하나가 서약 세트 포인트에 더하는 값이다. */
export const UPGRADE_OATH_POINT = 25

// 장비와 서약 세트가 같은 구간을 쓴다(운영 응답의 setPoint.min, 2026-11-26). 750점 미만은 세트 효과가 없다.
const SET_GRADES: readonly (readonly [number, string])[] = [
  [2550, '태초'],
  [2440, '에픽 Ⅴ'],
  [2355, '에픽 Ⅳ'],
  [2270, '에픽 Ⅲ'],
  [2185, '에픽 Ⅱ'],
  [2100, '에픽 Ⅰ'],
  [1990, '레전더리 Ⅴ'],
  [1905, '레전더리 Ⅳ'],
  [1820, '레전더리 Ⅲ'],
  [1735, '레전더리 Ⅱ'],
  [1650, '레전더리 Ⅰ'],
  [1540, '유니크 Ⅴ'],
  [1455, '유니크 Ⅳ'],
  [1370, '유니크 Ⅲ'],
  [1285, '유니크 Ⅱ'],
  [1200, '유니크 Ⅰ'],
  [1070, '레어 Ⅴ'],
  [990, '레어 Ⅳ'],
  [910, '레어 Ⅲ'],
  [830, '레어 Ⅱ'],
  [750, '레어 Ⅰ']
]

/** 세트를 모르는 아이템(목록 밖 서약 결정 등)은 setKey가 null이고, 그 포인트는 가장 큰 세트에 더한다. */
export type SetPointPart = Readonly<{ setKey: string | null; point: number }>

export type MainSetPoint = Readonly<{ setKey: string; point: number }>

export type CombinedSetPoints = Readonly<{
  equipment: MainSetPoint | null
  /** 세트를 아는 서약 아이템이 없으면 null이다. */
  oath: MainSetPoint | null
}>

export function setGradeOf(point: number): string | null {
  const grade = SET_GRADES.find(([min]) => point >= min)

  if (grade === undefined) {
    return null
  }

  return grade[1]
}

/** 세트별로 더해 가장 큰 세트를 고르고, 같으면 먼저 나온 세트다. 세트를 아는 아이템이 없으면 null이다. */
export function mainSetPointOf(parts: readonly SetPointPart[]): MainSetPoint | null {
  const keyed = new Map<string, number>()
  let unkeyed = 0

  for (const { setKey, point } of parts) {
    if (setKey === null) {
      unkeyed += point
    } else {
      keyed.set(setKey, (keyed.get(setKey) ?? 0) + point)
    }
  }

  let main: MainSetPoint | null = null

  for (const [setKey, point] of keyed) {
    if (main === null || point > main.point) {
      main = { setKey, point }
    }
  }

  if (main === null) {
    return null
  }

  const point = main.point + unkeyed

  return { setKey: main.setKey, point }
}

/** 장비 세트가 태초에 모자란 만큼 서약 포인트를 옮기고, 진의의 서약 포인트는 옮긴 뒤 서약 세트에 더한다. */
export function combinedSetPointsOf(
  equipmentParts: readonly SetPointPart[],
  oathParts: readonly SetPointPart[],
  upgradePoint: number
): CombinedSetPoints {
  const equipmentMain = mainSetPointOf(equipmentParts)
  const oathMain = mainSetPointOf(oathParts)
  const oathRaw = oathMain?.point ?? 0
  const deficit = Math.max(0, MAIN_SET_TARGET - (equipmentMain?.point ?? 0))
  const transfer = Math.min(oathRaw, deficit)
  let equipment: MainSetPoint | null = null
  let oath: MainSetPoint | null = null

  if (equipmentMain !== null) {
    const point = equipmentMain.point + transfer
    equipment = { setKey: equipmentMain.setKey, point }
  }

  if (oathMain !== null && oathRaw > 0) {
    const point = oathRaw - transfer + upgradePoint
    oath = { setKey: oathMain.setKey, point }
  }

  return { equipment, oath }
}
