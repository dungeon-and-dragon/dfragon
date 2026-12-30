import assert from 'node:assert/strict'
import test from 'node:test'
import { migratedDatabase, port } from './adoption-database.mjs'

test('통계 설정은 한 행만 허용하고 서울 시간대에서도 패치 기본 시각을 같은 순간으로 읽는다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'stats_setting_migration')
  await client.$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL TIME ZONE 'Asia/Seoul'`
    await tx.$executeRaw`INSERT INTO stats_settings (updated_at) VALUES (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`
    const { updatedAt, ...setting } = await tx.statsSetting.findUniqueOrThrow({
      where: { id: 'default' }
    })
    assert.ok(updatedAt instanceof Date)
    assert.deepEqual(setting, {
      id: 'default',
      skillTopCount: 500,
      setTopCount: 500,
      minFame: 117014,
      minSample: 20,
      skillChainTopCount: 5,
      lastPatchStartedAt: new Date('2026-12-03T05:00:00+09:00'),
      nightmareMergedRankingSize: 100
    })
  })

  const singleton = /stats_settings_singleton/
  await assert.rejects(
    client.$executeRaw`INSERT INTO stats_settings (id, updated_at) VALUES ('other', CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`,
    singleton
  )
})
