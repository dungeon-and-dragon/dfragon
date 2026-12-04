import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ReportCode } from '@dfragon/http-server'
import type { ScoreEngineInput } from '@dfragon/server-core/domain/score/index.js'
import { z } from 'zod'
import type { SkillRatesModule } from '#application/skill-rates/ports.js'
import { unsupportedSkillRatesModule } from '#application/skill-rates/index.js'

const moduleFunction = z.custom<(input: unknown) => unknown>((value) => typeof value === 'function')

const moduleExports = z.object({
  version: z.string(),
  requirements: moduleFunction,
  calculate: moduleFunction
})

const buildInfo = z.object({
  version: z.string(),
  commit: z.string(),
  profiles: z.array(z.unknown())
})

const requirements = z.object({ jobId: z.string(), skillIds: z.array(z.string()) }).nullable()

const skillRateRow = z.object({
  skillId: z.string(),
  name: z.string(),
  requiredLevel: z.number(),
  learnedLevel: z.number(),
  level: z.number(),
  coefficient: z.number(),
  cooldown: z.number().nullable(),
  perCooldown: z.number().nullable()
})

const calculated = z.object({ weapon: z.string(), rows: z.array(skillRateRow) }).nullable()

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

  function calculateRates(input: unknown) {
    try {
      return calculated.parse(module.calculate(input))
    } catch {
      report('SKILL_RATES_CALCULATION_FAILED')

      return null
    }
  }

  return {
    requirements: async (job) => requirements.parse(module.requirements(job)),
    calculate: async ({ character, skills, worn }) => {
      const characterInput = moduleCharacter(character)
      const wornCharacter = worn !== undefined ? moduleCharacter(worn) : undefined
      const wornField = wornCharacter !== undefined ? { worn: wornCharacter } : {}
      const rates = calculateRates({ ...characterInput, skills, ...wornField })

      if (rates === null) {
        return null
      }

      // 응답의 version은 이미지에 넣은 모듈의 build-info.json과 맞춘다.

      return { version, ...rates }
    }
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
