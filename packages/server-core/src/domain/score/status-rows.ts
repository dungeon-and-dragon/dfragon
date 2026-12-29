import { z } from 'zod'

export const statusRows = z.array(z.unknown())
const statusRow = z.object({ name: z.string(), value: z.number().nullable().catch(null) })

export function findStat(rows: unknown[], name: string) {
  for (const row of rows) {
    const stat = statusRow.safeParse(row)

    if (stat.data?.name !== name) {
      continue
    }

    if (stat.data.value === null) {
      return null
    }

    return { row, value: stat.data.value }
  }

  return null
}
