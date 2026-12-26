export class AccountFailure extends Error {
  constructor(readonly kind: 'invalidCallback' | 'invalidConsent' | 'unauthenticated' | 'discord') {
    super(kind)
  }
}
