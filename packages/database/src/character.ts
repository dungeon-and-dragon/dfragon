import {
  lockPendingName,
  recordMemberAdventureName,
  withAdventureNameLocks
} from './adventure-identity.js'
import { applyNewAdventureCharacterDefaults } from './adventure-settings.js'
import type { DatabaseClient, DatabaseTransaction } from './client.js'
import type { Prisma } from './generated/prisma/client.js'

export type CharacterInput = {
  serverId: string
  characterId: string
  characterName: string
  adventureName: string
}

export type CharacterBasicInput = CharacterInput & {
  level: number
  jobId: string
  jobGrowId: string
  jobName: string
  jobGrowName: string
  fame: number | null
  guildId: string | null
  guildName: string | null
}

type CharacterDetails = Omit<
  Prisma.CharacterUncheckedCreateInput,
  'serverId' | 'characterId' | 'adventureId' | 'maxFame'
>
type CharacterIdentity = Pick<CharacterInput, 'serverId' | 'characterId'>
type AdventureIdentity = { id: bigint; name: string }

export async function lockAdventure(transaction: DatabaseTransaction, id: bigint) {
  const [row] = await transaction.$queryRaw<
    (AdventureIdentity & { nameObservedAt: Date | null })[]
  >`
    SELECT id, name, name_observed_at AS "nameObservedAt" FROM adventures WHERE id = ${id} FOR UPDATE
  `

  return row
}

async function newCharacterPlacement(
  transaction: DatabaseTransaction,
  name: string,
  observedAt: Date
) {
  for (;;) {
    const latest = await transaction.adventure.findFirst({
      where: { name },
      orderBy: { id: 'desc' },
      select: { id: true }
    })
    if (latest === null) {
      const { id } = await transaction.adventure.create({
        data: { name, nameObservedAt: observedAt },
        select: { id: true }
      })

      return { id, pending: false }
    }

    const locked = await lockAdventure(transaction, latest.id)
    // 이름으로 고른 행이 잠금을 기다리는 동안 다른 이름으로 바뀔 수 있다.
    if (locked?.name !== name) {
      continue
    }
    const owner = await transaction.adventureOwner.findUnique({
      where: { adventureId: locked.id },
      select: { adventureId: true }
    })
    const sameNameCount = await transaction.adventure.count({ where: { name } })
    const pending = owner !== null || sameNameCount !== 1
    if (!pending && (locked.nameObservedAt === null || observedAt > locked.nameObservedAt)) {
      await transaction.adventure.update({
        where: { id: locked.id },
        data: { nameObservedAt: observedAt }
      })
    }

    return { id: locked.id, pending }
  }
}

async function applyPlacement(
  transaction: DatabaseTransaction,
  identity: CharacterIdentity,
  placement: { id: bigint; pending: boolean },
  observedName: string,
  observedAt: Date
): Promise<void> {
  if (placement.pending) {
    const observation = { adventureId: placement.id, observedName, observedAt }
    await transaction.adventurePendingMembership.upsert({
      where: { serverId_characterId: identity },
      create: { ...identity, ...observation },
      update: observation
    })

    return
  }
  await transaction.adventurePendingMembership.deleteMany({ where: identity })
  await applyNewAdventureCharacterDefaults(transaction, placement.id, identity)
}

async function settleMemberships(
  transaction: DatabaseTransaction,
  adventure: AdventureIdentity,
  observedAt: Date
): Promise<void> {
  const pending = await transaction.$queryRaw<CharacterIdentity[]>`
    SELECT pending.server_id AS "serverId", pending.character_id AS "characterId"
    FROM adventure_pending_memberships pending
    JOIN characters c ON c.server_id = pending.server_id AND c.character_id = pending.character_id
      AND c.adventure_id = pending.adventure_id
    WHERE pending.adventure_id = ${adventure.id} AND pending.observed_name = ${adventure.name}
      AND pending.observed_at <= ${observedAt}
      AND NOT EXISTS (SELECT 1 FROM adventures WHERE name = ${adventure.name} AND id <> ${adventure.id})
  `
  for (const identity of pending) {
    await applyPlacement(
      transaction,
      identity,
      { id: adventure.id, pending: false },
      adventure.name,
      observedAt
    )
  }
}

