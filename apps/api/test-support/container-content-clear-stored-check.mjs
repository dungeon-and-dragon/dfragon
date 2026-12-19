import assert from 'node:assert/strict'
import { createDatabaseClient, readDatabaseConfiguration } from '@dfragon/database'
import { ClearSampleLoader } from '@dfragon/server-core/application/content-clears/index.js'
import { CLEAR_CONTENTS, CLEAR_LEGIONS } from '@dfragon/server-core/domain/content-clears/index.js'
import { DatabaseClearStatsRepository } from '@dfragon/server-core/infrastructure/database/index.js'
import { ClearStatsService } from './dist/application/content-clears/service.js'

class ComputingRepository extends DatabaseClearStatsRepository {
  async readContentWeekSamples() {
    return null
  }

  async readOverviewSamples() {
    return null
  }
}

class StoredSampleRepository extends DatabaseClearStatsRepository {
  async readContentJobFames() {
    assert.fail('저장한 주를 다시 계산하면 안 된다')
  }

  async readFames() {
    assert.fail('저장한 주를 다시 계산하면 안 된다')
  }
}

const client = createDatabaseClient(readDatabaseConfiguration(process.env))
try {
  // 앞 단계가 만든 합성 기록으로 아카이브에 남은 레이드, 레기온, 개요 집계를 준비한다.
  const repository = new DatabaseClearStatsRepository(client)
  const loader = new ClearSampleLoader(repository)
  const weekStart = new Date('2026-11-05T06:00:00+09:00')
  const computedAt = new Date('2026-11-20T07:00:00+09:00')
  const populations = await repository.readPopulations()
  const contents = [...CLEAR_CONTENTS, ...CLEAR_LEGIONS]

  for (const contentId of ['michaela-hard', 'legion-venus']) {
    const content = contents.find(({ id }) => id === contentId)
    const population = populations.find(
      (row) => row.contentId === contentId && row.weekStart.getTime() === weekStart.getTime()
    )
    assert.ok(content && population?.closed)
    const samples = await loader.loadContent(content, population)
    await client.contentClearWeekSample.create({
      data: { contentId, weekStart, samples, computedAt }
    })
  }

  const samples = await loader.loadOverview(weekStart)
  await client.contentClearOverviewSample.create({ data: { weekStart, samples, computedAt } })

  const ignoreRefreshFailure = () => {}
  const computed = new ClearStatsService(new ComputingRepository(client), ignoreRefreshFailure)
  const stored = new ClearStatsService(new StoredSampleRepository(client), ignoreRefreshFailure)
  assert.deepEqual(
    await stored.contentStats('michaela-hard', '2026-11-05'),
    await computed.contentStats('michaela-hard', '2026-11-05')
  )
  assert.deepEqual(
    await stored.contentStats('legion-venus', '2026-11-05'),
    await computed.contentStats('legion-venus', '2026-11-05')
  )
  assert.deepEqual(await stored.overview('2026-11-05'), await computed.overview('2026-11-05'))
} finally {
  await client.$disconnect()
}
