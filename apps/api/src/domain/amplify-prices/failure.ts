import { type FailureOptions, SanitizedFailure } from '@dfragon/lib/error-chain'

export type AmplifyPriceFailureKind = 'internal' | 'api' | 'unavailable' | 'timeout'

export class AmplifyPriceFailure extends SanitizedFailure {
  readonly kind: AmplifyPriceFailureKind

  constructor(kind: AmplifyPriceFailureKind, options: FailureOptions = {}) {
    super(`Amplify price failed: ${kind}`, options)
    this.name = 'AmplifyPriceFailure'
    this.kind = kind
  }
}

export function amplifyPriceFailure(error: unknown): AmplifyPriceFailure {
  if (error instanceof AmplifyPriceFailure) {
    return error
  }

  return new AmplifyPriceFailure('internal', { cause: error })
}
