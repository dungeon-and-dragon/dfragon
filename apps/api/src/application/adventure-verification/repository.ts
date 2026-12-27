import type {
  VerificationAdventure,
  VerificationChallenge,
  VerificationCharacter,
  VerificationSnapshot
} from '#domain/adventure-verification/index.js'

interface VerificationProfile extends VerificationCharacter {
  readonly characterName: string
  readonly jobName: string
  readonly fame: number
}

interface StoredCandidate extends VerificationProfile {
  readonly removed: boolean
  readonly equipment: unknown
}

export interface VerificationCandidate extends VerificationProfile {
  readonly equipmentSnapshot: VerificationSnapshot
  readonly slots: readonly string[]
}

type Issuance =
  | { kind: 'issued'; challenge: VerificationChallenge }
  | {
      kind:
        | 'accountMissing'
        | 'alreadyOwned'
        | 'identityChanged'
        | 'noCombination'
        | 'ownershipLimit'
    }
  | { kind: 'rateLimited'; retryAt: Date }

interface ReservedChallenge extends VerificationChallenge {
  readonly adventureName: string
  readonly owner: VerificationAdventure['owner']
}

type Attempt =
  | { kind: 'reserved'; challenge: ReservedChallenge }
  | { kind: 'missing' }
  | { kind: 'attemptsExhausted'; challenge: VerificationChallenge }
  | { kind: 'attemptTooSoon'; challenge: VerificationChallenge; retryAt: Date }

type Claim =
  | { kind: 'claimed'; adventureId: bigint; adventureName: string }
  | { kind: 'missing' | 'accountMissing' | 'identityChanged' | 'ownershipLimit' }

export interface AdventureVerificationRepository {
  findAdventures(name: string): Promise<readonly VerificationAdventure[]>
  findOwnedAdventure(
    adventureId: bigint,
    accountId: bigint
  ): Promise<(VerificationAdventure & { needsVerification: boolean }) | null>
  listCandidates(adventureId: bigint, accountId: bigint): Promise<readonly StoredCandidate[]>
  findActive(accountId: bigint, adventureId: bigint): Promise<VerificationChallenge | null>
  issueRetryAt(accountId: bigint): Promise<Date | null>
  issue(
    id: string,
    accountId: bigint,
    adventure: VerificationAdventure,
    candidates: readonly VerificationCandidate[]
  ): Promise<Issuance>
  reserveAttempt(id: string, accountId: bigint): Promise<Attempt>
  claim(claim: {
    id: string
    accountId: bigint
    adventureId: bigint
    attemptCount: number
    observedAdventureName: string
  }): Promise<Claim>
}
