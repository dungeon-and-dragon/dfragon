import { type FailureOptions, SanitizedFailure } from '@dfragon/lib/error-chain'

export type ProfessionFailureKind =
  | 'request'
  | 'visibility'
  | 'catalog'
  | 'unavailable'
  | 'internal'

export class ProfessionFailure extends SanitizedFailure {
  readonly kind: ProfessionFailureKind

  constructor(kind: ProfessionFailureKind, options: FailureOptions = {}) {
    super(`Profession request failed: ${kind}`, options)
    this.name = 'ProfessionFailure'
    this.kind = kind
  }
}
