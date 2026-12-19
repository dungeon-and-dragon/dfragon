import type { DatabaseClient } from './client.js'

export type ContentClearSetting = {
  contentId: string
  collected: boolean
  shown: boolean
  scoreBandMinPopulation: number
  live: boolean
  updatedAt: Date
}

export type ContentClearSettingChange = {
  contentId: string
  shown?: boolean
  scoreBandMinPopulation?: number
}

export function readContentClearSettings(client: DatabaseClient): Promise<ContentClearSetting[]> {
  return client.contentClearSetting.findMany({ orderBy: { contentId: 'asc' } })
}

export function changeContentClearSetting(
  client: DatabaseClient,
  { contentId, shown, scoreBandMinPopulation }: ContentClearSettingChange
): Promise<ContentClearSetting> {
  const updatedAt = new Date()

  return client.contentClearSetting.upsert({
    where: { contentId },
    create: {
      contentId,
      shown: shown ?? true,
      scoreBandMinPopulation: scoreBandMinPopulation ?? 0,
      updatedAt
    },
    update: { shown, scoreBandMinPopulation, updatedAt }
  })
}
