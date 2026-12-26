import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import type { LabItemService } from '#application/lab-items/index.js'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { parseCharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import type { EquipmentSimulationService } from '#application/equipment-simulation/index.js'
import { EquipmentSimulationFailure } from '#domain/equipment-simulation/index.js'
import { respondUnlessDisconnected } from '#presentation/http/disconnected-request.js'
import { readQuery } from '#presentation/http/request-query.js'
import {
  type EquipmentSimulationResponse,
  parseOrbBatch,
  parseOrbId,
  parseSimulationRequest,
  SIMULATION_BODY_LIMIT_BYTES
} from './dto.js'
import { equipmentSimulationFailureResponse } from './failures.js'

// 웹 요청이 끝나기 전에 계산을 마친 캐릭터부터 반환한다.
const ORB_BATCH_TIMEOUT_MS = 10_000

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

      return respondUnlessDisconnected(c, async (signal) => {
        const orbs = await this.contentOrbs(c.req.query('content'), c.req.query('kind'), signal)
        const comparison = await this.service.compareOrbs(identity, orbs, signal)

        return c.json(comparison)
      })
    })

    routes.post('/auction-orbs', limitBody, async (c) => {
      const identities = parseOrbBatch(await c.req.text())
      const orbId = parseOrbId(readQuery(c).orbId)
      const refresh = c.req.query('refresh') === 'true'

      return respondUnlessDisconnected(c, async (signal) => {
        const orbs = await this.contentOrbs(c.req.query('content'), undefined, signal, orbId)
        signal.throwIfAborted()
        const deadline = AbortSignal.timeout(ORB_BATCH_TIMEOUT_MS)
        const batchSignal = AbortSignal.any([signal, deadline])
        const expired = new Promise<null>((resolve) => {
          batchSignal.addEventListener('abort', () => resolve(null), { once: true })
        })
        const results = await Promise.allSettled(
          identities.map((identity) =>
            Promise.race([
              this.service.compareStoredOrbs(identity, orbs, refresh, batchSignal),
              expired
            ])
          )
        )
        signal.throwIfAborted()
        const comparisons = results.map((result, index) => ({
          ...identities[index],
          comparison: result.status === 'fulfilled' ? result.value : null
        }))

        return c.json({ comparisons })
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

  private async contentOrbs(
    content: string | undefined,
    kind: string | undefined,
    signal: AbortSignal,
    orbId?: number
  ) {
    if (!content || kind === '') {
      throw new EquipmentSimulationFailure('request')
    }
    const catalog = await this.lab.auctionOrbs(signal)
    const orbs = catalog.filter(
      (orb) =>
        orb.entry &&
        orb.effect &&
        (orbId === undefined || orb.id === orbId) &&
        orb.sources.some(
          (source) => source.content === content && (kind === undefined || source.kind === kind)
        )
    )
    if (orbs.length === 0) {
      throw new EquipmentSimulationFailure('request')
    }

    return orbs
  }
}
