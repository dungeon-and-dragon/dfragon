import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ReportCode } from '@dfragon/http-server'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { z } from 'zod'
import type { EnchantCardRow } from '#domain/equipment-simulation/index.js'
import type { DecodeSkillCode } from '#application/skill-codes/ports.js'
import type { SkillRatesModule } from '#application/skill-rates/ports.js'
import { unsupportedSkillRatesModule } from '#application/skill-rates/index.js'
import type { BossDamage, SkillRateRow } from '#domain/skill-rates/index.js'

const moduleFunction = z.custom<(input: unknown) => unknown>((value) => typeof value === 'function')

const moduleExports = z.object({
  version: z.string(),
  bossDamageVersion: z.unknown().optional(),
  requirements: moduleFunction,
  calculate: moduleFunction
})

const buildInfo = z.object({
  version: z.string(),
  commit: z.string(),
  profiles: z.array(z.unknown())
})

const requirements = z.object({ jobId: z.string(), skillIds: z.array(z.string()) }).nullable()

const skillRateBreakdown = z.object({
  attacks: z.array(
    z.object({
      coefficient: z.number(),
      hits: z.number(),
      repeatSeconds: z.number().positive().optional()
    })
  ),
  multipliers: z.array(
    z.object({
      kind: z.enum(['skill', 'equipment', 'passive']),
      name: z.string(),
      rate: z.number()
    })
  ),
  cooldown: z
    .object({
      baseName: z.string(),
      base: z.number(),
      steps: z.array(z.object({ name: z.string(), change: z.number(), seconds: z.number() })),
      seconds: z.number(),
      divisor: z.number().nullable()
    })
    .nullable()
})

const skillRateRow = z.object({
  skillId: z.string(),
  name: z.string(),
  requiredLevel: z.number(),
  learnedLevel: z.number(),
  level: z.number(),
  coefficient: z.number(),
  cooldown: z.number().nullable(),
  perCooldown: z.number().nullable(),
  breakdown: skillRateBreakdown.nullable().default(null)
})

const calculated = z
  .object({
    weapon: z.string(),
    rows: z.array(skillRateRow),
    bossDamage: z.unknown().optional()
  })
  .nullable()

const bossDamageSchema = z.object({
  version: z.literal('1'),
  name: z.string().trim().min(1),
  maxHp: z.number().positive(),
  estimated: z.literal(true),
  incompleteEquipment: z.boolean().optional(),
  rows: z.array(
    z.object({
      skillId: z.string().min(1),
      kind: z.enum(['cast', 'automatic', 'interval']),
      seconds: z.number().positive().nullable(),
      coefficient: z.number().nonnegative(),
      perCooldown: z.number().nonnegative().nullable(),
      damage: z.number().nonnegative()
    })
  )
})

function bossDamageOf(data: unknown, rows: readonly SkillRateRow[]): BossDamage | null {
  const parsed = bossDamageSchema.safeParse(data)
  if (!parsed.success) {
    return null
  }

  const skillIds = new Set(rows.map(({ skillId }) => skillId))
  const seen = new Set<string>()
  for (const { skillId, kind } of parsed.data.rows) {
    const key = `${kind}:${skillId}`
    if (!skillIds.has(skillId) || seen.has(key)) {
      return null
    }

    seen.add(key)
  }

  return parsed.data
}

// 모듈은 Neople 섹션 응답(payloads)과 아이템 상세(items)를 따로 받는다.
function moduleCharacter(character: ScoreEngineInput) {
  const { items, simulation: _simulation, ...payloads } = character

  return { payloads, items }
}

async function readModule(directory: string, report: ReportCode): Promise<SkillRatesModule> {
  const infoText = await readFile(join(directory, 'build-info.json'), 'utf8')
  const { version } = buildInfo.parse(JSON.parse(infoText))
  const indexUrl = pathToFileURL(join(directory, 'index.js'))
  const loaded: unknown = await import(indexUrl.href)
  const module = moduleExports.parse(loaded)
  const bossDamageVersion = module.bossDamageVersion === '1' ? module.bossDamageVersion : undefined

  function calculateRates(input: unknown) {
    try {
      return calculated.parse(module.calculate(input))
    } catch {
      report('SKILL_RATES_CALCULATION_FAILED')

      return undefined
    }
  }

  return {
    ...(bossDamageVersion !== undefined ? { bossDamageVersion } : {}),
    requirements: async (job) => requirements.parse(module.requirements(job)),
    calculate: async ({ character, skills, worn, bossStats }) => {
      const characterInput = moduleCharacter(character)
      const wornCharacter = worn !== undefined ? moduleCharacter(worn) : undefined
      const wornField = wornCharacter !== undefined ? { worn: wornCharacter } : {}
      const input = { ...characterInput, skills, ...wornField }
      const hasBossStats = bossDamageVersion === '1' && bossStats !== undefined
      const result = calculateRates(hasBossStats ? { ...input, bossStats } : input)
      const rates = result === undefined && hasBossStats ? calculateRates(input) : result

      if (rates == null) {
        return null
      }

      const { bossDamage: rawBossDamage, ...grid } = rates

      if (bossDamageVersion === undefined) {
        return { version, ...grid }
      }

      const bossDamage =
        hasBossStats && result !== undefined ? bossDamageOf(rawBossDamage, grid.rows) : null

      return { version, ...grid, bossDamage }
    }
  }
}

const enchantCardRows = z.array(
  z.object({
    name: z.string().nullable(),
    slots: z.array(z.string()),
    status: z.array(z.object({ name: z.string(), value: z.union([z.string(), z.number()]) })),
    skillLevels: z.array(z.number()),
    fame: z.number().nullable()
  })
)

const enchantCardExports = z.object({ enchantCardFames: enchantCardRows.default([]) })

/** 스킬 계산 모듈이 함께 주는 마법부여 카드 명성 표다. 모듈이 없거나 표를 주지 않으면 빈 표이고, 표 모양이 틀리면 진단을 남기고 빈 표다. */
export async function loadEnchantCardRows(
  directory: string | null,
  report: ReportCode
): Promise<readonly EnchantCardRow[]> {
  if (directory === null) {
    return []
  }

  const indexUrl = pathToFileURL(join(directory, 'index.js'))
  // 모듈을 읽지 못한 것은 스킬 계산 모듈을 읽을 때 이미 진단을 남긴다.
  const loaded: unknown = await import(indexUrl.href).catch(() => null)

  if (loaded === null) {
    return []
  }

  const parsed = enchantCardExports.safeParse(loaded)

  if (!parsed.success) {
    report('SKILL_RATES_MODULE_UNAVAILABLE')

    return []
  }

  return parsed.data.enchantCardFames
}

const decoderExports = z.object({ decodeSkillCode: moduleFunction })

export async function loadSkillCodeDecoder(
  directory: string | null
): Promise<DecodeSkillCode | null> {
  if (directory === null) {
    return null
  }

  try {
    const indexUrl = pathToFileURL(join(directory, 'index.js'))
    const loaded: unknown = await import(indexUrl.href)

    return decoderExports.parse(loaded).decodeSkillCode
  } catch {
    // 디코더가 없는 모듈도 계산에 쓸 수 있다. 디코드 요청이 왔을 때만 진단을 남긴다.
    return null
  }
}

export async function loadSkillRatesModule(
  directory: string | null,
  report: ReportCode
): Promise<SkillRatesModule> {
  if (directory === null) {
    return unsupportedSkillRatesModule
  }

  try {
    return await readModule(directory, report)
  } catch {
    report('SKILL_RATES_MODULE_UNAVAILABLE')

    return unsupportedSkillRatesModule
  }
}
