import type { SkillIconImage, SkillWindow } from '#entities/catalog'
import { adoptedCountOf, SKILL_STATS_MIN_SAMPLE, type SkillStats } from '#entities/ranking'
import { type PointChange, pointChangeOf, type Trend } from '#shared/lib/point-change'
import patchHiddenSkills from './patch-hidden-skills.json'
import { shareOf } from './set-stats-bars'
import { isEnhancedEnough, mostPickedLevel } from './skill-stats-board'

// 2026-12-03 밸런스 패치의 전후로 채택률을 저장한 날짜다(#2285). 패치 후 날짜의 값은 worker가 매시 새로 계산해 바꾼다.
export const SKILL_PATCH_DATES = { before: '2026-12-02', after: '2026-12-03' } as const

// 저장소 소유자가 #2290 시안에서 표에 넣지 않기로 정한 행이다.
const SKILL_CHAIN_NAME = '스킬 체인'

// 패시브, 자버프와 공격력이 없는 액티브는 표에 넣지 않는다(저장소 소유자 결정 2026-12-03).
// 직업별 이름은 scripts/generate-patch-hidden-skills.mjs가 패치 전후 Neople 스킬 상세에서 만든다.
const HIDDEN_SKILL_NAMES: Readonly<Record<string, readonly string[]>> = patchHiddenSkills

