import { activeAdventureCharacter, settledAdventureCharacter } from './adventure-guild.js'
import { type OwnerProof, lockAdventureName, ownerVersion } from './adventure-identity.js'
import type { DatabaseClient } from './client.js'
import { Prisma } from './generated/prisma/client.js'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const VERIFICATION_DURATION_MS = 10 * 60 * 1000
const ATTEMPT_INTERVAL_MS = 10 * 1000
const ATTEMPT_LIMIT = 10
const ACCOUNT_ADVENTURE_LIMIT = 10

type Connection = Prisma.TransactionClient

interface CharacterIdentity {
  readonly serverId: string
  readonly characterId: string
}

interface StoredCandidate extends CharacterIdentity {
  readonly removed: boolean
  readonly characterName: string
  readonly jobName: string
  readonly fame: number
  readonly equipment: unknown
}

interface ChallengeCandidate extends CharacterIdentity {
  readonly characterName: string
  readonly jobName: string
  readonly fame: number
  readonly equipmentSnapshot: Readonly<Record<string, string>>
  readonly slots: readonly string[]
}

interface AdventureIdentity {
  readonly id: bigint
  readonly name: string
  readonly owner: OwnerProof | null
}

interface Claim {
  readonly id: string
  readonly accountId: bigint
  readonly adventureId: bigint
  readonly attemptCount: number
  readonly observedAdventureName: string
}

const ownerSelect = {
  accountId: true,
  anchorServerId: true,
  anchorCharacterId: true,
  verifiedAt: true
} as const

const adventureSelect = { id: true, name: true, owner: { select: ownerSelect } } as const

function findActiveVerification(
  client: Connection,
  accountId: bigint,
  adventureId: bigint,
  now: Date
) {
  return client.adventureVerification.findFirst({
    where: {
      accountId,
      adventureId,
      issuedName: { not: null },
      resolvedAt: null,
      expiresAt: { gt: now }
    }
  })
}

async function issueRetryAt(
  client: Connection,
  accountId: bigint,
  now: Date
): Promise<Date | null> {
  const cutoff = new Date(now.getTime() - DAY_MS)
  const attempts = await client.adventureVerification.findMany({
    where: { accountId, createdAt: { gt: cutoff } },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
    take: 20
  })
  const oldestHourly = attempts[4]?.createdAt.getTime()
  const oldestDaily = attempts[19]?.createdAt.getTime()
  const hourlyRetry = oldestHourly !== undefined ? oldestHourly + HOUR_MS : 0
  const dailyRetry = oldestDaily !== undefined ? oldestDaily + DAY_MS : 0
  const retry = Math.max(hourlyRetry, dailyRetry)

  if (retry > now.getTime()) {
    return new Date(retry)
  }

  return null
}

async function lockAccount(client: Connection, accountId: bigint) {
  const [account] = await client.$queryRaw<{ id: bigint }[]>`
    SELECT id FROM accounts WHERE id = ${accountId} FOR UPDATE
  `

  return account !== undefined
}

async function lockAdventure(client: Connection, adventureId: bigint) {
  // 발급과 이전에서 계정, 모험단 순으로 잠가 계정별 상한과 모험단별 성공을 직렬화한다.
  const [adventure] = await client.$queryRaw<{ id: bigint }[]>`
    SELECT id FROM adventures WHERE id = ${adventureId} FOR UPDATE
  `

  return adventure !== undefined
}

async function characterBelongsToAdventure(
  client: Connection,
  adventureId: bigint,
  identity: CharacterIdentity,
  eligibility: Prisma.Sql = Prisma.empty
) {
  const [character] = await client.$queryRaw<{ characterId: string }[]>`
    SELECT c.character_id AS "characterId"
    FROM characters c
    WHERE c.server_id = ${identity.serverId} AND c.character_id = ${identity.characterId}
      AND c.adventure_id = ${adventureId} AND ${settledAdventureCharacter}
      ${eligibility}
    FOR SHARE
  `

  return character !== undefined
}

