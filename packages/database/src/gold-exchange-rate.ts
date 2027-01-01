import type { DatabaseClient } from './client.js'

export type GoldExchangeRate = {
  wonPerMillionGold: number
  sampleCount: number
  checkedAt: string
}

export async function reserveGoldExchangeRate(
  client: DatabaseClient,
  slug: string,
  scheduledAt: Date,
  trigger: 'schedule' | 'manual'
): Promise<boolean> {
  const count = await client.$executeRaw`
    INSERT INTO gold_exchange_rates (slug, scheduled_at)
    SELECT ${slug}, ${scheduledAt.toISOString()}::timestamptz
    WHERE ${trigger} = 'schedule'
       OR NOT EXISTS (SELECT 1 FROM gold_exchange_rates WHERE slug = ${slug})
    ON CONFLICT (slug, scheduled_at) DO NOTHING`

  return count === 1
}

export function saveGoldExchangeRate(
  client: DatabaseClient,
  slug: string,
  scheduledAt: Date,
  rate: GoldExchangeRate
): Promise<number> {
  return client.$executeRaw`
    UPDATE gold_exchange_rates
    SET won_per_million_gold = ${rate.wonPerMillionGold}, sample_count = ${rate.sampleCount},
        checked_at = ${rate.checkedAt}::timestamptz
    WHERE slug = ${slug} AND scheduled_at = ${scheduledAt.toISOString()}::timestamptz
      AND checked_at IS NULL`
}

export async function readGoldExchangeRate(
  client: DatabaseClient,
  slug: string,
  startsAt: Date,
  endsAt: Date
): Promise<GoldExchangeRate | null> {
  const [rate = null] = await client.$queryRaw<GoldExchangeRate[]>`
    SELECT won_per_million_gold AS "wonPerMillionGold", sample_count AS "sampleCount",
      to_char(checked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "checkedAt"
    FROM gold_exchange_rates
    WHERE slug = ${slug} AND scheduled_at >= ${startsAt.toISOString()}::timestamptz
      AND checked_at < ${endsAt.toISOString()}::timestamptz
    ORDER BY scheduled_at DESC
    LIMIT 1`

  return rate
}