// 전직마다 저장소 소유자가 따로 빼라고 한 스킬이다. 같은 jobGrowId가 다른 직업에도 있어 jobId와 함께 키로 쓴다.
const GROW_HIDDEN_SKILL_NAMES: Readonly<Record<string, readonly string[]>> = {
  // 귀검사(남) 소울브링어: 고어 크로스(저장소 소유자 요청 2026-12-04)
  '41f1cdc2ff58bb5fdc287be0db2a8df3/618326026de1a1f1cfba5dbd0b8396e7': ['고어 크로스'],
  // 다크나이트: 광검 사용 가능(저장소 소유자 요청 2026-12-04)
  '17e417b31686389eebff6d754c3401ea/0a49d9c8b5e1358efff324e5cb11d41e': ['광검 사용 가능'],
  // 제국기사 브레이커(저장소 소유자 요청 2026-12-04)
  '8d4d2001cdb357e41633c234eb7501b5/37495b941da3b1661bc900e68ef3b2c6': [
    '와이드 클리브',
    '앵커 킥',
    '캐넌 킥',
    '포인트 쓰러스트',
    '퀵 바이섹션',
    '러프 보딩',
    '선체 파괴'
  ],
  // 거너(남) 메카닉(저장소 소유자 요청 2026-12-04)
  'afdf3b989339de478e85b614d274d1ef/6d459bc74ba73ee4fe5cdc4655400193': ['가죽 갑옷 마스터리'],
  // 격투가(여) 넨마스터(저장소 소유자 요청 2026-12-04)
  'a7a059ebe9e6054c0644b40ef316d6e9/37495b941da3b1661bc900e68ef3b2c6': ['경갑 마스터리'],
  // 격투가(남) 스트리트파이터(저장소 소유자 요청 2026-12-04)
  'ca0f0e0e9e1d55b5f9955b03d9dd213c/6d459bc74ba73ee4fe5cdc4655400193': ['자동 장전'],
  // 귀검사(여) 소드마스터(저장소 소유자 요청 2026-12-04)
  '1645c45aabb008c98406b3a16447040d/37495b941da3b1661bc900e68ef3b2c6': ['속성변환'],
  // 아처 트래블러(저장소 소유자 요청 2026-12-04)
  'b9cb48777665de22c006fabaf9a560b3/618326026de1a1f1cfba5dbd0b8396e7': [
    '라이징 문설트',
    '아크로바틱 레이드',
    '풀 스윙',
    '미스트 버스트'
  ],
  // 아처 뮤즈(저장소 소유자 요청 2026-12-04)
  'b9cb48777665de22c006fabaf9a560b3/37495b941da3b1661bc900e68ef3b2c6': [
    '라이징 문설트',
    '액티브 이퀄라이저',
    '손 풀기',
    '풀 스윙'
  ],
  // 아처 헌터(저장소 소유자 요청 2026-12-04)
  'b9cb48777665de22c006fabaf9a560b3/6d459bc74ba73ee4fe5cdc4655400193': [
    '밤 슈터',
    '래피드샷',
    '팔케 : 퀵 페킹',
    '스프링클러',
    '풀 스윙'
  ],
  // 아처 비질란테(저장소 소유자 요청 2026-12-04)
  'b9cb48777665de22c006fabaf9a560b3/c9b492038ee3ca8d27d7004cf58d59f3': [
    '풀 스윙',
    '사냥꾼의 인사법',
    '라이징 문설트',
    '커팅 섀도우',
    '발톱 문신'
  ],
  // 아처 키메라(저장소 소유자 요청 2026-12-04)
  'b9cb48777665de22c006fabaf9a560b3/92da05ec93fb43406e193ffb9a2a629b': [
    '라이징 문설트',
    '풀 스윙',
    '씨',
    '오소독스'
  ],
  // 총검사 히트맨(저장소 소유자 요청 2026-12-04)
  '986c2b3d72ee0e4a0b7fcfbe786d4e02/37495b941da3b1661bc900e68ef3b2c6': ['서프라이즈 컷'],
  // 총검사 트러블 슈터(저장소 소유자 요청 2026-12-04)
  '986c2b3d72ee0e4a0b7fcfbe786d4e02/6d459bc74ba73ee4fe5cdc4655400193': ['브레이크 샷'],
  // 총검사 스페셜리스트(저장소 소유자 요청 2026-12-04)
  '986c2b3d72ee0e4a0b7fcfbe786d4e02/c9b492038ee3ca8d27d7004cf58d59f3': ['로테이션 웨이브'],
  // 마창사 뱅가드(저장소 소유자 요청 2026-12-04)
  '3deb7be5f01953ac8b1ecaa1e25e0420/37495b941da3b1661bc900e68ef3b2c6': ['헤드온 챠지'],
  // 마창사 드래고니안 랜서(저장소 소유자 요청 2026-12-04)
  '3deb7be5f01953ac8b1ecaa1e25e0420/6d459bc74ba73ee4fe5cdc4655400193': ['두더지 사냥'],
  // 나이트 팔라딘(저장소 소유자 요청 2026-12-04)
  '0ee8fa5dc525c1a1f23fc6911e921e4a/6d459bc74ba73ee4fe5cdc4655400193': [
    '실드 브레이크',
    '퓨리파잉'
  ],
  // 나이트 드래곤나이트(저장소 소유자 요청 2026-12-04)
  '0ee8fa5dc525c1a1f23fc6911e921e4a/c9b492038ee3ca8d27d7004cf58d59f3': ['블릿츠 스트라이크'],
  // 도적 로그(저장소 소유자 요청 2026-12-04)
  'ddc49e9ad1ff72a00b53c6cff5b1e920/37495b941da3b1661bc900e68ef3b2c6': [
    '밴디트컷',
    '소드 댄스',
    '더블 피어스'
  ],
  // 도적 사령술사(저장소 소유자 요청 2026-12-04)
  'ddc49e9ad1ff72a00b53c6cff5b1e920/618326026de1a1f1cfba5dbd0b8396e7': ['좀비 강령'],
  // 도적 섀도우댄서(저장소 소유자 요청 2026-12-04)
  'ddc49e9ad1ff72a00b53c6cff5b1e920/c9b492038ee3ca8d27d7004cf58d59f3': ['넥 디바이더', '홀드업!'],
  // 프리스트(여) 이단심판관(저장소 소유자 요청 2026-12-04)
  '0c1b401bb09241570d364420b3ba3fd7/618326026de1a1f1cfba5dbd0b8396e7': [
    '징벌의 일격',
    '플레게의 화염병'
  ],
  // 프리스트(여) 미스트리스(저장소 소유자 요청 2026-12-04)
  '0c1b401bb09241570d364420b3ba3fd7/c9b492038ee3ca8d27d7004cf58d59f3': ['듀얼 슬래쉬'],
  // 프리스트(여) 인파이터(저장소 소유자 요청 2026-12-04)
  '0c1b401bb09241570d364420b3ba3fd7/92da05ec93fb43406e193ffb9a2a629b': [
    '더킹 스텝',
    '스크류 스트레이트',
    '그랩 블로우'
  ],
  // 프리스트(남) 인파이터(저장소 소유자 요청 2026-12-04)
  'f6a4ad30555b99b499c07835f87ce522/618326026de1a1f1cfba5dbd0b8396e7': [
    '더킹 어퍼',
    '디바인 크러시'
  ],
  // 프리스트(남) 어벤저(저장소 소유자 요청 2026-12-04)
  'f6a4ad30555b99b499c07835f87ce522/c9b492038ee3ca8d27d7004cf58d59f3': ['데스 사이드'],
  // 마법사(여) 엘레멘탈마스터(저장소 소유자 요청 2026-12-04)
  '3909d0b188e9c95311399f776e331da5/37495b941da3b1661bc900e68ef3b2c6': [
    '보이드',
    '플레임 스트라이크'
  ],
  // 마법사(여) 배틀메이지(저장소 소유자 요청 2026-12-04)
  '3909d0b188e9c95311399f776e331da5/6d459bc74ba73ee4fe5cdc4655400193': ['원무곤'],
  // 마법사(여) 마도학자(저장소 소유자 요청 2026-12-04)
  '3909d0b188e9c95311399f776e331da5/c9b492038ee3ca8d27d7004cf58d59f3': [
    '빗자루 스핀',
    '고출력 매직 미사일'
  ],
  // 마법사(여) 인챈트리스(저장소 소유자 요청 2026-12-04)
  '3909d0b188e9c95311399f776e331da5/92da05ec93fb43406e193ffb9a2a629b': [
    '매드매드 슬래쉬',
    '랜턴 파이어'
  ],
  // 마법사(남) 빙결사(저장소 소유자 요청 2026-12-04)
  'a5ccbaf5538981c6ef99b236c0a60b73/618326026de1a1f1cfba5dbd0b8396e7': ['설화연창']
}

