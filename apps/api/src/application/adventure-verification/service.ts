import {
  type VerificationAdventure,
  type VerificationCharacter,
  type VerificationChallenge,
  AdventureVerificationFailure,
  createVerificationSnapshot,
  matchesEquipmentRemoval,
  readStoredEquipment
} from '#domain/adventure-verification/index.js'
import type { FetchVerificationEquipment } from './ports.js'
import type { AdventureVerificationRepository, VerificationCandidate } from './repository.js'

function separateOwnerAnchor(
  owner: VerificationAdventure['owner'],
  target: VerificationCharacter
): VerificationCharacter | null {
  if (
    owner === null ||
    (owner.anchorServerId === target.serverId && owner.anchorCharacterId === target.characterId)
  ) {
    return null
  }

  return { serverId: owner.anchorServerId, characterId: owner.anchorCharacterId }
}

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

    const candidate = await this.selectCandidate(accountId, adventure)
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

  // 외부 장비 조회를 기다리는 동안 종료된 요청은 오류 응답에 다시 노출하지 않는다.
  async currentChallenge(challenge: VerificationChallenge) {
    const current = await this.repository.findActive(challenge.accountId, challenge.adventureId)

    if (current?.id !== challenge.id) {
      return null
    }

    return current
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

    const { owner, serverId, characterId } = challenge
    const anchor = separateOwnerAnchor(owner, challenge)
    const [observed, anchorObservation] = await Promise.all([
      this.fetchEquipment({ serverId, characterId }, signal),
      anchor !== null ? this.fetchEquipment(anchor, signal) : null
    ]).catch(() => {
      throw new AdventureVerificationFailure('equipmentUnavailable', challenge)
    })

    if (owner !== null) {
      const proof = anchor !== null ? anchorObservation : observed
      const invalidOwnerProof =
        (proof !== null && proof.adventureName !== challenge.adventureName) ||
        (proof === null && owner.accountId !== accountId)

      if (invalidOwnerProof) {
        throw new AdventureVerificationFailure('identityChanged')
      }
    }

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
    accountId: bigint,
    adventure: VerificationAdventure
  ): Promise<VerificationCandidate> {
    const characters = await this.repository.listCandidates(adventure.id, accountId)
    const equipped = characters.flatMap(({ equipment, ...character }) => {
      const worn = readStoredEquipment(equipment)

      if (worn === null || worn.size === 0) {
        return []
      }

      return [{ ...character, worn }]
    })

    const active = equipped.filter((character) => !character.removed)
    const canUseRemoved = active.length === 0 && adventure.owner?.accountId === accountId
    const candidates = canUseRemoved ? equipped : active

    if (candidates.length === 0) {
      throw new AdventureVerificationFailure('noCandidate')
    }

    const { worn, removed: _removed, ...selected } = candidates[this.randomIndex(candidates.length)]
    const needsOwnerCheck = separateOwnerAnchor(adventure.owner, selected) !== null
    const equipmentSnapshot = createVerificationSnapshot(worn, needsOwnerCheck)
    const slots = this.shuffleSlots(worn.keys())

    return { ...selected, equipmentSnapshot, slots }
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
