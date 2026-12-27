import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import {
  applyMigrations,
  changeSearchFilterVisibility,
  createDatabaseClient,
  readSearchFilterChoices,
  readShownSearchFilters
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT

function connect(database) {
  return createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database,
    username: 'timeline_test',
    password: 'synthetic'
  })
}

async function migratedDatabase(t) {
  const database = `search_filter_choices_${randomBytes(4).toString('hex')}`
  const admin = connect('timeline_test')
  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  const client = connect(database)
  t.after(async () => {
    await client.$disconnect()
    await admin.$executeRawUnsafe(`DROP DATABASE "${database}"`)
    await admin.$disconnect()
  })

  const environment = { ...process.env }
  Object.assign(process.env, {
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_NAME: database,
    DB_USERNAME: 'timeline_test',
    DB_PASSWORD: 'synthetic'
  })

  try {
    await applyMigrations()
  } finally {
    process.env = environment
  }

  return client
}

const weapon = { kind: 'weapon', id: 'hypothetical-weapon', option: null }
const otherWeapon = { kind: 'weapon', id: 'hypothetical-weapon-variant', option: null }
const oathSet = { kind: 'oathSet', id: '16204', option: null }
const oathOption = { kind: 'oathOption', id: '16204', option: '용투 : 용제 강림' }
const newOption = { kind: 'oathOption', id: '16204', option: '용투 : 합성 선택지' }

test('새 선택지는 별도 승인 전까지 숨기고, 표본이 사라진 선택지도 공개를 바꿀 수 있다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t)

  await client.$executeRaw`
    INSERT INTO items (item_id, available_level, item_rarity)
    VALUES ('hypothetical-weapon', 120, '에픽'), ('hypothetical-weapon-variant', 120, '에픽')`
  await client.$executeRaw`
    INSERT INTO item_adoption (job_id, job_grow_id, role, slot_id, item_id, item_name, item_type_detail, count, computed_at)
    SELECT 'job', 'grow', 'all', slot_id, item_id, item_name, type_detail, 7, now()
    FROM (VALUES
      ('WEAPON', 'hypothetical-weapon', '새 무기', '대검'),
      ('WEAPON', 'hypothetical-weapon-variant', '검은 질병의 새 무기', '대검'),
      ('RING', 'new-unique', '새 반지', NULL),
      ('TITLE', 'title', '칭호', NULL)
    ) AS worn(slot_id, item_id, item_name, type_detail)`
  await client.$executeRaw`
    INSERT INTO set_adoption
      (job_id, job_grow_id, role, equipment_set_id, equipment_set_name, oath_set_id, oath_set_name, oath_set_option, count, computed_at)
    VALUES ('job', 'grow', 'all', 'new-set', '새 장비 세트', 16204, '야망의 용투 서약', ${newOption.option}, 5, now())`

  const choices = await readSearchFilterChoices(client)
  const weaponChoice = {
    ...weapon,
    name: '새 무기',
    slotId: 'WEAPON',
    typeDetail: '대검',
    rarity: '에픽',
    level: 120,
    count: 7,
    shown: false
  }
  assert.deepEqual(
    choices.find(({ id }) => id === weapon.id),
    weaponChoice
  )
  assert.equal(
    choices.some(({ id }) => id === 'title'),
    false
  )
  assert.equal(choices.find(({ id }) => id === 'new-unique')?.shown, false)
  assert.equal(choices.find(({ id }) => id === 'new-set')?.shown, false)
  assert.deepEqual(
    choices.find(({ option }) => option === newOption.option),
    {
      ...newOption,
      name: '야망의 용투 서약',
      slotId: null,
      typeDetail: null,
      rarity: null,
      level: null,
      count: 5,
      shown: false
    }
  )

  assert.equal(
    await changeSearchFilterVisibility(client, { ...weapon, id: 'unknown', shown: true }),
    null
  )
  assert.equal(
    await changeSearchFilterVisibility(client, { ...weapon, kind: 'uniqueItem', shown: true }),
    null
  )
  assert.equal(
    await changeSearchFilterVisibility(client, { ...newOption, id: '16205', shown: true }),
    null
  )
  assert.deepEqual(await changeSearchFilterVisibility(client, { ...weapon, shown: true }), {
    ...weapon,
    shown: true
  })
  const publicChoices = await readShownSearchFilters(client)
  assert.deepEqual(
    publicChoices.find(({ id }) => id === weapon.id),
    weapon
  )
  assert.equal(
    publicChoices.some(({ id }) => id === otherWeapon.id),
    false
  )
  assert.equal(
    publicChoices.some(({ option }) => option === newOption.option),
    false
  )

  await client.$executeRaw`DELETE FROM item_adoption WHERE item_id = ${weapon.id}`

  assert.deepEqual(
    (await readSearchFilterChoices(client)).find(({ id }) => id === weapon.id),
    {
      ...weaponChoice,
      count: 0,
      shown: true
    }
  )
  await changeSearchFilterVisibility(client, { ...weapon, shown: false })
  assert.equal(
    (await readShownSearchFilters(client)).some(({ id }) => id === weapon.id),
    false
  )
  assert.deepEqual(
    (await readSearchFilterChoices(client)).find(({ id }) => id === weapon.id),
    {
      ...weaponChoice,
      count: 0
    }
  )

  await changeSearchFilterVisibility(client, { ...oathSet, shown: false })
  assert.equal(
    (await readShownSearchFilters(client)).some(({ id }) => id === oathSet.id),
    false
  )
  assert.equal(
    (await readSearchFilterChoices(client)).find(({ option }) => option === oathOption.option)
      ?.shown,
    true
  )

  await changeSearchFilterVisibility(client, { ...oathSet, shown: true })
  assert.deepEqual(
    (await readShownSearchFilters(client)).find(({ option }) => option === oathOption.option),
    oathOption
  )
})
