import { skillWindowAdvancementOf } from '@dfragon/lib/skill-window'
import { z } from 'zod'
import type { CharacterDetailView } from '#entities/character/@x/catalog'
import { type GameTextLines, gameTextSchema } from './game-text'

const evolutionBranchSchema = z.object({
  name: z.string(),
  basicExplain: gameTextSchema,
  explain: gameTextSchema
})
const enhancementBranchSchema = z.object({ explain: gameTextSchema })

const skillSchema = z.object({
  // 게임 데이터의 이름 끝에 공백이 붙은 스킬이 있어(마창사의 `어비셜 인베이더 `) API의 스킬 이름과 이어지도록 뗀다.
  name: z.string().trim(),
  kind: z.enum(['active', 'passive']),
  requiredLevel: z.number().int().nullable(),
  maxLevel: z.number().int(),
  sp: z.array(z.number().int().nonnegative()).nonempty().optional(),
  fixedLevel: z.literal(true).optional(),
  prerequisites: z
    .array(z.object({ skillId: z.number().int(), level: z.number().int().positive() }))
    .optional(),
  linkedSource: z.number().int().optional(),
  exclusiveWith: z.array(z.number().int()).optional(),
  icon: z.object({ x: z.number().int(), y: z.number().int() }),
  stage: z.boolean(),
  evolution: z.tuple([evolutionBranchSchema, evolutionBranchSchema]).optional(),
  enhancement: z.object({ 1: enhancementBranchSchema, 2: enhancementBranchSchema }).optional()
})

const markPairSchema = z.tuple([z.string(), z.string()])
const marksSchema = z.object({ evolution: markPairSchema, enhancement: markPairSchema })

const slotSchema = z.object({
  skillId: z.number().int(),
  col: z.number(),
  row: z.number(),
  nextSkills: z.array(z.number().int())
})

const advancementSchema = z.object({
  growtype: z.number().int(),
  name: z.string(),
  awakeningNames: z.array(z.string()),
  slots: z.array(slotSchema),
  enhancementSkillIds: z.array(z.number().int()).optional(),
  baseLevels: z.record(z.string(), z.number().int().nonnegative()).optional(),
  levelCaps: z.record(z.string(), z.number().int().nonnegative()).optional()
})

export const skillWindowIndexSchema = z.object({
  version: z.string(),
  marks: marksSchema,
  jobs: z.array(z.object({ jobId: z.string(), jobName: z.string(), file: z.string() })),
  totalSp: z.number().int().positive().optional()
})

export const skillWindowJobSchema = z.object({
  jobId: z.string(),
  jobName: z.string(),
  sprite: z.string(),
  advancements: z.array(advancementSchema),
  skills: z.record(z.string(), skillSchema)
})

export type SkillWindowIndex = z.infer<typeof skillWindowIndexSchema>
export type SkillWindowJob = z.infer<typeof skillWindowJobSchema>
export type CatalogAdvancement = SkillWindowJob['advancements'][number]
type CatalogSkill = SkillWindowJob['skills'][string]

export type SkillMarks = z.infer<typeof marksSchema>

// 옛 묶음에는 115레벨 총 SP가 없다.
export type SkillWindowCatalog = Readonly<{
  marks: SkillMarks
  job: SkillWindowJob
  totalSp?: number
}>

export type SkillStyle = NonNullable<NonNullable<CharacterDetailView['skillStyle']>['style']>
export type LearnedSkill = SkillStyle['active'][number]

export type UpgradeType = 1 | 2

export const EVOLUTION_NUMERALS: Readonly<Record<UpgradeType, string>> = { 1: 'Ⅰ', 2: 'Ⅱ' }

export type SkillIconImage = Readonly<{ sprite: string; x: number; y: number }>

export type SkillWindowIcon = Readonly<{
  skillId: number
  name: string
  kind: CatalogSkill['kind']
  icon: SkillIconImage
  col: number
  row: number
  requiredLevel: number | null
  learned: boolean | null
  level: number | null
  maxLevel: number
  evolution: UpgradeType | null
  enhancement: UpgradeType | null
  evolutionNames: readonly [string, string] | null
  enhanceable: boolean
}>

export type SkillWindowRow = Readonly<{ row: number; requiredLevel: number | null }>

export type SkillWindow = Readonly<{
  rows: readonly SkillWindowRow[]
  icons: readonly SkillWindowIcon[]
  marks: SkillMarks
}>

