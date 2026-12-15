import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import type { LabItemService } from '#application/lab-items/index.js'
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
  constructor(
    private readonly service: EquipmentSimulationService,
    private readonly lab: LabItemService
  ) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(createFailureHandler(equipmentSimulationFailureResponse))

    routes.get('/:serverId/:characterId/auction-orbs', (c) => {
      const identity = parseCharacterIdentity(c.req.param('serverId'), c.req.param('characterId'))
      const content = c.req.query('content')
      const kind = c.req.query('kind')
      if (!content || !kind) {
        throw new EquipmentSimulationFailure('request')
      }

      return respondUnlessDisconnected(c, async (signal) => {
        const catalog = await this.lab.auctionOrbs(signal)
        const orbs = catalog.filter(
          (orb) =>
            orb.entry &&
            orb.sources.some(
              (source) =>
                source.content === content && source.kind === kind && source.stage === 'max'
            )
        )
        if (orbs.length === 0) {
          throw new EquipmentSimulationFailure('request')
        }
        const comparison = await this.service.compareOrbs(identity, orbs, signal)

        return c.json(comparison)
      })
    })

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
