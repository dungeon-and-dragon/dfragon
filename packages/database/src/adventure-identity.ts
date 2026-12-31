import type { DatabaseClient, DatabaseTransaction } from './client.js'

export interface OwnerProof {
  readonly accountId: bigint
  readonly anchorServerId: string
  readonly anchorCharacterId: string
  readonly verifiedAt: Date
}

export function ownerVersion(owner: OwnerProof | null): string | null {
  if (owner === null) {
    return null
  }

  return JSON.stringify([
    owner.accountId.toString(),
    owner.anchorServerId,
    owner.anchorCharacterId,
    owner.verifiedAt
  ])
}

// 소유권이 사라진 뒤에도 이전 캐시가 미인증 모험단의 새 관측으로 처리되지 않게 한다.
export async function endAdventureOwnership(transaction: DatabaseTransaction, adventureId: bigint) {
  const now = new Date()
  await transaction.$executeRaw`
    UPDATE adventures SET name_observed_at = GREATEST(name_observed_at, ${now})
    WHERE id = ${adventureId}
  `
  await transaction.adventureVerification.updateMany({
    where: { adventureId, resolvedAt: null },
    data: { resolvedAt: now }
  })
  await transaction.adventureOwner.delete({ where: { adventureId } })
}

const adventureLockNamespace = 1176

export async function lockAdventureName(transaction: DatabaseTransaction, name: string) {
  await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${adventureLockNamespace}::int, hashtext(${name}))`
}

const characterAdventureLockNamespace = 1177

class PendingNameBusy extends Error {
  constructor(readonly adventureName: string) {
    super('Pending adventure name is locked')
  }
}

export async function lockPendingName(transaction: DatabaseTransaction, name: string) {
  // 이미 모험단 행을 잠근 상태라 여기서 다른 이름 잠금을 기다리면 인증 확정과 교착될 수 있다.
  const [{ locked }] = await transaction.$queryRaw<{ locked: boolean }[]>`
    SELECT pg_try_advisory_xact_lock(${adventureLockNamespace}::int, hashtext(${name})) AS locked
  `
  if (!locked) {
    throw new PendingNameBusy(name)
  }
}

export async function withAdventureNameLocks(
  client: DatabaseClient,
  name: string | undefined,
  action: (transaction: DatabaseTransaction) => Promise<void>,
  character?: { serverId: string; characterId: string }
) {
  const names = new Set<string>()
  if (name !== undefined) {
    names.add(name)
  }
  for (;;) {
    try {
      await client.$transaction(async (transaction) => {
        if (character !== undefined) {
          const key = `${character.serverId}:${character.characterId}`
          await transaction.$executeRaw`SELECT pg_advisory_xact_lock(${characterAdventureLockNamespace}::int, hashtext(${key}))`
        }
        for (const target of [...names].sort()) {
          await lockAdventureName(transaction, target)
        }
        await action(transaction)
      })

      return
    } catch (error) {
      if (!(error instanceof PendingNameBusy)) {
        throw error
      }
      // 충돌한 이름까지 먼저 잠근 뒤 소속과 최신 관측을 다시 읽는다.
      names.add(error.adventureName)
    }
  }
}

export async function recordMemberAdventureName(
  transaction: DatabaseTransaction,
  adventureId: bigint,
  owner: OwnerProof,
  suggestedName: string,
  observedAt: Date,
  needsCheck: boolean
) {
  const version = ownerVersion(owner)
  const dueAt = needsCheck ? new Date() : null
  // 이름이 같아도 최신 관측은 남기고, 진행 중인 확인이나 재시도의 기한은 유지한다.
  await transaction.$executeRaw`
    INSERT INTO adventure_name_checks AS checks
      (adventure_id, owner_version, suggested_name, observed_at, due_at)
    VALUES (${adventureId}, ${version}, ${suggestedName}, ${observedAt}, ${dueAt})
    ON CONFLICT (adventure_id) DO UPDATE
    SET owner_version = EXCLUDED.owner_version,
        suggested_name = EXCLUDED.suggested_name,
        observed_at = EXCLUDED.observed_at,
        due_at = CASE WHEN checks.owner_version <> EXCLUDED.owner_version THEN EXCLUDED.due_at
                      WHEN EXCLUDED.due_at IS NULL THEN checks.due_at
                      ELSE COALESCE(checks.due_at, GREATEST(checks.retry_after, EXCLUDED.due_at)) END,
        started_at = CASE WHEN checks.owner_version = EXCLUDED.owner_version THEN checks.started_at END
    WHERE checks.owner_version <> EXCLUDED.owner_version OR checks.observed_at <= EXCLUDED.observed_at
  `
}
