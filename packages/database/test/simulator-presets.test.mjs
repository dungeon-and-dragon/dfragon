import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { createDatabaseClient, createDatabaseSimulatorPresetStore } from '../dist/index.js'

const port = process.env.DFRAGON_TEST_ACCOUNTS_PORT

test('프리셋은 계정, 서버, 캐릭터마다 세 슬롯을 구분하고 탈퇴한 계정의 행만 삭제한다', {
  skip: port === undefined
}, async (t) => {
  const client = createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: 'discord_accounts_test',
    username: 'account_test',
    password: 'synthetic'
  })
  const accounts = [randomUUID(), randomUUID()]
  t.after(async () => {
    try {
      await client.account.deleteMany({ where: { discordUserId: { in: accounts } } })
    } finally {
      await client.$disconnect()
    }
  })
  const [first, second] = await client.account.createManyAndReturn({
    data: accounts.map((discordUserId) => ({
      discordUserId,
      username: 'sample',
      displayName: '합성 계정',
      termsAcceptedAt: new Date(),
      privacyAcknowledgedAt: new Date()
    }))
  })
  const store = createDatabaseSimulatorPresetStore(client)
  const scope = { accountId: first.id, serverId: 'cain', characterId: 'sample' }
  const other = { ...scope, accountId: second.id }
  const slot = { ...scope, slotNo: 2 }
  const changes = { version: 1, buffLevel: 20 }
  for (const slotNo of [3, 1, 2]) {
    await store.save({ ...scope, slotNo }, changes, String(slotNo))
  }
  await store.save({ ...other, slotNo: 2 }, changes)
  await store.save({ ...slot, serverId: 'diregie' }, changes)
  await store.save({ ...slot, characterId: 'another' }, changes)
  await store.save(slot, { version: 1, buffLevel: 21 })
  const rows = await store.list(scope)
  assert.deepEqual(
    rows.map(({ slotNo, name, changes }) => [slotNo, name, changes]),
    [
      [1, '1', changes],
      [2, '2', { version: 1, buffLevel: 21 }],
      [3, '3', changes]
    ]
  )
  assert.equal(await store.rename(slot, '새 별명'), true)
  assert.equal((await store.list(scope))[1].name, '새 별명')
  assert.equal(await store.delete(slot), true)
  assert.equal(await store.rename(slot, '없는 슬롯'), false)
  assert.deepEqual(
    (await store.list(scope)).map(({ slotNo }) => slotNo),
    [1, 3]
  )
  assert.equal(await client.simulatorPreset.count({ where: { accountId: first.id } }), 4)

  for (const slotNo of [0, 4]) {
    await assert.rejects(
      client.simulatorPreset.create({ data: { ...scope, slotNo, changes } }),
      /simulator_presets_slot_no_check/
    )
  }
  await assert.rejects(
    client.simulatorPreset.create({ data: { ...slot, changes, name: '가'.repeat(21) } }),
    /simulator_presets_name_check/
  )

  await client.account.delete({ where: { id: first.id } })
  assert.equal(await client.simulatorPreset.count({ where: { accountId: first.id } }), 0)
  const remaining = await store.list(other)
  assert.deepEqual(
    remaining.map(({ slotNo, name, changes }) => [slotNo, name, changes]),
    [[2, null, changes]]
  )
})