export type SkillPatchRow = Readonly<{
  name: string
  icon: SkillIconImage | null
  requiredLevel: number | null
  before: number
  after: number
  change: PointChange
}>

// names는 늘 빼고, sharedNames(공용 스킬)는 두 날짜 모두 레벨 1로만 찍었을 때 뺀다(저장소 소유자 결정 2026-12-03).
export type PatchHiddenSkills = Readonly<{
  names: ReadonlySet<string>
  sharedNames: ReadonlySet<string>
}>

// 습득 레벨 50, 85의 각성기는 거의 모두 마스터해 변화가 없으므로 표에 넣지 않는다(저장소 소유자 결정 2026-12-03).
const MASTERED_REQUIRED_LEVELS: ReadonlySet<number | null> = new Set([50, 85])

export type UpgradeRateChange = Readonly<{ before: number; after: number; trend: Trend }>

export type SkillPatchUpgrade = Readonly<{
  name: string
  icon: SkillIconImage | null
  requiredLevel: number | null
  rates: readonly [UpgradeRateChange, UpgradeRateChange]
}>

export type SkillPatchBoard =
  | Readonly<{ status: 'no-after' }>
  | Readonly<{ status: 'few-samples' }>
  | Readonly<{
      status: 'rates'
      skills: readonly SkillPatchRow[]
      evolutions: readonly SkillPatchUpgrade[]
      enhancements: readonly SkillPatchUpgrade[]
    }>

type PlacedIcon = Readonly<{ icon: SkillIconImage; requiredLevel: number | null; order: number }>

type Upgrades = SkillStats['evolutions']

export function roundShare(share: number): number {
  return Math.round(share * 10) / 10
}

export function shownShare(count: number, total: number): number {
  return roundShare(shareOf(count, total))
}

function placedIconsOf(skillWindow: SkillWindow): ReadonlyMap<string, PlacedIcon> {
  const placed = skillWindow.icons.toSorted(
    (left, right) => left.row - right.row || left.col - right.col
  )

  return new Map(
    placed.map(({ name, icon, requiredLevel }, order) => [name, { icon, requiredLevel, order }])
  )
}

function learnedByNameOf(stats: SkillStats): ReadonlyMap<string, number> {
  return new Map(stats.skills.map(({ name, learned }) => [name, learned]))
}

export function patchHiddenSkillsOf(jobId: string, jobGrowId: string): ReadonlySet<string> {
  const jobNames = HIDDEN_SKILL_NAMES[jobId] ?? []
  const growNames = GROW_HIDDEN_SKILL_NAMES[`${jobId}/${jobGrowId}`] ?? []

  return new Set([SKILL_CHAIN_NAME, ...jobNames, ...growNames])
}

type Skill = SkillStats['skills'][number]

// 공용 스킬을 뺄지는 배운 캐릭터 전체의 최빈 레벨로 본다. 채택한 일부만 레벨을 올린 공용 스킬은 계속 뺀다.
function isLevelOneOnly(skills: readonly (Skill | undefined)[]): boolean {
  return skills.every((skill) => {
    const level = skill !== undefined ? mostPickedLevel(skill.levels) : null

    return level === null || level <= 1
  })
}

