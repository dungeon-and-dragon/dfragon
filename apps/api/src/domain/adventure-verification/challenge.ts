export interface VerificationCharacter {
  readonly serverId: string
  readonly characterId: string
}

export interface VerificationChallenge extends VerificationCharacter {
  readonly accountId: bigint
  readonly id: string
  readonly adventureId: bigint
  readonly characterName: string
  readonly jobName: string
  readonly fame: number
  readonly slotId: string
  readonly equipmentSnapshot: unknown
  readonly expiresAt: Date
  readonly lastAttemptAt: Date | null
  readonly attemptCount: number
}

export interface VerificationAdventure {
  readonly id: bigint
  readonly name: string
  readonly owner: {
    readonly accountId: bigint
    readonly anchorServerId: string
    readonly anchorCharacterId: string
    readonly verifiedAt: Date
  } | null
}

export type AdventureVerificationFailureKind =
  | 'adventureNotFound'
  | 'alreadyOwned'
  | 'identityChanged'
  | 'accountMissing'
  | 'issueRateLimited'
  | 'noCandidate'
  | 'noCombination'
  | 'equipmentUnavailable'
  | 'verificationMissing'
  | 'attemptTooSoon'
  | 'attemptsExhausted'
  | 'nameMismatch'
  | 'equipmentMismatch'
  | 'ownershipLimit'

export class AdventureVerificationFailure extends Error {
  constructor(
    readonly kind: AdventureVerificationFailureKind,
    readonly challenge?: VerificationChallenge,
    readonly retryAt?: Date
  ) {
    super(kind)
  }
}
