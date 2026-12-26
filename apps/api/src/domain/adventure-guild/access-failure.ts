export class AdventureAccessFailure extends Error {
  constructor(
    readonly kind: 'notFound' | 'needsVerification' | 'invalidSelection' | 'accountMissing'
  ) {
    super(kind)
  }
}
