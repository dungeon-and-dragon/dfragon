export type CharacterFaceWindow = Readonly<{ x: number; y: number; width: number; height: number }>

export const PORTRAIT_CANVAS_WIDTH = 200
export const HUD_FACE_SIZE = 26

export type PortraitAnchor = Readonly<{ x: number; y: number }>

/**
 * 네오플 이미지는 200×230 캔버스에 캐릭터 발 위치가 고정이라 얼굴 높이는 기본
 * 체형에 따라 정해진다. 직업마다 실제 HUD 캡처 한 건을 그 캐릭터 이미지에 맞춰 잰 값이며 ±2px 오차가 있다.
 */
const PORTRAIT_ANCHORS: Readonly<Record<string, PortraitAnchor>> = {
  '거너(남)': { x: 85, y: 61 },
  '프리스트(남)': { x: 86, y: 66 },
  총검사: { x: 86, y: 70 },
  '거너(여)': { x: 83, y: 73 },
  마창사: { x: 81, y: 75 },
  '격투가(남)': { x: 89, y: 76 },
  도적: { x: 86, y: 77 },
  '귀검사(남)': { x: 84, y: 78 },
  '귀검사(여)': { x: 88, y: 87 },
  '프리스트(여)': { x: 84, y: 88 },
  '격투가(여)': { x: 88, y: 94 },
  '마법사(남)': { x: 83, y: 96 },
  아처: { x: 78, y: 98 },
  나이트: { x: 84, y: 101 },
  '마법사(여)': { x: 85, y: 108 }
}

export function portraitAnchorOf(jobName: string | null): PortraitAnchor | null {
  if (jobName === null || !Object.hasOwn(PORTRAIT_ANCHORS, jobName)) {
    return null
  }

  return PORTRAIT_ANCHORS[jobName]
}

const MOBILE_FACE_SIZE = 40
const FACE_MARGIN = (MOBILE_FACE_SIZE - HUD_FACE_SIZE) / 2

export function mobilePortraitWindow(jobName: string | null): CharacterFaceWindow | null {
  const anchor = mobilePortraitAnchor(jobName)
  if (anchor === null) {
    return null
  }

  return {
    x: anchor.x - FACE_MARGIN,
    y: anchor.y - FACE_MARGIN,
    width: MOBILE_FACE_SIZE,
    height: MOBILE_FACE_SIZE
  }
}

function mobilePortraitAnchor(jobName: string | null): PortraitAnchor | null {
  switch (jobName) {
    case '크리에이터':
      return portraitAnchorOf('마법사(여)')
    case '다크나이트':
      return portraitAnchorOf('귀검사(남)')
    case '제국기사':
      return { x: 87, y: 93 }
    default:
      return portraitAnchorOf(jobName)
  }
}