function skillRowsOf(
  before: SkillStats,
  after: SkillStats,
  icons: ReadonlyMap<string, PlacedIcon>,
  hidden: PatchHiddenSkills
): SkillPatchRow[] {
  const beforeByName = new Map(before.skills.map((skill) => [skill.name, skill]))
  const afterByName = new Map(after.skills.map((skill) => [skill.name, skill]))
  const names = [...new Set([...beforeByName.keys(), ...afterByName.keys()])]
    .filter((name) => !hidden.names.has(name))
    .filter(
      (name) =>
        !(
          hidden.sharedNames.has(name) &&
          isLevelOneOnly([beforeByName.get(name), afterByName.get(name)])
        )
    )

  const rows = names.map((name) => {
    const beforeSkill = beforeByName.get(name)
    const afterSkill = afterByName.get(name)
    const beforeAdopted = beforeSkill !== undefined ? adoptedCountOf(beforeSkill.levels) : 0
    const afterAdopted = afterSkill !== undefined ? adoptedCountOf(afterSkill.levels) : 0
    const beforeShare = shownShare(beforeAdopted, before.sampleSize)
    const afterShare = shownShare(afterAdopted, after.sampleSize)
    const change = pointChangeOf(afterShare - beforeShare)
    const placed = icons.get(name)
    const icon = placed?.icon ?? null
    const requiredLevel = placed?.requiredLevel ?? null

    return { name, icon, requiredLevel, before: beforeShare, after: afterShare, change }
  })

  return rows
    .filter(({ requiredLevel }) => !MASTERED_REQUIRED_LEVELS.has(requiredLevel))
    .toSorted(
      (left, right) =>
        right.change.points - left.change.points ||
        (right.requiredLevel ?? 0) - (left.requiredLevel ?? 0)
    )
}

export function rateChangeOf(beforeRate: number, afterRate: number): UpgradeRateChange {
  const { trend } = pointChangeOf(afterRate - beforeRate)

  return { before: beforeRate, after: afterRate, trend }
}

function upgradeRowsOf(
  before: Upgrades,
  after: Upgrades,
  learned: Readonly<{ before: ReadonlyMap<string, number>; after: ReadonlyMap<string, number> }>,
  icons: ReadonlyMap<string, PlacedIcon>
): SkillPatchUpgrade[] {
  const beforeByName = new Map(before.map((upgrade) => [upgrade.name, upgrade]))
  const afterByName = new Map(after.map((upgrade) => [upgrade.name, upgrade]))
  const names = new Set([...beforeByName.keys(), ...afterByName.keys()])

  const rows = [...names].map((name) => {
    const beforeUpgrade = beforeByName.get(name)
    const afterUpgrade = afterByName.get(name)
    const beforeLearned = learned.before.get(name) ?? 0
    const afterLearned = learned.after.get(name) ?? 0
    const rates = [
      rateChangeOf(
        shownShare(beforeUpgrade?.type1 ?? 0, beforeLearned),
        shownShare(afterUpgrade?.type1 ?? 0, afterLearned)
      ),
      rateChangeOf(
        shownShare(beforeUpgrade?.type2 ?? 0, beforeLearned),
        shownShare(afterUpgrade?.type2 ?? 0, afterLearned)
      )
    ] as const
    const placed = icons.get(name)
    const icon = placed?.icon ?? null
    const requiredLevel = placed?.requiredLevel ?? null
    const order = placed?.order ?? Number.POSITIVE_INFINITY

    return { row: { name, icon, requiredLevel, rates }, order }
  })

  return rows.toSorted((left, right) => left.order - right.order).map(({ row }) => row)
}

export function skillPatchBoardOf(
  before: SkillStats,
  after: SkillStats,
  skillWindow: SkillWindow,
  hidden: PatchHiddenSkills
): SkillPatchBoard {
  if (after.computedAt === null) {
    return { status: 'no-after' }
  }

  if (before.sampleSize < SKILL_STATS_MIN_SAMPLE || after.sampleSize < SKILL_STATS_MIN_SAMPLE) {
    return { status: 'few-samples' }
  }

  const icons = placedIconsOf(skillWindow)
  const learnedBefore = learnedByNameOf(before)
  const learnedAfter = learnedByNameOf(after)
  const learned = { before: learnedBefore, after: learnedAfter }
  const skills = skillRowsOf(before, after, icons, hidden)
  const evolutions = upgradeRowsOf(before.evolutions, after.evolutions, learned, icons)
  const enhancedNames = new Set(
    [
      ...before.enhancements.filter((upgrade) => isEnhancedEnough(upgrade, learned.before)),
      ...after.enhancements.filter((upgrade) => isEnhancedEnough(upgrade, learned.after))
    ].map(({ name }) => name)
  )
  const enhancements = upgradeRowsOf(
    before.enhancements.filter(({ name }) => enhancedNames.has(name)),
    after.enhancements.filter(({ name }) => enhancedNames.has(name)),
    learned,
    icons
  )

  return { status: 'rates', skills, evolutions, enhancements }
}