function mostCommonLevel(levels: readonly number[]): number | null {
  const counts = new Map<number, number>()
  for (const level of levels) {
    counts.set(level, (counts.get(level) ?? 0) + 1)
  }
  let picked: number | null = null
  let pickedCount = 0
  for (const [level, count] of counts) {
    if (count > pickedCount || (count === pickedCount && picked !== null && level < picked)) {
      picked = level
      pickedCount = count
    }
  }

  return picked
}

// 같은 줄에 습득 레벨이 다른 스킬이 섞이기도 한다(48과 50, 70과 75). 줄 헤더에는 그 줄에 가장 많은 습득 레벨을 쓴다.
function rowsOf(icons: readonly SkillWindowIcon[]): SkillWindowRow[] {
  const levelsByRow = new Map<number, number[]>()
  for (const { row, requiredLevel } of icons) {
    const levels = levelsByRow.get(Math.floor(row)) ?? []
    if (requiredLevel !== null) {
      levels.push(requiredLevel)
    }
    levelsByRow.set(Math.floor(row), levels)
  }
  const lastRow = Math.max(...levelsByRow.keys())

  return Array.from({ length: lastRow + 1 }, (_, row) => {
    const requiredLevel = mostCommonLevel(levelsByRow.get(row) ?? [])

    return { row, requiredLevel }
  })
}

type CellCandidate = Readonly<{ icon: SkillWindowIcon; stage: boolean }>

// 같은 칸에 스킬이 둘 놓인 곳은 한쪽이 여러 직업에 같은 이름으로 있는 단계 스킬(찰나의 깨달음, 각성의 실마리 등)이고,
// 캐릭터는 眞 각성 전에 단계 스킬을, 뒤에 그 전직의 스킬을 배운다. 배운 스킬을 먼저 두고, 둘 다 배우지 않았으면 단계
// 스킬이 아닌 쪽(그 전직의 스킬)을 둔다.
function pickInCell(candidates: readonly [CellCandidate, ...CellCandidate[]]): SkillWindowIcon {
  return candidates.reduce((picked, candidate) => {
    if (candidate.icon.learned && !picked.icon.learned) {
      return candidate
    }

    if (picked.icon.learned && !candidate.icon.learned) {
      return picked
    }

    if (picked.stage && !candidate.stage) {
      return candidate
    }

    return picked
  }).icon
}

export type SkillCharacter = Readonly<{ jobGrowName: string | null }>

type SkillTree = Readonly<{ job: SkillWindowJob; advancement: CatalogAdvancement }>

function skillTreeOf({ job }: SkillWindowCatalog, character: SkillCharacter): SkillTree | null {
  if (character.jobGrowName == null) {
    return null
  }

  const advancement = skillWindowAdvancementOf(job.jobName, job.advancements, character.jobGrowName)

  if (advancement === undefined || advancement.slots.length === 0) {
    return null
  }

  return { job, advancement }
}

function upgradeTypeOf(type: number | null): UpgradeType | null {
  if (type === 1 || type === 2) {
    return type
  }

  return null
}

// 개화, 강화의 skillId는 API의 32자리 ID라 배운 스킬에서 이름을 찾아, 스킬 창 데이터와 이름으로 잇는다.
function pickedTypesByName(
  style: SkillStyle,
  kind: 'evolution' | 'enhancement'
): Map<string | null, UpgradeType> {
  const nameById = new Map(
    [...style.active, ...style.passive].map((skill) => [skill.skillId, skill.name])
  )
  const picked = new Map<string | null, UpgradeType>()
  for (const { skillId, type } of style[kind]) {
    const upgradeType = upgradeTypeOf(type)
    const name = nameById.get(skillId)
    if (upgradeType !== null && name !== undefined) {
      picked.set(name, upgradeType)
    }
  }

  return picked
}

function learnedLevelsByName(style: SkillStyle): Map<string | null, number | null> {
  return new Map([...style.active, ...style.passive].map((skill) => [skill.name, skill.level]))
}

function evolutionNamesOf({ evolution }: CatalogSkill): readonly [string, string] | null {
  if (evolution === undefined) {
    return null
  }
  const [first, second] = evolution

  return [first.name, second.name]
}

// null인 스킬은 배우지 않은 스킬로 흐리게 그린다.
export type SkillWindowPick = Readonly<{
  level: number | null
  evolution: UpgradeType | null
  enhancement: UpgradeType | null
}>

export function skillWindowByPicks(
  catalog: SkillWindowCatalog,
  character: SkillCharacter,
  pickOf: (skillName: string) => SkillWindowPick | null,
  includeSkill?: (skillName: string) => boolean
): SkillWindow | null {
  const tree = skillTreeOf(catalog, character)
  if (tree === null) {
    return null
  }

  return skillWindowForAdvancement(catalog, tree.advancement, pickOf, includeSkill)
}

