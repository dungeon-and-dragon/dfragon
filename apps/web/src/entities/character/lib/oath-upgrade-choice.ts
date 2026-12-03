export type OathUpgradeChoice =
  | 'finalDamage'
  | 'cooldown'
  | 'oathPoint'
  | 'speed'
  | 'range'
  | 'defense'

// 진의 선택지 이름은 게임 원천(oathSystemScript [oath reinforce])에서 단계마다 세 개다.
// 1~4단계는 최종 데미지, 스킬 쿨타임 감소, 서약 포인트, 5~9단계는 모든 속도, 스킬 범위, 받는 피해 감소 순이다.
const UPGRADE_CHOICES: Readonly<Record<string, OathUpgradeChoice>> = {
  '강인한 통찰': 'finalDamage',
  '고요한 호흡': 'cooldown',
  '깨어난 서약': 'oathPoint',
  '포용의 권능': 'finalDamage',
  '자애의 마음': 'cooldown',
  '자비의 맹세': 'oathPoint',
  '심연의 고동': 'finalDamage',
  '내면의 조율': 'cooldown',
  '영혼의 계약': 'oathPoint',
  '신념의 대가': 'finalDamage',
  '경계의 인내': 'cooldown',
  '구원의 언약': 'oathPoint',
  '이어진 걸음': 'speed',
  '숭고한 동행': 'range',
  '결의의 공명': 'defense',
  '영원의 궤적': 'speed',
  '불변의 약속': 'range',
  '본질의 선언': 'defense',
  '만물의 흐름': 'speed',
  '바래온 구원': 'range',
  '자각의 파동': 'defense',
  '순례자의 길': 'speed',
  '맞잡은 구원': 'range',
  '남겨진 온기': 'defense',
  '진리 도달': 'speed',
  '완성된 의지': 'range',
  '만개하는 빛': 'defense'
}

export const OATH_UPGRADE_CHOICE_LABELS: Readonly<Record<OathUpgradeChoice, string>> = {
  finalDamage: '최종 데미지',
  cooldown: '쿨타임 감소',
  oathPoint: '서약 포인트',
  speed: '이동속도',
  range: '범위',
  defense: '방어력'
}

export function oathUpgradeChoiceOf(optionName: string): OathUpgradeChoice | null {
  const choice = UPGRADE_CHOICES[optionName]

  if (choice === undefined) {
    return null
  }

  return choice
}
