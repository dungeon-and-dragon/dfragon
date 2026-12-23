import type {
  VerificationAdventure,
  VerificationChallenge,
  VerificationCharacter
} from '#domain/adventure-verification/index.js'

export interface VerificationCandidate extends VerificationCharacter {
  readonly characterName: string
  readonly jobName: string
  readonly fame: number
  readonly equipmentSnapshot: Readonly<Record<string, string>>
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

type Attempt =
  | { kind: 'reserved'; challenge: VerificationChallenge & { adventureName: string } }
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
  listCandidates(adventureId: bigint): Promise<readonly VerificationCharacter[]>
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
