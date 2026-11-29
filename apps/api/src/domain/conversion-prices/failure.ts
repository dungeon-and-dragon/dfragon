import { type FailureOptions, SanitizedFailure } from '@dfragon/lib/error-chain'

export type ConversionPriceFailureKind = 'internal' | 'api' | 'unavailable' | 'timeout'

export class ConversionPriceFailure extends SanitizedFailure {
  readonly kind: ConversionPriceFailureKind

  constructor(kind: ConversionPriceFailureKind, options: FailureOptions = {}) {
    super(`Conversion price failed: ${kind}`, options)
    this.name = 'ConversionPriceFailure'
    this.kind = kind
  }
}

export function conversionPriceFailure(error: unknown): ConversionPriceFailure {
  if (error instanceof ConversionPriceFailure) {
    return error
  }

  return new ConversionPriceFailure('internal', { cause: error })
}