// pickOf가 null이면 미습득이고 undefined이면 습득 여부를 알 수 없다.
export function skillWindowForAdvancement(
  catalog: SkillWindowCatalog,
  advancement: CatalogAdvancement,
  pickOf: (skillName: string, skillId: number) => SkillWindowPick | null | undefined,
  includeSkill?: (skillName: string) => boolean
): SkillWindow {
  const { job } = catalog
  const cells = new Map<string, [CellCandidate, ...CellCandidate[]]>()
  for (const { skillId, col, row } of advancement.slots) {
    const skill = job.skills[skillId]
    if (skill === undefined || includeSkill?.(skill.name) === false) {
      continue
    }
    const pick = pickOf(skill.name, skillId)
    const icon: SkillWindowIcon = {
      skillId,
      name: skill.name,
      kind: skill.kind,
      icon: { sprite: job.sprite, ...skill.icon },
      col,
      row,
      requiredLevel: skill.requiredLevel,
      learned: pick !== undefined ? pick !== null : null,
      level: pick?.level ?? null,
      maxLevel: skill.maxLevel,
      evolution: pick?.evolution ?? null,
      enhancement: pick?.enhancement ?? null,
      evolutionNames: evolutionNamesOf(skill),
      enhanceable: canEnhance(advancement, skillId, skill)
    }
    const candidate = { icon, stage: skill.stage }
    const key = `${col},${row}`
    const sameCell = cells.get(key)
    cells.set(key, sameCell !== undefined ? [...sameCell, candidate] : [candidate])
  }
  const icons = [...cells.values()].map(pickInCell)
  const rows = rowsOf(icons)

  return { rows, icons, marks: catalog.marks }
}

export function skillWindowOf(
  catalog: SkillWindowCatalog,
  character: SkillCharacter,
  style: SkillStyle,
  includeSkill?: (skillName: string) => boolean
): SkillWindow | null {
  const levelByName = learnedLevelsByName(style)
  const evolutionByName = pickedTypesByName(style, 'evolution')
  const enhancementByName = pickedTypesByName(style, 'enhancement')

  function pickOf(name: string): SkillWindowPick | null {
    if (!levelByName.has(name)) {
      return null
    }

    const level = levelByName.get(name) ?? null
    const evolution = evolutionByName.get(name) ?? null
    const enhancement = enhancementByName.get(name) ?? null

    return { level, evolution, enhancement }
  }

  return skillWindowByPicks(catalog, character, pickOf, includeSkill)
}

type UpgradeSkill = Readonly<{
  skillId: number
  name: string
  requiredLevel: number | null
  level: number | null
  maxLevel: number
  icon: SkillIconImage
  picked: UpgradeType | null
  evolutionNames: readonly [string, string] | null
  enhanceable: boolean
}>

export type EvolutionBranch = Readonly<{
  type: UpgradeType
  name: string
  basicExplain: GameTextLines
  explain: GameTextLines
}>

type EvolutionBranches = readonly [EvolutionBranch, EvolutionBranch]

export type EnhancementBranch = Readonly<{ type: UpgradeType }>

export type EvolutionRow = UpgradeSkill & Readonly<{ branches: EvolutionBranches }>

export type EnhancementRow = UpgradeSkill &
  Readonly<{ branches: readonly [EnhancementBranch, EnhancementBranch] }>

export type SkillUpgradeBoard = Readonly<{
  marks: SkillMarks
  evolutions: readonly EvolutionRow[]
  enhancements: readonly EnhancementRow[]
}>

type LearnableSkill = Readonly<{ skillId: number; skill: CatalogSkill }>

// 그 전직이 배울 수 있는 스킬은 전직 배치의 슬롯 스킬이다. 습득 레벨, 줄, 열 순서로 둔다.
function learnableSkillsOf({ job, advancement }: SkillTree): LearnableSkill[] {
  const slots = [...advancement.slots].sort(
    (left, right) =>
      (job.skills[left.skillId]?.requiredLevel ?? Number.POSITIVE_INFINITY) -
        (job.skills[right.skillId]?.requiredLevel ?? Number.POSITIVE_INFINITY) ||
      left.row - right.row ||
      left.col - right.col
  )
  const learnable = new Map<number, LearnableSkill>()
  for (const { skillId } of slots) {
    const skill = job.skills[skillId]
    if (skill !== undefined && !learnable.has(skillId)) {
      learnable.set(skillId, { skillId, skill })
    }
  }

  return [...learnable.values()]
}