async function splitPendingMemberships(
  transaction: DatabaseTransaction,
  renamed: AdventureIdentity,
  observedAt: Date
): Promise<void> {
  const pending = await transaction.adventurePendingMembership.findMany({
    where: {
      adventureId: renamed.id,
      observedName: renamed.name,
      observedAt: { lte: observedAt },
      character: { adventureId: renamed.id }
    },
    select: { serverId: true, characterId: true }
  })
  if (pending.length === 0) {
    return
  }
  await lockPendingName(transaction, renamed.name)
  const others = await transaction.adventure.findMany({
    where: { name: renamed.name, id: { not: renamed.id } },
    select: { id: true },
    take: 2
  })
  const [other] = others
  // 이름이 바뀐 모험단 행을 잡고 있으므로 다른 모험단의 잠금을 기다리며 순서를 뒤집지 않는다.
  const available =
    other !== undefined && others.length === 1
      ? await transaction.$queryRaw<{ id: bigint }[]>`
      SELECT a.id
      FROM adventures a WHERE a.id = ${other.id} AND a.name = ${renamed.name}
      FOR UPDATE OF a SKIP LOCKED
    `
      : []
  const [destination] = available
  const id =
    destination?.id ??
    (
      await transaction.adventure.create({
        data: { name: renamed.name },
        select: { id: true }
      })
    ).id
  // 원래 후보 ID를 대기 행에 남겨 다음 본인 관측 전에 새 그룹의 anchor가 이 캐릭터를 확정하지 않게 한다.
  await transaction.character.updateMany({ where: { OR: pending }, data: { adventureId: id } })
}

async function recordExistingAdventure(
  transaction: DatabaseTransaction,
  stored: AdventureIdentity & { nameObservedAt: Date | null },
  identity: CharacterIdentity,
  inputName: string,
  observedAt: Date,
  settledOnly = false
) {
  const pending = await transaction.adventurePendingMembership.findUnique({
    where: { serverId_characterId: identity },
    select: { adventureId: true, observedAt: true }
  })
  const owner = await transaction.adventureOwner.findUnique({
    where: { adventureId: stored.id },
    include: { nameCheck: true }
  })
  if (pending !== null) {
    if (settledOnly || observedAt <= pending.observedAt) {
      return
    }

    if (stored.id === pending.adventureId && owner !== null) {
      // 신규 캐릭터가 개명된 이름으로 먼저 들어와도 기존 anchor가 새 이름을 확인할 때까지 귀속을 확정하지 않는다.
      await transaction.adventurePendingMembership.update({
        where: { serverId_characterId: identity },
        data: { observedName: inputName, observedAt }
      })

      return
    }
    const placement = await newCharacterPlacement(transaction, inputName, observedAt)
    if (placement.id !== stored.id) {
      await transaction.character.update({
        where: { serverId_characterId: identity },
        data: { adventureId: placement.id }
      })
    }
    await applyPlacement(transaction, identity, placement, inputName, observedAt)

    return
  }

  if (
    (stored.nameObservedAt !== null && observedAt <= stored.nameObservedAt) ||
    (owner !== null && observedAt <= owner.verifiedAt)
  ) {
    return
  }
  const isAnchor =
    owner?.anchorServerId === identity.serverId && owner.anchorCharacterId === identity.characterId
  if (owner !== null && !isAnchor) {
    await recordMemberAdventureName(
      transaction,
      stored.id,
      owner,
      inputName,
      observedAt,
      stored.name !== inputName
    )

    return
  }

  if (owner !== null && owner.nameCheck !== null) {
    const { startedAt, dueAt, observedAt: latest, suggestedName } = owner.nameCheck
    if (observedAt < latest) {
      if (dueAt === null && suggestedName === stored.name && inputName !== stored.name) {
        await recordMemberAdventureName(transaction, stored.id, owner, suggestedName, latest, true)
      }

      return
    }

    if (startedAt === null) {
      // 진행 중인 확인은 직접 조회보다 최신일 수 있어 완료할 때 원본 관측 시각을 비교한다.
      await transaction.adventureNameCheck.delete({ where: { adventureId: stored.id } })
    }
  }
  await applyConfirmedAdventureName(transaction, stored, inputName, observedAt, isAnchor)
}

