import { randomUUID } from 'node:crypto'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import { simulatorCatalogItemSchema } from '@dfragon/lib/simulator-catalog'
import { z } from 'zod'
import { OpsFailure } from '#domain/failure.js'

export function parseCatalogItem(body: unknown) {
  const input = isRecord(body) && body.id === undefined ? { ...body, id: randomUUID() } : body
  const request = simulatorCatalogItemSchema.safeParse(input)
  if (!request.success) {
    throw new OpsFailure('request')
  }

  return request.data
}

const seedBody = z.strictObject({})

export function validateSeedBody(body: unknown) {
  if (!seedBody.safeParse(body).success) {
    throw new OpsFailure('request')
  }
}
