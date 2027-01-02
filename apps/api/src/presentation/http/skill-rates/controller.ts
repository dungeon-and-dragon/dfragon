import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { parseCharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import type { SkillRatesService } from '#application/skill-rates/index.js'
import {
  EquipmentSimulationFailure,
  type SimulationMeta
} from '#domain/equipment-simulation/index.js'
import type {
  SkillDescription,
  SkillRates,
  SkillRatesSimulation
} from '#domain/skill-rates/index.js'
import { respondUnlessDisconnected } from '#presentation/http/disconnected-request.js'
import {
  equipmentSimulationFailureResponse,
  parseSkillRatesRequest,
  SIMULATION_BODY_LIMIT_BYTES
} from '#presentation/http/equipment-simulation/index.js'

export interface SkillRatesResponse {
  skillRates: SkillRates | null
}

export interface SkillRatesSimulationResponse {
  skillRates: Omit<SkillRatesSimulation, 'meta'> | null
  meta?: SimulationMeta
}

export interface SkillDescriptionsResponse {
  skills: SkillDescription[]
}

const limitBody = bodyLimit({
  maxSize: SIMULATION_BODY_LIMIT_BYTES,
  onError: () => {
    throw new EquipmentSimulationFailure('request')
  }
})

export class SkillRatesController {
  constructor(private readonly service: SkillRatesService) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(createFailureHandler(equipmentSimulationFailureResponse))

    // 장비 변경값 없이 지금 표만 받는 옛 웹과 열린 탭이 API를 먼저 배포한 뒤에도 표를 받게 GET을 남긴다.
    routes.get('/:serverId/:characterId/skill-rates', async (c) => {
      const identity = parseCharacterIdentity(c.req.param('serverId'), c.req.param('characterId'))

      return respondUnlessDisconnected(c, async (signal) => {
        const skillRates = await this.service.rates(identity, signal)
        const response: SkillRatesResponse = { skillRates }

        return c.json(response)
      })
    })

    routes.post('/:serverId/:characterId/skill-rates', limitBody, async (c) => {
      const identity = parseCharacterIdentity(c.req.param('serverId'), c.req.param('characterId'))
      const { simulation, skillChanges, gearChanges } = parseSkillRatesRequest(await c.req.text())

      return respondUnlessDisconnected(c, async (signal) => {
        const simulationResult = await this.service.simulate(
          identity,
          simulation,
          skillChanges,
          gearChanges,
          signal
        )
        if (simulationResult === null) {
          return c.json({ skillRates: null })
        }

        const { meta, ...skillRates } = simulationResult
        const response: SkillRatesSimulationResponse = {
          skillRates,
          ...(meta !== undefined ? { meta } : {})
        }

        return c.json(response)
      })
    })

    // 경로에 스킬 ID가 없는 요청은 이전 웹에서 열린 탭이 보낸다.
    routes.get('/:serverId/:characterId/skill-descriptions/:skillId?', async (c) => {
      const identity = parseCharacterIdentity(c.req.param('serverId'), c.req.param('characterId'))

      return respondUnlessDisconnected(c, async (signal) => {
        const skills = await this.service.descriptions(identity, signal, c.req.param('skillId'))
        const response: SkillDescriptionsResponse = { skills }

        return c.json(response)
      })
    })

    return routes
  }
}
