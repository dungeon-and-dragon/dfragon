import assert from 'node:assert/strict'
import test from 'node:test'
import {
  readItemAdoption,
  readJobSkillAdoption,
  readSetAdoption,
  readStatsSetting,
  replaceItemAdoption,
  replaceSetAdoption,
  updateStatsSetting
} from '../dist/index.js'
import { migratedDatabase, port } from './adoption-database.mjs'

const defaults = {
  skillTopCount: 500,
  setTopCount: 500,
  minFame: 117014,
  minSample: 20,
  skillChainTopCount: 5,
  lastPatchStartedAt: new Date('2026-12-02T20:00:00Z'),
  nightmareMergedRankingSize: 100,
  updatedAt: null
}

test('통계 설정 행이 없으면 기본값을 반환하고 잘못된 설정은 저장하지 않는다', async () => {
  const client = { statsSetting: { findUnique: async () => null } }
  assert.deepEqual(await readStatsSetting(client), defaults)
  await assert.rejects(updateStatsSetting(client, { ...defaults, minSample: 501 }), {
    name: 'ZodError'
  })
})

test('동일한 통계 설정을 읽고 동시에 생성하거나 수정하면 한 건만 저장한다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'stats_setting_conflict')
  let current = await readStatsSetting(client)
  assert.deepEqual(current, defaults)
  assert.equal(await client.statsSetting.count(), 0)

  for (const counts of [
    [300, 400],
    [600, 700]
  ]) {
    const writes = await Promise.all(
      counts.map((skillTopCount) => updateStatsSetting(client, { ...current, skillTopCount }))
    )
    assert.equal(writes.filter((saved) => saved === null).length, 1)
    const winner = writes.findIndex((saved) => saved !== null)
    const saved = writes[winner]
    assert.ok(saved.updatedAt instanceof Date)
    assert.ok(current.updatedAt === null || saved.updatedAt > current.updatedAt)
    assert.deepEqual(saved, {
      ...current,
      skillTopCount: counts[winner],
      updatedAt: saved.updatedAt
    })
    current = await readStatsSetting(client)
    assert.deepEqual(current, saved)
  }
})

test('스킬은 하한과 체인 상한을 적용하고 장비는 명성 표본과 상위 표본을 따로 센다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'stats_setting_samples')
  const job = { jobId: 'job', jobGrowId: 'grow' }
  const computedAt = new Date('2026-12-10T00:00:00Z')
  const adventure = await client.adventure.create({ data: { name: '합성모험단' } })
  await client.$executeRaw`
    INSERT INTO characters (server_id, character_id, character_name, adventure_id, level, job_id, job_grow_id, job_grow_name, fame, sets_fetched_at)
    SELECT 'cain', n::text, '합성' || n, ${adventure.id}, 115, 'job', 'grow', '眞 합성전직', 120000 + n, ${computedAt}
    FROM generate_series(1, 4) n`
  await client.$executeRaw`
    INSERT INTO character_skill_styles (server_id, character_id, job_id, job_grow_id, skills, evolutions, enhancements, chain, fetched_at)
    SELECT server_id, character_id, job_id, job_grow_id, '[]', '[]', '[]',
      jsonb_build_array(character_id, null, null, null), ${computedAt} FROM characters`

  const skills = await readJobSkillAdoption(client, job, {
    topCount: 3,
    minFame: 120003,
    chainTopCount: 1
  })
  assert.equal(skills.sampleSize, 2)
  assert.equal(skills.minFame, 120003)
  assert.equal(skills.chains.length, 1)

  const filter = {
    computedAt,
    maleCrusader: { jobId: 'other', jobGrowId: 'other' },
    topCount: 3,
    minFame: 120003
  }
  await replaceSetAdoption(client, filter)
  await replaceItemAdoption(client, filter)
  for (const read of [readSetAdoption, readItemAdoption]) {
    assert.equal((await read(client, { sample: 'all' })).sampleSize, 4)
    assert.equal((await read(client, { sample: 'top' })).sampleSize, 3)
    assert.equal((await read(client, { sample: 'fame' })).sampleSize, 2)
  }
})
