import type { z } from 'zod'
import { createDfragonHttp } from './dfragon-http'
import { createJsonRequest } from './json-request'

const archiveHttp = createDfragonHttp()

export function requestArchive<Schema extends z.ZodType>(
  path: string,
  schema: Schema
): Promise<z.infer<Schema>> {
  const request = createJsonRequest(archiveHttp, window.location.origin)

  return request(path, schema, { cache: 'default', details: false })
}