function canEnhance(
  advancement: CatalogAdvancement,
  skillId: number,
  skill: CatalogSkill
): boolean {
  // 전직별 목록이 없는 이전 묶음에서만 스킬의 강화 정보로 판단한다. 빈 목록은 강화할 수 있는 스킬이 없다는 뜻이다.
  return (
    skill.enhancement !== undefined && (advancement.enhancementSkillIds?.includes(skillId) ?? true)
  )
}

function upgradeSkillOf(
  tree: SkillTree,
  { skillId, skill }: LearnableSkill,
  picked: Map<string | null, UpgradeType>,
  levelByName: Map<string | null, number | null>
): UpgradeSkill {
  const pickedType = picked.get(skill.name) ?? null
  const level = levelByName.get(skill.name) ?? null

  return {
    skillId,
    name: skill.name,
    requiredLevel: skill.requiredLevel,
    level,
    maxLevel: skill.maxLevel,
    icon: { sprite: tree.job.sprite, ...skill.icon },
    picked: pickedType,
    evolutionNames: evolutionNamesOf(skill),
    enhanceable: canEnhance(tree.advancement, skillId, skill)
  }
}

export function skillMarkOf(marks: SkillMarks, kind: keyof SkillMarks, type: UpgradeType): string {
  const [first, second] = marks[kind]
  if (type === 1) {
    return first
  }

  return second
}

function evolutionBranchesOf({ evolution }: CatalogSkill): EvolutionBranches | null {
  if (evolution === undefined) {
    return null
  }

  const [first, second] = evolution

  return [
    { type: 1, ...first },
    { type: 2, ...second }
  ]
}

export function skillEvolutionBranchesOf(
  { job }: SkillWindowCatalog,
  skillId: number
): EvolutionBranches | null {
  const skill = job.skills[skillId]

  if (skill === undefined) {
    return null
  }

  return evolutionBranchesOf(skill)
}

function upgradeBoardOf(
  catalog: SkillWindowCatalog,
  character: SkillCharacter,
  style: SkillStyle,
  mode: 'candidates' | 'picked'
): SkillUpgradeBoard | null {
  const tree = skillTreeOf(catalog, character)
  if (tree === null) {
    return null
  }
  const learnable = learnableSkillsOf(tree)
  const levelByName = learnedLevelsByName(style)
  const evolutionByName = pickedTypesByName(style, 'evolution')
  const enhancementByName = pickedTypesByName(style, 'enhancement')
  const evolutions = learnable.flatMap((learnableSkill): EvolutionRow[] => {
    const branches = evolutionBranchesOf(learnableSkill.skill)

    if (branches === null) {
      return []
    }

    const evolution = upgradeSkillOf(tree, learnableSkill, evolutionByName, levelByName)

    return [{ ...evolution, branches }]
  })
  const enhancements = learnable.flatMap((learnableSkill): EnhancementRow[] => {
    if (learnableSkill.skill.enhancement === undefined) {
      return []
    }
    const enhancement = upgradeSkillOf(tree, learnableSkill, enhancementByName, levelByName)

    // 상세는 실제 선택을 유지하고 시뮬레이터는 현재 전직에서 고를 수 있는 강화만 받는다.
    if (mode === 'picked' ? enhancement.picked === null : !enhancement.enhanceable) {
      return []
    }

    return [{ ...enhancement, branches: [{ type: 1 }, { type: 2 }] }]
  })

  return { marks: catalog.marks, evolutions, enhancements }
}

export function skillUpgradeCandidatesOf(
  catalog: SkillWindowCatalog,
  character: SkillCharacter,
  style: SkillStyle
): SkillUpgradeBoard | null {
  return upgradeBoardOf(catalog, character, style, 'candidates')
}

export function skillUpgradeBoardOf(
  catalog: SkillWindowCatalog,
  character: SkillCharacter,
  style: SkillStyle
): SkillUpgradeBoard | null {
  return upgradeBoardOf(catalog, character, style, 'picked')
}

export type SkillChainLink = Readonly<{ name: string | null; icon: SkillIconImage | null }>

export type SkillChain = Readonly<{ skills: readonly SkillChainLink[] }>

// 저장소 소유자가 스킬 체인을 보이지 않기로 정한 직업이다.
const NO_SKILL_CHAIN_JOB_NAMES: ReadonlySet<string> = new Set(['크리에이터', '다크나이트'])

export function showsSkillChain(jobName: string | null): boolean {
  return jobName === null || !NO_SKILL_CHAIN_JOB_NAMES.has(jobName)
}

