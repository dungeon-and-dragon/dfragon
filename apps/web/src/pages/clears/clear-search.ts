import { z } from 'zod'

export type ClearSearch = { content?: string; week?: string }

export type ClearDetailSearch = { stage?: string; week?: string }

export type NightmareTab = 1 | 2

type NightmareSearch = { tab?: NightmareTab; week?: string }

const weekSchema = z.iso.date().optional().catch(undefined)

const searchSchema = z.object({
  content: z.string().optional().catch(undefined),
  week: weekSchema
})

const detailSearchSchema = z.object({
  stage: z.string().optional().catch(undefined),
  week: weekSchema
})

const nightmareSearchSchema = z.object({
  tab: z.literal([1, 2]).optional().catch(undefined),
  week: weekSchema
})

export function parseClearSearch(search: Record<string, unknown>): ClearSearch {
  const { content, week } = searchSchema.parse(search)

  return { content, week }
}

export function parseClearDetailSearch(search: Record<string, unknown>): ClearDetailSearch {
  const { stage, week } = detailSearchSchema.parse(search)

  return { stage, week }
}

export function parseNightmareSearch(search: Record<string, unknown>): NightmareSearch {
  return nightmareSearchSchema.parse(search)
}

export function nightmareSearchOf(group: string, week?: string): NightmareSearch | undefined {
  if (group === 'nightmare') {
    return { week }
  }

  if (group === 'astaroth') {
    return { tab: 2, week }
  }

  return undefined
}
