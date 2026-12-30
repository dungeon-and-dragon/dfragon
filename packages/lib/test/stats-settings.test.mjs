import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_STATS_SETTINGS,
  isPatchStarted,
  statsSettingsSchema
} from '@dfragon/lib/stats-settings'

test('통계 설정은 상위 표본과 같은 최소 표본, 체인 개수와 명성 하한 0을 허용한다', () => {
  const lower = {
    skillTopCount: 1,
    setTopCount: 1,
    minFame: 0,
    minSample: 1,
    skillChainTopCount: 1,
    lastPatchStartedAt: new Date('2026-12-02T20:00:00Z'),
    nightmareMergedRankingSize: 1
  }
  const upper = {
    ...lower,
    skillTopCount: 1000,
    setTopCount: 1000,
    minSample: 1000,
    skillChainTopCount: 20,
    nightmareMergedRankingSize: 100
  }

  assert.deepEqual(statsSettingsSchema.parse(lower), lower)
  assert.deepEqual(statsSettingsSchema.parse(upper), upper)
})

test('통계 설정은 범위 밖의 수와 잘못된 시각을 거부한다', () => {
  const invalid = {
    skillTopCount: [0, 1001, 30.5],
    setTopCount: [0, 1001, 3.5],
    minFame: [-1, 0.5],
    minSample: [0, 501, 1.5],
    skillChainTopCount: [0, 21, 2.5],
    lastPatchStartedAt: [new Date(Number.NaN), new Date('2999-01-01T00:00:00Z')],
    nightmareMergedRankingSize: [0, 101, 2.5]
  }

  for (const [field, values] of Object.entries(invalid)) {
    for (const value of values) {
      const result = statsSettingsSchema.safeParse({ ...DEFAULT_STATS_SETTINGS, [field]: value })
      assert.equal(result.success, false, `${field} = ${value}`)
      assert.deepEqual(result.error.issues[0].path, [field])
    }
  }

  const result = statsSettingsSchema.safeParse({
    ...DEFAULT_STATS_SETTINGS,
    skillTopCount: 4,
    minSample: 4,
    skillChainTopCount: 5
  })
  assert.equal(result.success, false)
  assert.deepEqual(result.error.issues[0].path, ['skillChainTopCount'])
})

test('패치 시작 시각은 현재 시각까지 허용한다', () => {
  const now = new Date('2026-12-02T20:00:00Z')
  assert.equal(isPatchStarted(new Date('2026-12-03T05:00:00+09:00'), now), true)
  assert.equal(isPatchStarted(new Date('2026-12-03T05:00:00.001+09:00'), now), false)
})
