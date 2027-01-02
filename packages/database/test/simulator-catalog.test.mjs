import assert from 'node:assert/strict'
import test from 'node:test'
import { simulatorArtifactDefaults, simulatorCatalogSeed } from '@dfragon/lib/simulator-catalog'
import {
  listSimulatorCatalogItems,
  saveSimulatorCatalogItem,
  seedSimulatorCatalogItems
} from '../dist/index.js'
import { migratedDatabase, port } from './adoption-database.mjs'

test('레어 아티팩트를 숨김으로 저장하고 같은 ID로 다시 표시해도 다른 항목은 유지한다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'simulator_catalog_rare')
  const defaults = simulatorArtifactDefaults()
  const rare = defaults.find((item) => item.itemRarity === '레어')
  const unique = defaults.find((item) => item.itemRarity === '유니크')
  assert.ok(rare && unique)
  const hidden = { ...rare, enabled: false }
  assert.equal(await saveSimulatorCatalogItem(client, unique), unique.id)
  assert.equal(await saveSimulatorCatalogItem(client, hidden), rare.id)
  assert.deepEqual(new Set(await listSimulatorCatalogItems(client)), new Set([hidden, unique]))

  assert.equal(await saveSimulatorCatalogItem(client, rare), rare.id)
  assert.deepEqual(new Set(await listSimulatorCatalogItems(client)), new Set([rare, unique]))
})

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