async function ownerAnchorBelongs(client: Connection, adventure: AdventureIdentity) {
  const owner = adventure.owner
  if (owner === null) {
    return true
  }

  return characterBelongsToAdventure(client, adventure.id, {
    serverId: owner.anchorServerId,
    characterId: owner.anchorCharacterId
  })
}

async function canOwnAdventure(
  client: Connection,
  accountId: bigint,
  currentOwner: OwnerProof | null
) {
  if (currentOwner?.accountId === accountId) {
    return true
  }
  const count = await client.adventureOwner.count({ where: { accountId } })

  return count < ACCOUNT_ADVENTURE_LIMIT
}

export function createDatabaseAdventureVerificationStore(
  client: DatabaseClient,
  now = () => new Date()
) {
  return {
    findAdventures(name: string) {
      return client.adventure.findMany({ where: { name }, select: adventureSelect, take: 2 })
    },

    async findOwnedAdventure(adventureId: bigint, accountId: bigint) {
      const adventure = await client.adventure.findFirst({
        where: { id: adventureId, owner: { accountId } },
        select: adventureSelect
      })
      if (adventure === null) {
        return null
      }
      const needsVerification = !(await ownerAnchorBelongs(client, adventure))

      return { ...adventure, needsVerification }
    },

    listCandidates(adventureId: bigint, accountId: bigint) {
      // 최신 기록이 비었거나 손상돼도 이전 장비를 인증에 쓰지 않도록 시각을 먼저 비교한다.

      return client.$queryRaw<StoredCandidate[]>`
        SELECT c.server_id AS "serverId", c.character_id AS "characterId",
          c.character_name AS "characterName", NOT ${activeAdventureCharacter} AS removed,
          COALESCE(NULLIF(c.job_grow_name, ''), NULLIF(c.job_name, ''), '—') AS "jobName",
          COALESCE(c.fame, 0) AS fame,
          CASE WHEN jsonb_typeof(latest.items) = 'array' THEN (
            SELECT COALESCE(jsonb_agg(
              jsonb_build_object('slotId', item->'slotId', 'itemId', item->'itemId')
              ORDER BY position
            ), '[]'::jsonb)
            FROM jsonb_array_elements(latest.items) WITH ORDINALITY AS gear(item, position)
          ) END AS equipment
        FROM characters c
        LEFT JOIN LATERAL (
          SELECT equipment AS items, fetched_at AS recorded_at, 1 AS priority
          FROM character_epic_soul_equipment
          WHERE server_id = c.server_id AND character_id = c.character_id
          UNION ALL
          (SELECT data->'equipment', observed_at, 0
           FROM character_section_history
           WHERE server_id = c.server_id AND character_id = c.character_id AND section = 'equipment'
           ORDER BY observed_at DESC LIMIT 1)
          ORDER BY recorded_at DESC, priority DESC LIMIT 1
        ) AS latest ON TRUE
        WHERE c.adventure_id = ${adventureId}
          AND ${settledAdventureCharacter}
          AND (${activeAdventureCharacter} OR EXISTS (
            SELECT 1 FROM adventure_owners owner
            WHERE owner.adventure_id = c.adventure_id AND owner.account_id = ${accountId}
          ))
        ORDER BY c.fame DESC NULLS LAST, c.server_id, c.character_id
      `
    },

    findActive(accountId: bigint, adventureId: bigint) {
      return findActiveVerification(client, accountId, adventureId, now())
    },

    issueRetryAt(accountId: bigint) {
      return issueRetryAt(client, accountId, now())
    },

    issue(
      id: string,
      accountId: bigint,
      expected: AdventureIdentity,
      candidates: readonly ChallengeCandidate[]
    ) {
      return client.$transaction(async (transaction) => {
        if (!(await lockAccount(transaction, accountId))) {
          return { kind: 'accountMissing' } as const
        }

        if (!(await lockAdventure(transaction, expected.id))) {
          return { kind: 'identityChanged' } as const
        }
        const adventure = await transaction.adventure.findUniqueOrThrow({
          where: { id: expected.id },
          select: adventureSelect
        })
        const alreadyOwns = adventure.owner?.accountId === accountId
        if (alreadyOwns && (await ownerAnchorBelongs(transaction, adventure))) {
          return { kind: 'alreadyOwned' } as const
        }

        if (
          adventure.name !== expected.name ||
          ownerVersion(expected.owner) !== ownerVersion(adventure.owner) ||
          (!alreadyOwns && !(await ownerAnchorBelongs(transaction, adventure)))
        ) {
          return { kind: 'identityChanged' } as const
        }

        if (!alreadyOwns) {
          const sameNameCount = await transaction.adventure.count({
            where: { name: expected.name }
          })
          if (sameNameCount !== 1) {
            return { kind: 'identityChanged' } as const
          }
        }

        const createdAt = now()
        // 발급 당시 모험단과 소유자를 확인할 수 없는 이전 요청은 새 요청을 막지 않게 종료한다.
        await transaction.adventureVerification.updateMany({
          where: { adventureId: expected.id, issuedName: null, resolvedAt: null },
          data: { resolvedAt: createdAt }
        })
        const active = await findActiveVerification(transaction, accountId, expected.id, createdAt)
        if (active !== null) {
          return { kind: 'issued', challenge: active } as const
        }
        const retryAt = await issueRetryAt(transaction, accountId, createdAt)
        if (retryAt !== null) {
          return { kind: 'rateLimited', retryAt } as const
        }

        if (!(await canOwnAdventure(transaction, accountId, adventure.owner))) {
          return { kind: 'ownershipLimit' } as const
        }
        const identities = candidates.map(({ serverId, characterId }) => ({
          serverId,
          characterId
        }))
        const openCandidates = { resolvedAt: null, OR: identities } as const
        await transaction.adventureVerification.updateMany({
          where: { ...openCandidates, expiresAt: { lte: createdAt } },
          data: { resolvedAt: createdAt }
        })
        // 만료된 같은 계정의 요청이 다른 후보를 가리킬 수 있다.
        await transaction.adventureVerification.updateMany({
          where: {
            accountId,
            adventureId: expected.id,
            resolvedAt: null,
            expiresAt: { lte: createdAt }
          },
          data: { resolvedAt: createdAt }
        })
        const occupied = await transaction.adventureVerification.findMany({
          where: openCandidates,
          select: { serverId: true, characterId: true, slotId: true }
        })

        // 후보를 고른 뒤 발급 잠금을 얻기 전에 소유자가 제거할 수 있다.
        const eligibility = alreadyOwns ? Prisma.empty : Prisma.sql`AND ${activeAdventureCharacter}`

        for (const { slots, ...candidate } of candidates) {
          const busy = occupied.filter(
            (row) =>
              row.serverId === candidate.serverId && row.characterId === candidate.characterId
          )
          const slotId = slots.find((slot) => !busy.some((row) => row.slotId === slot))
          if (slotId === undefined) {
            continue
          }

          if (
            !(await characterBelongsToAdventure(transaction, expected.id, candidate, eligibility))
          ) {
            continue
          }
          const expiresAt = new Date(createdAt.getTime() + VERIFICATION_DURATION_MS)
          const challenge = await transaction.adventureVerification.create({
            data: {
              id,
              accountId,
              adventureId: expected.id,
              ...candidate,
              issuedName: adventure.name,
              issuedOwner: ownerVersion(adventure.owner),
              slotId,
              createdAt,
              expiresAt
            }
          })
          const cutoff = new Date(createdAt.getTime() - DAY_MS)
          await transaction.adventureVerification.deleteMany({
            where: { createdAt: { lte: cutoff } }
          })

          return { kind: 'issued', challenge } as const
        }

        return { kind: 'noCombination' } as const
      })
    },

    reserveAttempt(id: string, accountId: bigint) {
      return client.$transaction(async (transaction) => {
        const [locked] = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM adventure_verifications WHERE id = ${id}::uuid AND account_id = ${accountId}
          FOR UPDATE
        `
        if (locked === undefined) {
          return { kind: 'missing' } as const
        }
        const challenge = await transaction.adventureVerification.findUniqueOrThrow({
          where: { id },
          include: { adventure: { select: adventureSelect } }
        })
        const attemptedAt = now()
        if (
          challenge.issuedName === null ||
          challenge.resolvedAt !== null ||
          challenge.expiresAt <= attemptedAt
        ) {
          return { kind: 'missing' } as const
        }

        if (challenge.attemptCount >= ATTEMPT_LIMIT) {
          return { kind: 'attemptsExhausted', challenge } as const
        }

        if (challenge.lastAttemptAt !== null) {
          const retryAt = new Date(challenge.lastAttemptAt.getTime() + ATTEMPT_INTERVAL_MS)
          if (retryAt > attemptedAt) {
            return { kind: 'attemptTooSoon', challenge, retryAt } as const
          }
        }
        const attemptCount = challenge.attemptCount + 1
        const updated = await transaction.adventureVerification.update({
          where: { id },
          data: { lastAttemptAt: attemptedAt, attemptCount }
        })

        const { name: adventureName, owner } = challenge.adventure

        return {
          kind: 'reserved',
          challenge: { ...updated, adventureName, owner }
        } as const
      })
    },

    claim({ id, accountId, adventureId, attemptCount, observedAdventureName }: Claim) {
      return client.$transaction(async (transaction) => {
        if (!(await lockAccount(transaction, accountId))) {
          return { kind: 'accountMissing' } as const
        }

        await lockAdventureName(transaction, observedAdventureName)
        if (!(await lockAdventure(transaction, adventureId))) {
          return { kind: 'missing' } as const
        }
        const [locked] = await transaction.$queryRaw<{ id: string }[]>`
          SELECT id FROM adventure_verifications WHERE id = ${id}::uuid
          FOR UPDATE
        `
        if (locked === undefined) {
          return { kind: 'missing' } as const
        }
        const verifiedAt = now()
        const challenge = await transaction.adventureVerification.findUniqueOrThrow({
          where: { id }
        })
        if (
          challenge.accountId !== accountId ||
          challenge.adventureId !== adventureId ||
          challenge.attemptCount !== attemptCount ||
          challenge.resolvedAt !== null ||
          challenge.expiresAt <= verifiedAt
        ) {
          return { kind: 'missing' } as const
        }
        const adventure = await transaction.adventure.findUniqueOrThrow({
          where: { id: adventureId },
          select: adventureSelect
        })
        const alreadyOwns = adventure.owner?.accountId === accountId
        if (
          adventure.name !== observedAdventureName ||
          challenge.issuedName !== adventure.name ||
          challenge.issuedOwner !== ownerVersion(adventure.owner) ||
          (!alreadyOwns &&
            (await transaction.adventure.count({ where: { name: adventure.name } })) !== 1) ||
          !(await characterBelongsToAdventure(transaction, adventureId, challenge)) ||
          (!alreadyOwns && !(await ownerAnchorBelongs(transaction, adventure)))
        ) {
          return { kind: 'identityChanged' } as const
        }

        if (!(await canOwnAdventure(transaction, accountId, adventure.owner))) {
          return { kind: 'ownershipLimit' } as const
        }
        const ownership = {
          accountId,
          anchorServerId: challenge.serverId,
          anchorCharacterId: challenge.characterId,
          verifiedAt
        }
        await transaction.adventureNameCheck.deleteMany({ where: { adventureId } })
        await transaction.adventureOwner.upsert({
          where: { adventureId },
          create: { adventureId, ...ownership },
          update: ownership
        })
        await transaction.adventureSettings.deleteMany({
          where: { adventureId, accountId: { not: accountId } }
        })
        await transaction.adventureVerification.updateMany({
          where: { adventureId, resolvedAt: null },
          data: { resolvedAt: verifiedAt }
        })

        return { kind: 'claimed', adventureId, adventureName: adventure.name } as const
      })
    }
  }
}
