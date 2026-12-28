import type { DatabaseTransaction } from './client.js'

export type ItemCatalogDetail = {
  itemId: string
  data: unknown
  fetchedAt: Date
}

export type ItemCatalogDetailInput = {
  itemId: string
  data: Record<string, unknown>
  fetchedAt: Date
}

export async function readItemCatalogDetails(
  client: DatabaseTransaction,
  itemIds: readonly string[],
  since: Date
): Promise<ItemCatalogDetail[]> {
  if (!itemIds.length) {
    return []
  }

  return client.itemCatalogDetail.findMany({
    where: { itemId: { in: [...new Set(itemIds)] }, fetchedAt: { gt: since } }
  })
}

export async function recordItemCatalogDetails(
  client: DatabaseTransaction,
  entries: readonly ItemCatalogDetailInput[]
): Promise<void> {
  if (!entries.length) {
    return
  }

  const latest = new Map<string, ItemCatalogDetailInput>()
  for (const entry of entries) {
    const previous = latest.get(entry.itemId)
    if (previous === undefined || entry.fetchedAt > previous.fetchedAt) {
      latest.set(entry.itemId, entry)
    }
  }

  // 여러 배치가 같은 아이템을 갱신해도 각 행을 같은 순서로 잠근다.
  await client.$executeRaw`
    INSERT INTO "item_catalog_details" AS detail ("item_id", "data", "fetched_at")
    SELECT entry."itemId", entry."data", entry."fetchedAt"
    FROM jsonb_to_recordset(${JSON.stringify([...latest.values()])}::jsonb)
      AS entry("itemId" TEXT, "data" JSONB, "fetchedAt" TIMESTAMPTZ(3))
    ORDER BY entry."itemId" COLLATE "C"
    ON CONFLICT ("item_id") DO UPDATE SET
      "data" = EXCLUDED."data",
      "fetched_at" = EXCLUDED."fetched_at"
    WHERE EXCLUDED."fetched_at" > detail."fetched_at"
  `
}
