import {
  DEFAULT_STATS_SETTINGS,
  type StatsSettings,
  statsSettingsSchema
} from '@dfragon/lib/stats-settings'
import type { DatabaseClient } from './client.js'

export type StatsSetting = StatsSettings & { updatedAt: Date | null }

const id = 'default'

export async function readStatsSetting(client: DatabaseClient): Promise<StatsSetting> {
  const setting = await client.statsSetting.findUnique({ where: { id }, omit: { id: true } })

  if (setting === null) {
    return { ...structuredClone(DEFAULT_STATS_SETTINGS), updatedAt: null }
  }

  return setting
}

// 최초 저장은 행이 없을 때만, 이후 저장은 읽었던 버전이 남아 있을 때만 성공한다. 충돌하면 null을 반환한다.
export async function updateStatsSetting(
  client: DatabaseClient,
  { updatedAt, ...settings }: StatsSetting
): Promise<StatsSetting | null> {
  const data = statsSettingsSchema.parse(settings)
  const omit = { id: true } as const

  if (updatedAt === null) {
    const [created = null] = await client.statsSetting.createManyAndReturn({
      data: { id, ...data },
      skipDuplicates: true,
      omit
    })

    return created
  }

  // 같은 밀리초에 두 번 저장해도 다음 버전이 이전 버전과 달라야 한다.
  const next = new Date(Math.max(Date.now(), updatedAt.getTime() + 1))
  const [updated = null] = await client.statsSetting.updateManyAndReturn({
    where: { id, updatedAt },
    data: { ...data, updatedAt: next },
    omit
  })

  return updated
}
