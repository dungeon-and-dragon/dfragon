import type { PackageQuote, PackageQuoteHistoryEntry } from '@dfragon/lib/package-analysis'
import type { DatabaseClient } from './client.js'

export type PackageQuoteHistoryQuery = {
  from?: Date
  to?: Date
}

export function readPackageQuotes(client: DatabaseClient, slug: string, revision: string) {
  return client.$queryRaw<PackageQuote[]>`
    SELECT market_id AS "marketId", kind, gold,
      to_char(checked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "checkedAt"
    FROM package_market_quotes WHERE slug=${slug} AND revision=${revision}`
}

export function savePackageQuotes(
  client: DatabaseClient,
  slug: string,
  revision: string,
  quotes: PackageQuote[]
) {
  // 등록가와 거래가는 별도로 갱신한다. 늦게 끝난 이전 작업은 최신 시세를 덮어쓰지 않는다.
  return client.$executeRaw`
    INSERT INTO package_market_quotes (slug, revision, market_id, kind, gold, checked_at)
    SELECT ${slug}, ${revision}, "marketId", kind, gold, "checkedAt"
    FROM jsonb_to_recordset(${JSON.stringify(quotes)}::jsonb)
      AS q("marketId" text, kind text, gold double precision, "checkedAt" timestamptz)
    ON CONFLICT (slug,revision,market_id,kind) DO UPDATE
    SET gold=excluded.gold, checked_at=excluded.checked_at
    WHERE package_market_quotes.checked_at < excluded.checked_at`
}

export function savePackageQuotesWithHistory(
  client: DatabaseClient,
  slug: string,
  revision: string,
  scheduledAt: Date,
  quotes: PackageQuote[]
) {
  const payload = JSON.stringify(quotes)

  return client.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO package_market_quotes (slug, revision, market_id, kind, gold, checked_at)
      SELECT ${slug}, ${revision}, "marketId", kind, gold, "checkedAt"
      FROM jsonb_to_recordset(${payload}::jsonb)
        AS q("marketId" text, kind text, gold double precision, "checkedAt" timestamptz)
      ON CONFLICT (slug, revision, market_id, kind) DO UPDATE
      SET gold = excluded.gold, checked_at = excluded.checked_at
      WHERE package_market_quotes.checked_at < excluded.checked_at`

    return tx.$executeRaw`
      INSERT INTO package_market_quote_history (
        slug, revision, market_id, kind, scheduled_at, gold, checked_at
      )
      SELECT ${slug}, ${revision}, "marketId", kind, ${scheduledAt}, gold, "checkedAt"
      FROM jsonb_to_recordset(${payload}::jsonb)
        AS q("marketId" text, kind text, gold double precision, "checkedAt" timestamptz)
      ON CONFLICT (slug, revision, market_id, kind, scheduled_at) DO UPDATE
      SET gold = excluded.gold, checked_at = excluded.checked_at
      WHERE package_market_quote_history.checked_at < excluded.checked_at`
  })
}

export function readPackageQuoteHistory(
  client: DatabaseClient,
  slug: string,
  revision: string,
  options: PackageQuoteHistoryQuery = {}
) {
  const from = options.from ?? null
  const to = options.to ?? null

  return client.$queryRaw<PackageQuoteHistoryEntry[]>`
    SELECT
      market_id AS "marketId",
      kind,
      gold,
      to_char(scheduled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "scheduledAt",
      to_char(checked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "checkedAt"
    FROM package_market_quote_history
    WHERE slug = ${slug}
      AND revision = ${revision}
      AND (${from}::timestamptz IS NULL OR scheduled_at >= ${from})
      AND (${to}::timestamptz IS NULL OR scheduled_at < ${to})
    ORDER BY scheduled_at ASC, market_id ASC, kind ASC`
}
