import {
  type EquipmentObservation,
  type VerificationAdventure,
  type VerificationCharacter,
  AdventureVerificationFailure,
  VERIFICATION_SLOTS,
  completeEquipmentSnapshot,
  matchesEquipmentRemoval
} from '#domain/adventure-verification/index.js'
import type { FetchVerificationEquipment } from './ports.js'
import type { AdventureVerificationRepository, VerificationCandidate } from './repository.js'

const CANDIDATE_LIMIT = 5
const EQUIPMENT_BATCH_SIZE = 5

export class AdventureVerificationService {
  constructor(
    private readonly repository: AdventureVerificationRepository,
    private readonly fetchEquipment: FetchVerificationEquipment,
    private readonly newId: () => string,
    private readonly randomIndex: (length: number) => number
  ) {}

  async start(accountId: bigint, adventureName: string, signal: AbortSignal) {
    const adventures = await this.repository.findAdventures(adventureName)
    const [adventure] = adventures
    if (adventure === undefined) {
      throw new AdventureVerificationFailure('adventureNotFound')
    }

    if (adventures.length !== 1) {
      throw new AdventureVerificationFailure('identityChanged')
    }

    if (adventure.owner?.accountId === accountId) {
      throw new AdventureVerificationFailure('alreadyOwned')
    }

    return this.issue(accountId, adventure, signal)
  }

  async restartOwned(accountId: bigint, adventureId: bigint, signal: AbortSignal) {
    const adventure = await this.repository.findOwnedAdventure(adventureId, accountId)
    if (adventure === null) {
      throw new AdventureVerificationFailure('adventureNotFound')
    }

    if (!adventure.needsVerification) {
      throw new AdventureVerificationFailure('alreadyOwned')
    }

    return this.issue(accountId, adventure, signal)
  }

  private async issue(accountId: bigint, adventure: VerificationAdventure, signal: AbortSignal) {
    const existing = await this.repository.findActive(accountId, adventure.id)
    if (existing !== null) {
      return existing
    }
    const retryAt = await this.repository.issueRetryAt(accountId)
    if (retryAt !== null) {
      throw new AdventureVerificationFailure('issueRateLimited', undefined, retryAt)
    }

    const candidates = await this.candidates(adventure, accountId, signal)
    if (candidates.length === 0) {
      throw new AdventureVerificationFailure('noCandidate')
    }
    signal.throwIfAborted()
    const result = await this.repository.issue(
      this.newId(),
      accountId,
      adventure,
      this.shuffle(candidates)
    )
    if (result.kind === 'issued') {
      return result.challenge
    }

    if (result.kind === 'rateLimited') {
      throw new AdventureVerificationFailure('issueRateLimited', undefined, result.retryAt)
    }

    throw new AdventureVerificationFailure(result.kind)
  }

  async confirm(
    accountId: bigint,
    id: string,
    characterName: string | undefined,
    signal: AbortSignal
  ) {
    const attempt = await this.repository.reserveAttempt(id, accountId)
    if (attempt.kind === 'missing') {
      throw new AdventureVerificationFailure('verificationMissing')
    }

    if (attempt.kind === 'attemptTooSoon') {
      throw new AdventureVerificationFailure('attemptTooSoon', attempt.challenge, attempt.retryAt)
    }

    if (attempt.kind === 'attemptsExhausted') {
      throw new AdventureVerificationFailure(
        'attemptsExhausted',
        attempt.challenge,
        attempt.challenge.expiresAt
      )
    }

    const { challenge } = attempt

    if (characterName !== undefined && characterName !== challenge.characterName) {
      throw new AdventureVerificationFailure('nameMismatch', challenge)
    }

    const observed = await this.fetchEquipment(challenge, signal).catch(() => {
      throw new AdventureVerificationFailure('equipmentUnavailable', challenge)
    })
    if (observed === null) {
      throw new AdventureVerificationFailure('equipmentUnavailable', challenge)
    }

    if (
      observed.serverId !== challenge.serverId ||
      observed.characterId !== challenge.characterId ||
      observed.characterName !== challenge.characterName ||
      observed.adventureName !== challenge.adventureName
    ) {
      throw new AdventureVerificationFailure('identityChanged')
    }

    if (
      !matchesEquipmentRemoval(observed.equipment, challenge.slotId, challenge.equipmentSnapshot)
    ) {
      throw new AdventureVerificationFailure('equipmentMismatch', challenge)
    }

    signal.throwIfAborted()
    const result = await this.repository.claim({
      id,
      accountId,
      adventureId: challenge.adventureId,
      attemptCount: challenge.attemptCount,
      observedAdventureName: observed.adventureName
    })
    if (result.kind === 'claimed') {
      const { adventureId, adventureName } = result

      return { adventureId, adventureName }
    }

    if (result.kind === 'missing') {
      throw new AdventureVerificationFailure('verificationMissing')
    }

    throw new AdventureVerificationFailure(result.kind)
  }

  private async candidates(
    adventure: VerificationAdventure,
    accountId: bigint,
    signal: AbortSignal
  ) {
    const characters = await this.repository.listCandidates(adventure.id)
    const owner = adventure.owner
    const anchor =
      owner !== null
        ? { serverId: owner.anchorServerId, characterId: owner.anchorCharacterId }
        : null
    const anchorObservation = anchor !== null ? await this.fetchEquipment(anchor, signal) : null
    if (
      (anchorObservation !== null && anchorObservation.adventureName !== adventure.name) ||
      (owner !== null && owner.accountId !== accountId && anchorObservation === null)
    ) {
      throw new AdventureVerificationFailure('identityChanged')
    }

    const candidates: Omit<VerificationCandidate, 'slots'>[] = []
    for (let offset = 0; offset < characters.length; offset += EQUIPMENT_BATCH_SIZE) {
      const group = characters.slice(offset, offset + EQUIPMENT_BATCH_SIZE)
      const observations = await Promise.all(
        group.map((identity) => this.observe(identity, anchor, anchorObservation, signal))
      )
      for (const observed of observations) {
        if (observed === null) {
          continue
        }

        if (observed.adventureName !== adventure.name) {
          throw new AdventureVerificationFailure('identityChanged')
        }
        const candidate = this.candidate(observed)
        if (candidate !== null) {
          candidates.push(candidate)
        }
      }
    }

    const best = candidates
      .toSorted((left, right) => right.fame - left.fame)
      .slice(0, CANDIDATE_LIMIT)

    return best.map((candidate) => {
      const slots = this.shuffle(VERIFICATION_SLOTS)

      return { ...candidate, slots }
    })
  }

  private observe(
    identity: VerificationCharacter,
    anchor: VerificationCharacter | null,
    anchorObservation: EquipmentObservation | null,
    signal: AbortSignal
  ) {
    if (anchor?.serverId === identity.serverId && anchor.characterId === identity.characterId) {
      return anchorObservation
    }

    return this.fetchEquipment(identity, signal)
  }

  private candidate(observed: EquipmentObservation): Omit<VerificationCandidate, 'slots'> | null {
    const { serverId, characterId, characterName, fame, equipment } = observed
    const equipmentSnapshot = completeEquipmentSnapshot(equipment)
    if (equipmentSnapshot === null || fame === null) {
      return null
    }
    const jobName = observed.jobGrowName ?? observed.jobName

    return { serverId, characterId, characterName, fame, jobName, equipmentSnapshot }
  }

  private shuffle<T>(values: readonly T[]): T[] {
    const remaining = [...values]
    const result: T[] = []
    while (remaining.length > 0) {
      result.push(...remaining.splice(this.randomIndex(remaining.length), 1))
    }

    return result
  }
}
