import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyMigrations,
  createDatabaseClient,
  type DatabaseConfiguration,
  recordItemDictionary
} from '@dfragon/database'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

// 실제 PostgreSQL에 날짜별 장비 채택률을 저장하고 API로 읽는다. 값은 모두 합성이며 Neople은 부르지 않는다.
const port = process.env.DFRAGON_TEST_API_DATABASE_PORT
const database = 'equipment_adoption_snapshot_api'
const admin: DatabaseConfiguration = {
  host: '127.0.0.1',
  port: Number(port),
  database: 'pool_test',
  username: 'pool_test',
  password: 'synthetic'
}

// Neople /df/jobs의 프리스트(남)와 眞 크루세이더 ID다.
const maleCrusader = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const computedAt = new Date('2026-12-02T21:00:00.000Z')
const equipmentSets = [{ setId: 'set-a', name: '합성 세트', count: 2 }]
const oathSets = [{ setId: 1, name: '합성 서약', count: 2, options: [{ name: null, count: 2 }] }]
const oathUpgrades = [{ step: 1, options: [{ name: '합성 진의', count: 2 }] }]

function adoption(sampleSize: number) {
  return {
    minFame: 117014,
    sampleSize,
    items: [
      {
        slotId: 'CREATURE',
        items: [{ itemId: 'creature-a', name: '합성 크리쳐', typeDetail: null, count: sampleSize }]
      },
      {
        slotId: 'WEAPON',
        items: [{ itemId: 'weapon-a', name: '합성 무기', typeDetail: '도', count: sampleSize }]
      }
    ],
    equipmentSets,
    oathSets,
    oathUpgrades
  }
}

test('세트, 아이템 선택 수는 snapshotDate를 주면 실제 DB의 그 날짜, 전직, 역할 저장분을 매일 집계와 같은 모양으로 준다', {
  skip: port === undefined
}, async (t) => {
  const client = createDatabaseClient(admin)
  await client.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`)
  await client.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  await client.$disconnect()

  const environment = {
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic-key',
    DB_HOST: admin.host,
    DB_PORT: port,
    DB_NAME: database,
    DB_USERNAME: admin.username,
    DB_PASSWORD: admin.password
  }

  const previous = { ...process.env }
  t.after(() => {
    process.env = previous
  })
  Object.assign(process.env, environment)
  await applyMigrations()

  const seed = createDatabaseClient({ ...admin, database })
  t.after(() => seed.$disconnect())
  await recordItemDictionary(seed, [
    {
      itemId: 'weapon-a',
      availableLevel: 115,
      itemType: '무기',
      itemTypeDetail: '도',
      itemRarity: '태초',
      setItemId: null,
      setItemName: null
    }
  ])
  const snapshotDate = new Date('2026-12-02T00:00:00Z')
  const all = adoption(2)
  const dealer = adoption(1)
  await seed.equipmentAdoptionDateSnapshot.createMany({
    data: [
      { ...maleCrusader, role: 'all', snapshotDate, computedAt, ...all },
      { ...maleCrusader, role: 'dealer', snapshotDate, computedAt, ...dealer }
    ]
  })

  const configuration = await readRuntimeConfiguration(environment)
  const runtimeOptions = createApiRuntimeOptions(configuration, testNeopleBudget())
  const { app } = await createApiHttpApp({ ...runtimeOptions, writeAccessLog: () => undefined })

  await app.listen(0, '127.0.0.1')
  t.after(() => app.close())
  const origin = await app.getUrl()
  const getJson = async (path: string) => {
    const response = await fetch(new URL(path, origin))
    const body = await response.json()

    return { status: response.status, body }
  }

  const job = `jobId=${maleCrusader.jobId}&jobGrowId=${maleCrusader.jobGrowId}`

  assert.deepEqual(await getJson(`/stats/items?${job}&snapshotDate=2026-12-02`), {
    status: 200,
    body: {
      computedAt: '2026-12-02T21:00:00.000Z',
      sampleSize: 2,
      slots: [
        {
          slotId: 'WEAPON',
          items: [
            {
              itemId: 'weapon-a',
              name: '합성 무기',
              typeDetail: '도',
              rarity: '태초',
              level: 115,
              count: 2
            }
          ]
        },
        {
          slotId: 'CREATURE',
          items: [
            {
              itemId: 'creature-a',
              name: '합성 크리쳐',
              typeDetail: null,
              rarity: null,
              level: null,
              count: 2
            }
          ]
        }
      ],
      oathUpgrades
    }
  })
  assert.deepEqual(await getJson(`/stats/sets?${job}&role=dealer&snapshotDate=2026-12-02`), {
    status: 200,
    body: {
      computedAt: '2026-12-02T21:00:00.000Z',
      sampleSize: 1,
      equipmentSets,
      oathSets,
      combos: []
    }
  })
  assert.deepEqual(await getJson(`/stats/sets?${job}&role=buffer&snapshotDate=2026-12-02`), {
    status: 200,
    body: { computedAt: null, sampleSize: 0, equipmentSets: [], oathSets: [], combos: [] }
  })
})
