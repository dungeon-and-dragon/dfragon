import assert from 'node:assert/strict'
import test from 'node:test'
import { simulatorCatalogSeed } from '@dfragon/lib/simulator-catalog'
import {
  listSimulatorCatalogItems,
  saveSimulatorCatalogItem,
  seedSimulatorCatalogItems
} from '../dist/index.js'
import { migratedDatabase, port } from './adoption-database.mjs'

test('초기 카탈로그 재적재는 기존 항목과 적용 범위를 보존하고 새 항목만 넣는다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'simulator_catalog_seed')
  const seed = simulatorCatalogSeed()
  const existing = seed.find(({ kind, scopes }) => kind === 'platinum' && scopes.length > 1)
  assert.ok(existing)
  const [scope] = existing.scopes
  const edited = {
    ...existing,
    itemName: '운영자가 지정한 엠블렘',
    enabled: false,
    scopes: [scope]
  }
  await saveSimulatorCatalogItem(client, edited)

  assert.equal(await seedSimulatorCatalogItems(client, seed), seed.length - 1)
  assert.equal(await seedSimulatorCatalogItems(client, seed), 0)
  const rows = await listSimulatorCatalogItems(client)
  const byId = new Map(rows.map((row) => [row.id, row]))
  assert.equal(byId.size, seed.length)
  for (const entry of seed) {
    assert.deepEqual(byId.get(entry.id), entry.id === edited.id ? edited : entry)
  }
})