export function skillChainOf(
  catalog: SkillWindowCatalog | null,
  character: SkillCharacter,
  style: SkillStyle
): SkillChain | null {
  // 체인을 비워 둔 캐릭터도 칸 수만큼 null이 온다(2026-11-06 운영 응답).
  const chainSkillIds = style.chain?.skills.filter((skillId) => skillId !== null) ?? []
  if (style.chain === null || chainSkillIds.length === 0) {
    return null
  }
  const nameById = new Map(
    [...style.active, ...style.passive].map((skill) => [skill.skillId, skill.name])
  )
  const tree = catalog !== null ? skillTreeOf(catalog, character) : null
  const iconByName = new Map(
    tree !== null
      ? learnableSkillsOf(tree).map(({ skill }) => [
          skill.name,
          { sprite: tree.job.sprite, ...skill.icon }
        ])
      : []
  )
  const skills = chainSkillIds.map((skillId) => {
    const name = nameById.get(skillId) ?? null
    const icon = iconByName.get(name ?? '') ?? null

    return { name, icon }
  })

  return { skills }
}

// 옛 묶음에는 기본 레벨과 고정 레벨 표시가 없어 기본 레벨 0, 고정 레벨 아님으로 읽는다.
export type SkillSpCost = Readonly<{
  perLevel: readonly number[]
  baseLevel: number
  fixedLevel: boolean
}>

// 115레벨 캐릭터 기준이다. 기본 레벨까지는 SP 없이 받고, 고정 레벨 스킬은 SP로 레벨을 올리지 않는다.
// perLevel[i]는 i + 1번째 레벨의 SP이고, 배열보다 높은 레벨은 마지막 값을 쓴다.
export function spSpentOf(
  { perLevel, baseLevel, fixedLevel }: SkillSpCost,
  learnedLevel: number
): number {
  if (fixedLevel) {
    return 0
  }

  let spent = 0

  for (let level = baseLevel; level < learnedLevel; level += 1) {
    spent += perLevel[Math.min(level, perLevel.length - 1)] ?? 0
  }

  return spent
}

export type LearnableSkillArt = Readonly<{ icon: SkillIconImage; sp: SkillSpCost | null }>

// 응답의 스킬 ID는 직업이 달라도 같은 값이 다시 나오는 API ID라, 그 전직이 배우는 스킬과 이름으로 잇는다.
export function learnableSkillOf(
  catalog: SkillWindowCatalog,
  character: SkillCharacter,
  skillName: string
): LearnableSkillArt | null {
  const tree = skillTreeOf(catalog, character)
  if (tree === null) {
    return null
  }
  const learnable = learnableSkillsOf(tree).find(({ skill }) => skill.name === skillName)
  if (learnable === undefined) {
    return null
  }

  const { skillId, skill } = learnable
  const icon = { sprite: tree.job.sprite, ...skill.icon }

  if (skill.sp === undefined) {
    return { icon, sp: null }
  }

  const baseLevel = tree.advancement.baseLevels?.[String(skillId)] ?? 0
  const fixedLevel = skill.fixedLevel === true
  const sp = { perLevel: skill.sp, baseLevel, fixedLevel }

  return { icon, sp }
}

export function buffSkillIconOf(
  catalog: SkillWindowCatalog,
  character: SkillCharacter,
  skillName: string
): SkillIconImage | null {
  const learnable = learnableSkillOf(catalog, character, skillName)
  if (learnable === null) {
    return null
  }

  return learnable.icon
}

export type LearnedSkillRow = Readonly<{
  requiredLevel: number | null
  skills: readonly LearnedSkill[]
}>

export function learnedSkillRowsOf(skills: readonly LearnedSkill[]): LearnedSkillRow[] {
  const skillsByLevel = new Map<number | null, LearnedSkill[]>()
  for (const skill of skills) {
    skillsByLevel.set(skill.requiredLevel, [
      ...(skillsByLevel.get(skill.requiredLevel) ?? []),
      skill
    ])
  }

  return [...skillsByLevel]
    .map(([requiredLevel, skills]) => ({ requiredLevel, skills }))
    .sort(
      (left, right) =>
        (left.requiredLevel ?? Number.POSITIVE_INFINITY) -
        (right.requiredLevel ?? Number.POSITIVE_INFINITY)
    )
}

export type SkillUpgrade = Readonly<{
  skillId: string | null
  name: string | null
  type: number | null
}>

export function skillUpgradesOf(
  style: SkillStyle,
  kind: 'evolution' | 'enhancement'
): SkillUpgrade[] {
  const nameById = new Map(
    [...style.active, ...style.passive].map((skill) => [skill.skillId, skill.name])
  )

  return style[kind].map(({ skillId, type }) => {
    const name = nameById.get(skillId) ?? null

    return { skillId, name, type }
  })
}
