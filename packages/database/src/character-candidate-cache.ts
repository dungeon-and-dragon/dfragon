import type { DatabaseClient } from './client.js'

export interface StoredCharacterCandidateCache {
  candidates: unknown
  expiresAt: Date
}

export interface CharacterCandidateCacheEntry {
  candidates: readonly unknown[]
  fetchedAt: Date
  expiresAt: Date
}

const EXPIRED_CANDIDATE_CLEANUP_LIMIT = 100

export async function readCharacterCandidateCache(
  client: DatabaseClient,
  characterName: string,
  now: Date
): Promise<StoredCharacterCandidateCache | null> {
  const rows = await client.$queryRaw<StoredCharacterCandidateCache[]>`
    SELECT candidates, expires_at AS "expiresAt"
    FROM character_candidate_cache
    WHERE character_name = ${characterName} AND expires_at > ${now}`
  const stored = rows[0] ?? null

  return stored
}

export async function writeCharacterCandidateCache(
  client: DatabaseClient,
  characterName: string,
  { candidates, fetchedAt, expiresAt }: CharacterCandidateCacheEntry,
  signal: AbortSignal
): Promise<boolean> {
  signal.throwIfAborted()

  return client.$transaction(async (transaction) => {
    signal.throwIfAborted()
    const written = await transaction.$executeRaw`
      INSERT INTO character_candidate_cache (character_name, candidates, fetched_at, expires_at)
      VALUES (${characterName}, ${JSON.stringify(candidates)}::jsonb, ${fetchedAt}, ${expiresAt})
      ON CONFLICT (character_name) DO UPDATE SET
        candidates = EXCLUDED.candidates,
        fetched_at = EXCLUDED.fetched_at,
        expires_at = EXCLUDED.expires_at
      WHERE character_candidate_cache.fetched_at < EXCLUDED.fetched_at`
    signal.throwIfAborted()
    await transaction.$executeRaw`
      WITH expired AS (
        SELECT character_name
        FROM character_candidate_cache
        WHERE expires_at <= ${new Date()}
        ORDER BY expires_at
        LIMIT ${EXPIRED_CANDIDATE_CLEANUP_LIMIT}
        FOR UPDATE SKIP LOCKED
      )
      DELETE FROM character_candidate_cache AS cache
      USING expired
      WHERE cache.character_name = expired.character_name`
    // 모든 요청이 저장 도중 취소되면 결과를 commit하지 않는다.
    signal.throwIfAborted()

    return written > 0
  })
}
