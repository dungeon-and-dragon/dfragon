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

const adventureLockNamespace = 1176
const characterAdventureLockNamespace = 1177

async function lockAdventure(transaction: DatabaseTransaction, id: bigint) {
  const [row] = await transaction.$queryRaw<AdventureIdentity[]>`
    SELECT id, name FROM adventures WHERE id = ${id} FOR UPDATE
  `

  return row
}

async function newCharacterPlacement(transaction: DatabaseTransaction, name: string) {
  for (;;) {
    const latest = await transaction.adventure.findFirst({
      where: { name },
      orderBy: { id: 'desc' },
      select: { id: true }
    })
    if (latest === null) {
      const { id } = await transaction.adventure.create({ data: { name }, select: { id: true } })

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
  stored: AdventureIdentity,
  identity: CharacterIdentity,
  inputName: string,
  observedAt: Date
) {
  const pending = await transaction.adventurePendingMembership.findUnique({
    where: { serverId_characterId: identity },
    select: { adventureId: true, observedAt: true }
  })
  const owner = await transaction.adventureOwner.findUnique({
    where: { adventureId: stored.id },
    select: { anchorServerId: true, anchorCharacterId: true }
  })
  if (pending !== null) {
    if (observedAt <= pending.observedAt) {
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
    const placement = await newCharacterPlacement(transaction, inputName)
    if (placement.id !== stored.id) {
      await transaction.character.update({
        where: { serverId_characterId: identity },
        data: { adventureId: placement.id }
      })
    }
    await applyPlacement(transaction, identity, placement, inputName, observedAt)

    return
  }
  const isAnchor =
    owner?.anchorServerId === identity.serverId && owner.anchorCharacterId === identity.characterId
  if (owner !== null && !isAnchor) {
    return
  }

  if (stored.name !== inputName) {
    await transaction.adventure.update({
      where: { id: stored.id },
      data: { name: inputName }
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
  details: CharacterDetails
): Promise<void> {
  const observedAt = new Date(details.basicFetchedAt ?? Date.now())
  const identity = { serverId, characterId }
  const lockKey = `${serverId}:${characterId}`
  await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${characterAdventureLockNamespace}::int, hashtext(${lockKey}))`
  await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${adventureLockNamespace}::int, hashtext(${adventureName}))`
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
  const placement = await newCharacterPlacement(transaction, adventureName)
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

export async function recordCharacter(
  client: DatabaseClient,
  character: CharacterInput
): Promise<void> {
  await client.$transaction((transaction) =>
    writeCharacter(transaction, character, { characterName: character.characterName })
  )
}
