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
  request: () => Promise<Result>,
  signal?: AbortSignal
) => Promise<Result>

export const sendNeopleRequest: ScheduleNeopleRequest = (request) => request()

export interface TransportDependencies {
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

function readBody(rawBody: string, response: Response): unknown {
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
    throw new NeopleRequestFailure(failure, {
      characterNotFound: isCharacterNotFound(body),
      upstream: toUpstreamResponse(body, response.status)
    })
  }

  return body
}

export function createTransport(apiKey: string, deps: TransportDependencies): Transport {
  const { recordCall, schedule = sendNeopleRequest } = deps
  const neople = ky.create({
    baseUrl: deps.origin,
    fetch: deps.fetch,
    headers: { apikey: apiKey },
    redirect: 'error',
    retry: 0,
    throwHttpErrors: false
  })

  return {
    async get(operation, path, schema, options = {}) {
      try {
        return await schedule(
          () =>
            neople
              .get(path, {
                ...options,
                ...(recordCall && {
                  fetch: (request: Request, init?: RequestInit) => {
                    if (!request.signal.aborted) {
                      recordCall(operation)
                    }
                    const fetch = deps.fetch ?? globalThis.fetch.bind(globalThis)

                    return fetch(request, init)
                  }
                }),
                // Only parseJson sees the response status while ky's .json() keeps its timeout on the body read.
                // Reading response.text() directly after awaiting the request would leave the body unbounded.
                parseJson: (rawBody, { response }) => readBody(rawBody, response)
              })
              .json(schema),
          options.signal
        )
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
