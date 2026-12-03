import patchHiddenSkills from './patch-hidden-skills.json' with { type: 'json' }

// 2026-12-03 밸런스 패치의 전후로 채택률을 저장한 날짜다(#2285). 패치 후 날짜의 값은 worker가 매시 새로 계산해 바꾼다.
export const PATCH_SKILL_DATES = { before: '2026-12-02', after: '2026-12-03' } as const

// 저장소 소유자가 #2290 시안에서 표에 넣지 않기로 정한 행이다. 운영 화면에서도 노출을 고를 수 없다.
export const PATCH_SKILL_CHAIN_NAME = '스킬 체인'

// 패시브, 버프와 공격력이 없는 액티브는 표에 넣지 않는다(저장소 소유자 결정 2026-12-04).
// 직업별 이름은 scripts/generate-patch-hidden-skills.mjs가 패치 전후 Neople 스킬 상세에서 만든다.
const DEFAULT_HIDDEN_SKILL_NAMES: Readonly<Record<string, readonly string[]>> = patchHiddenSkills

export type PatchSkillVisibility = Readonly<{
  hidden: readonly string[]
  shown: readonly string[]
}>

export const NO_PATCH_SKILL_VISIBILITY: PatchSkillVisibility = { hidden: [], shown: [] }

export function defaultHiddenPatchSkillsOf(jobId: string): ReadonlySet<string> {
  const names = DEFAULT_HIDDEN_SKILL_NAMES[jobId] ?? []

  return new Set(names)
}

// 운영 화면에서 고른 노출이 기본 숨김보다 앞선다(저장소 소유자 요청 2026-12-04).
export function patchHiddenSkillsOf(
  jobId: string,
  { hidden, shown }: PatchSkillVisibility
): ReadonlySet<string> {
  const names = new Set([...defaultHiddenPatchSkillsOf(jobId), ...hidden])
  const shownNames = new Set(shown)

  return new Set([PATCH_SKILL_CHAIN_NAME, ...[...names].filter((name) => !shownNames.has(name))])
}

export type SkillLevelCounts = readonly (readonly [level: number, count: number])[]

// 선행으로 낮게만 찍은 스킬은 채택으로 보지 않는다. 표본에서 가장 높게 찍힌 레벨의 절반 이상을 찍은 캐릭터만 센다
// (저장소 소유자 결정 2026-12-03).
export function adoptedCountOf(levels: SkillLevelCounts): number {
  const highestLevel = Math.max(0, ...levels.map(([level]) => level))

  return levels
    .filter(([level]) => level * 2 >= highestLevel)
    .reduce((sum, [, levelCount]) => sum + levelCount, 0)
}
