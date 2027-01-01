import type { PackageQuote } from '@dfragon/lib/package-analysis'
import type { DatabaseClient } from './client.js'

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
