import { z } from 'zod'

export const itemSchema = z.object({
  itemId: z.string(),
  itemName: z.string(),
  itemRarity: z.string().nullable().catch(null)
})

export type ChangedItem = z.output<typeof itemSchema>

// 형태가 다른 항목 하나 때문에 섹션 전체의 변경점을 잃지 않게 항목마다 따로 읽는다.
export function parseEach<T>(schema: z.ZodType<T>, values: readonly unknown[]): T[] {
  return values.flatMap((value) => {
    const parsed = schema.safeParse(value)

    if (!parsed.success) {
      return []
    }

    return [parsed.data]
  })
}

export function byKey<T, K>(values: readonly T[], key: (value: T) => K): Map<K, T> {
  return new Map(values.map((value) => [key(value), value]))
}

export function orderedKeys<K, T>(current: Map<K, T>, previous: Map<K, T>): K[] {
  const added = [...previous.keys()].filter((key) => !current.has(key))

  return [...current.keys(), ...added]
}

export function namedItem(item: ChangedItem): ChangedItem {
  return { itemId: item.itemId, itemName: item.itemName, itemRarity: item.itemRarity }
}