export async function applyConfirmedAdventureName(
  transaction: DatabaseTransaction,
  stored: AdventureIdentity,
  inputName: string,
  observedAt: Date,
  isAnchor: boolean
) {
  await transaction.adventure.update({
    where: { id: stored.id },
    data: { name: inputName, nameObservedAt: observedAt }
  })
  if (stored.name !== inputName) {
    await transaction.adventureVerification.updateMany({
      where: { adventureId: stored.id, resolvedAt: null },
      data: { resolvedAt: new Date() }
    })
    if (!isAnchor) {
      await splitPendingMemberships(transaction, stored, observedAt)
    }
  }

  if (isAnchor) {
    const differentNames = await transaction.adventurePendingMembership.findMany({
      where: {
        adventureId: stored.id,
        observedName: { not: inputName },
        observedAt: { lte: observedAt },
        character: { adventureId: stored.id }
      },
      select: { observedName: true },
      distinct: ['observedName']
    })
    for (const { observedName } of differentNames) {
      await splitPendingMemberships(transaction, { id: stored.id, name: observedName }, observedAt)
    }
    await settleMemberships(transaction, { id: stored.id, name: inputName }, observedAt)
  }
}

async function lockExistingCharacterAdventure(
  transaction: DatabaseTransaction,
  identity: CharacterIdentity
) {
  for (;;) {
    const stored = await transaction.character.findUnique({
      where: { serverId_characterId: identity },
      select: { adventureId: true }
    })
    if (stored === null) {
      return undefined
    }
    const adventure = await lockAdventure(transaction, stored.adventureId)
    const current = await transaction.character.findUnique({
      where: { serverId_characterId: identity },
      select: { adventureId: true }
    })
    if (current?.adventureId === adventure?.id) {
      return adventure
    }
  }
}

export async function writeCharacter(
  transaction: Prisma.TransactionClient,
  { serverId, characterId, adventureName }: CharacterInput,
  details: CharacterDetails,
  observedAt = new Date()
): Promise<void> {
  const identity = { serverId, characterId }
  const stored = await lockExistingCharacterAdventure(transaction, identity)
  if (stored !== undefined) {
    await recordExistingAdventure(transaction, stored, identity, adventureName, observedAt)
    await transaction.character.update({
      where: { serverId_characterId: identity },
      data: details
    })
    if (details.fame != null) {
      await transaction.$executeRaw`
        UPDATE "characters"
        SET "max_fame" = GREATEST("max_fame", ${details.fame}::integer)
        WHERE "server_id" = ${serverId} AND "character_id" = ${characterId}`
    }

    return
  }
  const placement = await newCharacterPlacement(transaction, adventureName, observedAt)
  await transaction.character.create({
    data: {
      ...details,
      serverId,
      characterId,
      adventureId: placement.id,
      maxFame: details.fame ?? null
    }
  })
  await applyPlacement(transaction, identity, placement, adventureName, observedAt)
}

export async function recordAdventureObservation(
  client: DatabaseClient,
  { serverId, characterId }: CharacterIdentity,
  adventureName: string,
  observedAt: Date
) {
  const identity = { serverId, characterId }
  await withAdventureNameLocks(client, adventureName, async (transaction) => {
    const stored = await lockExistingCharacterAdventure(transaction, identity)
    if (stored !== undefined) {
      await recordExistingAdventure(transaction, stored, identity, adventureName, observedAt, true)
    }
  })
}

export async function recordCharacter(
  client: DatabaseClient,
  character: CharacterInput,
  observedAt = new Date()
): Promise<void> {
  await withAdventureNameLocks(
    client,
    character.adventureName,
    (transaction) =>
      writeCharacter(
        transaction,
        character,
        { characterName: character.characterName },
        observedAt
      ),
    character
  )
}
