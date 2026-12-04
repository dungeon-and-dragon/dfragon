import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { parseCharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import type { EquipmentSimulationService } from '#application/equipment-simulation/index.js'
import { EquipmentSimulationFailure } from '#domain/equipment-simulation/index.js'
import { respondUnlessDisconnected } from '#presentation/http/disconnected-request.js'
import {
  type EquipmentSimulationResponse,
  parseSimulationRequest,
  SIMULATION_BODY_LIMIT_BYTES
} from './dto.js'
import { equipmentSimulationFailureResponse } from './failures.js'

const limitBody = bodyLimit({
  maxSize: SIMULATION_BODY_LIMIT_BYTES,
  onError: () => {
    throw new EquipmentSimulationFailure('request')
  }
})

export class EquipmentSimulationController {
  constructor(private readonly service: EquipmentSimulationService) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(createFailureHandler(equipmentSimulationFailureResponse))

    routes.post('/:serverId/:characterId/simulation', limitBody, async (c) => {
      const identity = parseCharacterIdentity(c.req.param('serverId'), c.req.param('characterId'))
      const request = parseSimulationRequest(await c.req.text())

      return respondUnlessDisconnected(c, async (signal) => {
        const scores: EquipmentSimulationResponse = await this.service.simulate(
          identity,
          request,
          signal
        )

        return c.json(scores)
      })
    })

    return routes
  }
}
