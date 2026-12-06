// 스킬 창 데이터는 사이트 빌드에 넣지 않고 따로 올리며, edge nginx가 웹과 운영 화면의 같은 origin /skilltab/ 아래에 내준다.
// 직업 파일과 그 안의 sprite 경로는 이 index 주소를 기준으로 푼다.
export const SKILL_WINDOW_INDEX_PATH = '/skilltab/skilltab.v3.json'

const BEFORE_ADVANCEMENT_GROWTYPE = 0

// 크리에이터, 다크나이트는 Neople이 각성을 자각1, 자각2로 불러 전직 이름으로 고를 수 없고, 배치 블록도 하나뿐이다.
// 묶음의 growtype 1은 배울 수 없다고 본 슬롯을 뺐지만 실제 캐릭터가 그 스킬을 배우므로(2026-11-06 운영 응답 대조),
// 두 직업은 전직 상태와 관계없이 growtype 0 배치를 쓴다.
const SINGLE_TREE_JOB_NAMES: ReadonlySet<string> = new Set(['크리에이터', '다크나이트'])

export type SkillWindowAdvancementKey = Readonly<{
  growtype: number
  name: string
  awakeningNames: readonly string[]
}>

export function skillWindowAdvancementOf<Advancement extends SkillWindowAdvancementKey>(
  jobName: string,
  advancements: readonly Advancement[],
  jobGrowName: string
): Advancement | undefined {
  if (SINGLE_TREE_JOB_NAMES.has(jobName)) {
    return advancements.find(({ growtype }) => growtype === BEFORE_ADVANCEMENT_GROWTYPE)
  }

  return advancements.find(
    ({ growtype, name, awakeningNames }) =>
      growtype !== BEFORE_ADVANCEMENT_GROWTYPE &&
      (name === jobGrowName || awakeningNames.includes(jobGrowName))
  )
}

// 두 직업의 growtype 0 기본 레벨은 각성 전 단계 값이라, 115레벨 진각성 캐릭터의 SP를 맞추려면 찍기 규칙은
// 최종 각성 전직(growtype 0이 아닌 쪽)의 기본 레벨과 습득 상한을 쓴다.
export function skillLevelingAdvancementOf<Advancement extends SkillWindowAdvancementKey>(
  jobName: string,
  advancements: readonly Advancement[],
  jobGrowName: string
): Advancement | undefined {
  if (SINGLE_TREE_JOB_NAMES.has(jobName)) {
    return advancements.find(({ growtype }) => growtype !== BEFORE_ADVANCEMENT_GROWTYPE)
  }

  return skillWindowAdvancementOf(jobName, advancements, jobGrowName)
}
