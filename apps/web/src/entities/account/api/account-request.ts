import { z } from 'zod'
import { BROWSER_API_PATH } from '#shared/api/dfragon-api'
import { createDfragonHttp } from '#shared/api/dfragon-http'

const accountHttp = createDfragonHttp().extend({ credentials: 'same-origin' })
const failureSchema = z.object({
  error: z.object({ code: z.string(), message: z.string().optional() })
})

export class AccountRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly body: unknown,
    readonly retryAfter: number | null,
    message?: string
  ) {
    super(message ?? '요청을 처리하지 못했습니다. 다시 시도해 주세요.')
  }
}

type AccountRequestOptions = {
  accountId?: string
  json?: unknown
  signal?: AbortSignal
  timeout?: number
}

export async function accountRequest<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  { accountId, json, signal, timeout }: AccountRequestOptions = {}
): Promise<z.infer<Schema>> {
  const request = accountHttp(`${window.location.origin}${BROWSER_API_PATH}${path}`, {
    method: json === undefined ? 'get' : 'post',
    headers: {
      Accept: 'application/json',
      ...(accountId !== undefined && { 'X-DFragon-Account-Id': accountId })
    },
    json,
    signal,
    ...(timeout !== undefined && { timeout })
  })
  const response = await request
  const body: unknown = response.status === 204 ? undefined : await request.json().catch(() => null)
  signal?.throwIfAborted()

  if (!response.ok) {
    const failure = failureSchema.safeParse(body)
    const seconds = Number(response.headers.get('Retry-After'))

    throw new AccountRequestError(
      response.status,
      failure.data?.error.code ?? 'ACCOUNT_REQUEST_FAILED',
      body,
      Number.isFinite(seconds) && seconds > 0 ? seconds : null,
      failure.data?.error.message
    )
  }
  const result = schema.safeParse(body)
  if (!result.success) {
    throw new Error('응답을 확인하지 못했습니다. 다시 시도해 주세요.')
  }

  return result.data
}

export function accountErrorMessage(error: unknown): string {
  if (error instanceof AccountRequestError) {
    return error.message
  }

  return '요청을 처리하지 못했습니다. 다시 시도해 주세요.'
}
