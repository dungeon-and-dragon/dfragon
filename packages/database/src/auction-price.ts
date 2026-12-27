import { labItemBaseName } from '@dfragon/lib/lab-items'
import { isVariantGroupedKind, VARIANT_GROUPED_KINDS } from './lab-candidate-variant.js'
import type { DatabaseClient } from './client.js'

export type AuctionPriceEntry = {
  itemName: string
  itemId: string | null
  itemRarity: string | null
  unitPrice: number | null
  checkedAt: Date
}

export type LabItemPriceTarget = {
  baseName?: string
  itemName: string
  exchanged: boolean
  categories: string[]
  checkedAt: Date | null
}

// 같은 이름이 여러 묶음에 있으면, 한 묶음에서라도 재화 비용을 붙인 이름은 경매장에서 찾지 않는다.
export async function readLabItemPriceTargets(
  client: DatabaseClient
): Promise<LabItemPriceTarget[]> {
  const registered = await client.$queryRaw<LabItemPriceTarget[]>`
    SELECT i."item_name" AS "itemName",
      bool_or(i."currency_id" IS NOT NULL) AS "exchanged",
      array_agg(DISTINCT i."category" ORDER BY i."category") AS "categories",
      CASE WHEN bool_or(i."currency_id" IS NOT NULL) AND p."unit_price" IS NOT NULL
        THEN NULL ELSE p."checked_at" END AS "checkedAt"
    FROM "lab_items" i
    LEFT JOIN "auction_prices" p ON p."item_name" = i."item_name"
    GROUP BY i."item_name", p."unit_price", p."checked_at"
    ORDER BY i."item_name"`
  if (!registered.some(({ categories }) => categories.some(isVariantGroupedKind))) {
    return registered
  }

  const byName = new Map(registered.map((target) => [target.itemName, target]))
  const variants = await client.$queryRaw<
    { itemName: string; kind: string; checkedAt: Date | null }[]
  >`
    SELECT c."item_name" AS "itemName", c."kind", p."checked_at" AS "checkedAt"
    FROM "lab_candidates" c
    LEFT JOIN "auction_prices" p ON p."item_name" = c."item_name"
    WHERE c."kind" = ANY(${[...VARIANT_GROUPED_KINDS]}::text[])`
  for (const { itemName, kind, checkedAt } of variants) {
    const baseName = labItemBaseName(itemName)
    const base = byName.get(baseName)
    if (itemName === baseName || !base || !base.categories.includes(kind) || base.exchanged) {
      continue
    }

    const existing = byName.get(itemName)
    if (existing) {
      existing.baseName = baseName
    } else {
      registered.push({ itemName, baseName, categories: [kind], exchanged: false, checkedAt })
    }
  }

  return registered
}

export async function recordAuctionPrice(
  client: DatabaseClient,
  { itemName, itemId, itemRarity, unitPrice, checkedAt }: AuctionPriceEntry
): Promise<void> {
  const storedUnitPrice = unitPrice !== null ? BigInt(unitPrice) : null
  const price = { itemId, itemRarity, unitPrice: storedUnitPrice, checkedAt }

  // 최신 가격 행의 잠금을 먼저 잡아 같은 이름의 이력 판단과 저장을 직렬화한다.
  await client.$transaction([
    client.auctionPrice.upsert({
      where: { itemName },
      create: { itemName, ...price },
      update: price
    }),
    client.$executeRaw`
      INSERT INTO "auction_price_history" ("item_name", "item_id", "unit_price", "checked_at")
      SELECT ${itemName}, ${itemId}, ${storedUnitPrice}::bigint, ${checkedAt}
      WHERE NOT EXISTS (
        SELECT 1 FROM (
          SELECT "item_id", "unit_price", "checked_at"
          FROM "auction_price_history"
          WHERE "item_name" = ${itemName}
          ORDER BY "checked_at" DESC, "id" DESC
          LIMIT 1
        ) last
        WHERE last."item_id" IS NOT DISTINCT FROM ${itemId}
          AND last."unit_price" IS NOT DISTINCT FROM ${storedUnitPrice}::bigint
          AND last."checked_at" > ${checkedAt}::timestamptz - INTERVAL '24 hours'
      )`
  ])
}

export type AuctionPriceHistoryEntry = {
  id: number
  itemName: string
  itemId: string | null
  unitPrice: number | null
  checkedAt: Date
}

export async function readAuctionPriceHistory(
  client: DatabaseClient,
  itemName: string
): Promise<AuctionPriceHistoryEntry[]> {
  const rows = await client.auctionPriceHistory.findMany({
    where: { itemName },
    orderBy: [{ checkedAt: 'desc' }, { id: 'desc' }]
  })

  return rows.map(({ id, unitPrice, ...row }) => {
    const historyId = Number(id)
    const price = unitPrice !== null ? Number(unitPrice) : null

    return { ...row, id: historyId, unitPrice: price }
  })
}

export async function deleteAuctionPriceHistoryBefore(
  client: DatabaseClient,
  before: Date
): Promise<number> {
  const { count } = await client.auctionPriceHistory.deleteMany({
    where: { checkedAt: { lt: before } }
  })

  return count
}
