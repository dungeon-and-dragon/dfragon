import ky, {
  SchemaValidationError,
  type SearchParamsOption,
  type StandardSchemaV1,
  type StandardSchemaV1InferOutput,
  isTimeoutError
} from 'ky'
import type { NeopleOperation, RecordNeopleCall } from './call-counter.js'
import {
  NeopleRequestFailure,
  classifyNeopleUpstreamFailure,
  isCharacterNotFound,
  neopleStatusFailureKind,
  toUpstreamResponse
} from './failure.js'

export type FetchTransport = (request: Request, init?: RequestInit) => Promise<Response>
export type ScheduleNeopleRequest = <Result>(
  request: (onFetch?: () => void) => Promise<Result>,
  signal?: AbortSignal
) => Promise<Result>

export const sendNeopleRequest: ScheduleNeopleRequest = (request) => request()

export function scheduledFetch(
  transport: FetchTransport | undefined,
  onFetch?: () => void
): FetchTransport {
  return (request, init) => {
    const fetch = transport ?? globalThis.fetch.bind(globalThis)

    try {
      return fetch(request, init)
    } finally {
      onFetch?.()
    }
  }
}

export interface NeopleMaintenanceGuard {
  refresh(): Promise<void> | undefined
  isBlocked(): boolean
  observeMaintenance(): void
}

export interface TransportDependencies {
  maintenance?: NeopleMaintenanceGuard
  fetch?: FetchTransport
  origin: string
  recordCall?: RecordNeopleCall
  schedule?: ScheduleNeopleRequest
}

export interface RequestOptions {
  searchParams?: SearchParamsOption
  signal?: AbortSignal
}

export interface Transport {
  get<Schema extends StandardSchemaV1>(
    operation: NeopleOperation,
    path: string,
    schema: Schema,
    options?: RequestOptions
  ): Promise<StandardSchemaV1InferOutput<Schema>>
}

function readBody(
  rawBody: string,
  response: Response,
  maintenance?: NeopleMaintenanceGuard
): unknown {
  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch (error) {
    throw new NeopleRequestFailure(neopleStatusFailureKind(response.status), {
      cause: error,
      invalidResponse: response.ok,
      upstream: { status: response.status, code: undefined }
    })
  }
  const failure = classifyNeopleUpstreamFailure(body, response.status, response.ok)
  if (failure) {
    const upstream = toUpstreamResponse(body, response.status)

    if (upstream.code === 'DNF980') {
      // 대기열이 다음 요청을 실행하기 전에 같은 프로세스의 호출을 막는다.
      maintenance?.observeMaintenance()
    }

    throw new NeopleRequestFailure(failure, {
      characterNotFound: isCharacterNotFound(body),
      upstream
    })
  }

  return body
}

export function createTransport(apiKey: string, deps: TransportDependencies): Transport {
  const { maintenance, recordCall, schedule = sendNeopleRequest } = deps

  function checkMaintenance() {
    if (maintenance?.isBlocked()) {
      throw new NeopleRequestFailure('unavailable')
    }
  }

  const neople = ky.create({
    baseUrl: deps.origin,
    headers: { apikey: apiKey },
    redirect: 'error',
    retry: 0,
    throwHttpErrors: false
  })

  return {
    async get(operation, path, schema, options = {}) {
      try {
        const refresh = maintenance?.refresh()

        if (refresh) {
          await refresh
        }

        checkMaintenance()

        return await schedule((onFetch) => {
          const send = scheduledFetch(deps.fetch, onFetch)

          return neople
            .get(path, {
              ...options,
              fetch: async (request: Request, init?: RequestInit) => {
                const refresh = maintenance?.refresh()

                if (refresh) {
                  await refresh
                }

                checkMaintenance()
                request.signal.throwIfAborted()
                recordCall?.(operation)

                return send(request, init)
              },
              // Only parseJson sees the response status while ky's .json() keeps its timeout on the body read.
              // Reading response.text() directly after awaiting the request would leave the body unbounded.
              parseJson: (rawBody, { response }) => readBody(rawBody, response, maintenance)
            })
            .json(schema)
        }, options.signal)
      } catch (error) {
        if (error instanceof NeopleRequestFailure) {
          throw error
        }

        // 검증 issue에 응답 값이 담길 수 있어 원인으로 넘기지 않는다.
        if (error instanceof SchemaValidationError) {
          throw new NeopleRequestFailure('api', { invalidResponse: true })
        }

        if (isTimeoutError(error)) {
          throw new NeopleRequestFailure('timeout')
        }
        throw new NeopleRequestFailure('api', { cause: error })
      }
    }
  }
}
