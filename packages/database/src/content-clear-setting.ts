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
  collected?: boolean
  shown?: boolean
  scoreBandMinPopulation?: number
  live?: boolean
}

export function readContentClearSettings(client: DatabaseClient): Promise<ContentClearSetting[]> {
  return client.contentClearSetting.findMany({ orderBy: { contentId: 'asc' } })
}

// 행이 없는 컨텐츠는 수집과 노출이 켜지고 실시간 집계는 꺼진 것으로 보므로, 처음 바꿀 때 바꾸지 않은 값은 그대로 만든다.
export function changeContentClearSetting(
  client: DatabaseClient,
  { contentId, collected, shown, scoreBandMinPopulation, live }: ContentClearSettingChange
): Promise<ContentClearSetting> {
  const updatedAt = new Date()

  return client.contentClearSetting.upsert({
    where: { contentId },
    create: {
      contentId,
      collected: collected ?? true,
      shown: shown ?? true,
      scoreBandMinPopulation: scoreBandMinPopulation ?? 0,
      live: live ?? false,
      updatedAt
    },
    update: { collected, shown, scoreBandMinPopulation, live, updatedAt }
  })
}
