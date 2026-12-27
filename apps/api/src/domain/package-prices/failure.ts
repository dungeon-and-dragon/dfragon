import { SanitizedFailure } from '@dfragon/lib/error-chain'

export type PackagePriceFailureKind = 'request' | 'notFound' | 'manifest' | 'internal'

export class PackagePriceFailure extends SanitizedFailure {
  readonly kind: PackagePriceFailureKind

  constructor(kind: PackagePriceFailureKind) {
    super(`Package price request failed: ${kind}`)
    this.name = 'PackagePriceFailure'
    this.kind = kind
  }
}
