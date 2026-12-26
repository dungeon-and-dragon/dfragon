import {
  type VerificationAdventure,
  AdventureVerificationFailure,
  matchesEquipmentRemoval
} from '#domain/adventure-verification/index.js'
import type { FetchVerificationEquipment } from './ports.js'
import type { AdventureVerificationRepository, VerificationCandidate } from './repository.js'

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

    const candidate = await this.selectCandidate(adventure, accountId, signal)
    signal.throwIfAborted()
    const result = await this.repository.issue(this.newId(), accountId, adventure, [candidate])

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

  private async selectCandidate(
    adventure: VerificationAdventure,
    accountId: bigint,
    signal: AbortSignal
  ): Promise<VerificationCandidate> {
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

    if (characters.length === 0) {
      throw new AdventureVerificationFailure('noCandidate')
    }

    const selected = characters[this.randomIndex(characters.length)]
    const observed =
      anchor?.serverId === selected.serverId && anchor.characterId === selected.characterId
        ? anchorObservation
        : await this.fetchEquipment(selected, signal)

    if (observed === null) {
      throw new AdventureVerificationFailure('noCandidate')
    }

    if (observed.adventureName !== adventure.name) {
      throw new AdventureVerificationFailure('identityChanged')
    }

    if (observed.equipment.size === 0) {
      throw new AdventureVerificationFailure('noCandidate')
    }

    const { serverId, characterId, characterName, equipment } = observed
    const jobName = observed.jobGrowName ?? observed.jobName
    const fame = observed.fame ?? 0
    const equipmentSnapshot = Object.fromEntries(equipment)
    const slots = this.shuffleSlots(equipment.keys())

    return { serverId, characterId, characterName, fame, jobName, equipmentSnapshot, slots }
  }

  private shuffleSlots(slots: Iterable<string>): string[] {
    const remaining = [...slots]
    const result: string[] = []

    while (remaining.length > 0) {
      result.push(...remaining.splice(this.randomIndex(remaining.length), 1))
    }

    return result
  }
}
