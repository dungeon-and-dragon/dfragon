import { settledAdventureCharacter } from './adventure-guild.js'
import {
  ownerVersion,
  recordMemberAdventureName,
  withAdventureNameLocks
} from './adventure-identity.js'
import { applyConfirmedAdventureName, lockAdventure } from './character.js'
import type { DatabaseClient, DatabaseTransaction } from './client.js'
import { Prisma } from './generated/prisma/client.js'

const MINUTE_MS = 60_000
const LEASE_MS = 2 * MINUTE_MS
const RETRY_MS = MINUTE_MS
const UNCHANGED_INTERVAL_MS = MINUTE_MS
const MISSING_INTERVAL_MS = 60 * MINUTE_MS

export interface AdventureNameCheck {
  adventureId: bigint
  ownerVersion: string
  serverId: string
  characterId: string
  observedAt: Date
  startedAt: Date
}

export type AdventureNameResult =
  | { kind: 'observed'; adventureName: string; observedAt: Date }
  | { kind: 'missing' | 'retry' }

export async function takeAdventureNameCheck(client: DatabaseClient, now = new Date()) {
  const expiresAt = new Date(now.getTime() + LEASE_MS)
  const [check] = await client.$queryRaw<AdventureNameCheck[]>`
    WITH next AS (
      SELECT adventure_id FROM adventure_name_checks
      WHERE due_at <= ${now} ORDER BY due_at, adventure_id LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE adventure_name_checks q SET started_at = ${now}, due_at = ${expiresAt}
    FROM next JOIN adventure_owners o USING (adventure_id)
    WHERE q.adventure_id = next.adventure_id
    RETURNING q.adventure_id AS "adventureId", q.owner_version AS "ownerVersion",
      q.observed_at AS "observedAt", q.started_at AS "startedAt",
      o.anchor_server_id AS "serverId", o.anchor_character_id AS "characterId"
  `

  return check
}

export async function finishAdventureNameCheck(
  client: DatabaseClient,
  check: AdventureNameCheck,
  result: AdventureNameResult,
  now = new Date()
) {
  const { adventureId, startedAt, serverId, characterId } = check
  const name = result.kind === 'observed' ? result.adventureName : undefined
  await withAdventureNameLocks(client, name, async (transaction) => {
    const stored = await lockAdventure(transaction, adventureId)
    const [current] = await transaction.$queryRaw<{ observedAt: Date }[]>`
      SELECT observed_at AS "observedAt" FROM adventure_name_checks
      WHERE adventure_id = ${adventureId} AND owner_version = ${check.ownerVersion}
        AND started_at = ${startedAt} FOR UPDATE
    `
    if (stored === undefined || current === undefined) {
      return
    }
    const owner = await transaction.adventureOwner.findUnique({ where: { adventureId } })
    const [anchor] = await transaction.$queryRaw<{ characterId: string }[]>`
      SELECT c.character_id AS "characterId" FROM characters c
      WHERE c.adventure_id = ${adventureId} AND c.server_id = ${serverId}
        AND c.character_id = ${characterId} AND ${settledAdventureCharacter}
      FOR SHARE
    `
    const where = { adventureId }
    const confirmedAt = stored.nameObservedAt
    const alreadyConfirmed =
      confirmedAt !== null &&
      confirmedAt >= current.observedAt &&
      (result.kind !== 'observed' || confirmedAt >= result.observedAt)
    if (
      owner === null ||
      ownerVersion(owner) !== check.ownerVersion ||
      owner.anchorServerId !== serverId ||
      owner.anchorCharacterId !== characterId ||
      anchor === undefined ||
      alreadyConfirmed
    ) {
      await transaction.adventureNameCheck.delete({ where })

      return
    }

    if (
      result.kind === 'retry' ||
      (result.kind === 'observed' &&
        (result.observedAt < current.observedAt || result.observedAt <= owner.verifiedAt))
    ) {
      const dueAt =
        result.kind === 'retry'
          ? new Date(now.getTime() + RETRY_MS)
          : new Date(Math.max(now.getTime(), current.observedAt.getTime()))
      await transaction.adventureNameCheck.update({ where, data: { startedAt: null, dueAt } })

      return
    }

    if (result.kind === 'observed') {
      await applyConfirmedAdventureName(
        transaction,
        stored,
        result.adventureName,
        result.observedAt,
        true
      )
      if (result.adventureName !== stored.name) {
        await transaction.adventureNameCheck.delete({ where })

        return
      }
    }
    const interval = result.kind === 'missing' ? MISSING_INTERVAL_MS : UNCHANGED_INTERVAL_MS
    const retryAfter = new Date(now.getTime() + interval)
    await transaction.adventureNameCheck.update({
      where,
      data: { startedAt: null, dueAt: null, retryAfter }
    })
  })
}

interface AdventureNameCandidate {
  adventureId: bigint
  suggestedName: string
  observedAt: Date
}

function findCandidates(client: DatabaseTransaction, condition: Prisma.Sql) {
  return client.$queryRaw<AdventureNameCandidate[]>`
    SELECT DISTINCT ON (a.id) a.id AS "adventureId", latest.adventure_name AS "suggestedName",
      latest.observed_at AS "observedAt"
    FROM adventure_owners o JOIN adventures a ON a.id = o.adventure_id
    JOIN characters c ON c.adventure_id = a.id
    LEFT JOIN adventure_name_checks q ON q.adventure_id = a.id
    CROSS JOIN LATERAL (
      SELECT adventure_name, observed_at FROM character_basic_history
      WHERE server_id = c.server_id AND character_id = c.character_id
      ORDER BY observed_at DESC LIMIT 1
    ) latest
    WHERE ${condition} AND ${settledAdventureCharacter} AND latest.adventure_name <> a.name
      AND latest.observed_at > o.verified_at
      AND (a.name_observed_at IS NULL OR latest.observed_at > a.name_observed_at)
      AND (q.observed_at IS NULL OR latest.observed_at > q.observed_at)
    ORDER BY a.id, latest.observed_at DESC, c.server_id, c.character_id
  `
}

export function readAdventureNameCandidates(client: DatabaseClient) {
  return findCandidates(client, Prisma.sql`TRUE`)
}

export function enqueueAdventureNameCandidate(client: DatabaseClient, adventureId: bigint) {
  return client.$transaction(async (transaction) => {
    await lockAdventure(transaction, adventureId)
    const [candidate] = await findCandidates(transaction, Prisma.sql`a.id = ${adventureId}`)
    const owner = await transaction.adventureOwner.findUnique({ where: { adventureId } })
    if (candidate === undefined || owner === null) {
      return false
    }

    await recordMemberAdventureName(
      transaction,
      adventureId,
      owner,
      candidate.suggestedName,
      candidate.observedAt,
      true
    )

    return true
  })
}
