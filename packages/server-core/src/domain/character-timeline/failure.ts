import { type FailureOptions, SanitizedFailure } from '@dfragon/lib/error-chain'
import type { NeopleFailureKind, NeopleUpstreamResponse } from '@dfragon/neople'

export type TimelineFailureKind = NeopleFailureKind
export type TimelineSyncFailure = `neople-${TimelineFailureKind}` | 'item-dictionary' | 'database'

export type TimelineFailureOptions = FailureOptions & {
  upstream?: NeopleUpstreamResponse
  keyUnavailable?: boolean
}

export class TimelineFailure extends SanitizedFailure {
  readonly kind: TimelineFailureKind
  readonly upstream: NeopleUpstreamResponse | undefined
  readonly keyUnavailable: boolean

  constructor(
    kind: TimelineFailureKind,
    { upstream, keyUnavailable = false, ...options }: TimelineFailureOptions = {}
  ) {
    super(`Timeline request failed: ${kind}`, options)
    this.name = 'TimelineFailure'
    this.kind = kind
    this.upstream = upstream
    this.keyUnavailable = keyUnavailable
  }
}
