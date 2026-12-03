import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import {
  applyMigrations,
  createDatabaseClient,
  readItemAdoption,
  readLabCandidates,
  readMostWornItemIds,
  recordCharacterBasic,
  recordCharacterSets,
  replaceItemAdoption,
  replaceLabCandidateWearCounts,
  upsertLabCandidates
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_LAB_WEAR_COUNT_PORT
const database = 'lab_wear_count'

const connect = (name) =>
  createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database: name,
    username: 'wear_count_test',
    password: 'synthetic'
  })

let client

before(async () => {
  if (port === undefined) {
    return
  }

  const admin = connect('wear_count_test')

  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${database}"`)
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } finally {
    await admin.$disconnect()
  }

  const environment = { ...process.env }
  Object.assign(process.env, {
    DB_HOST: '127.0.0.1',
    DB_PORT: port,
    DB_NAME: database,
    DB_USERNAME: 'wear_count_test',
    DB_PASSWORD: 'synthetic'
  })

  try {
    await applyMigrations()
  } finally {
    process.env = environment
  }

  client = connect(database)
})

after(() => client?.$disconnect())

// 합성 전직과 남성 크루세이더 id다. 이 검사의 캐릭터는 모두 합성 전직이라 크루세이더 역할 판정은 쓰이지 않는다.
const job = { jobId: 'synthetic-wear-job', jobGrowId: 'synthetic-wear-grow' }
const maleCrusader = { jobId: 'synthetic-crusader-job', jobGrowId: 'synthetic-crusader-grow' }
const fetchedAt = new Date('2026-11-28T00:00:00Z')
const item = (slotId, itemName, typeDetail = null) => ({
  slotId,
  itemId: `${slotId}-${itemName}`,
  itemName,
  typeDetail
})

async function recordWearer(characterId, items, fame = 90000) {
  await recordCharacterBasic(client, {
    serverId: 'cain',
    characterId,
    characterName: `합성${characterId}`,
    adventureName: '합성착용모험단',
    level: 115,
    ...job,
    jobName: '합성직업',
    jobGrowName: '眞 합성전직',
    fame,
    guildId: null,
    guildName: null
  })
  await recordCharacterSets(client, {
    serverId: 'cain',
    characterId,
    equipmentSet: null,
    oathSet: null,
    oathUpgrade: [],
    items,
    fetchedAt
  })
}

async function readWearCounts() {
  return client.$queryRaw`
    SELECT "item_name" AS "itemName", "slot_id" AS "slotId", "count", "computed_at" AS "computedAt"
    FROM "lab_candidate_wear_counts"
    ORDER BY "slot_id", "item_name"`
}

function candidate(itemName, kind, changes = {}) {
  return {
    itemName,
    kind,
    categories: [kind],
    roles: ['all'],
    itemRarity: '레어',
    itemTypeDetail: null,
    availableLevel: null,
    fame: 100,
    card: null,
    options: [],
    buffLines: [],
    description: null,
    sourceItemId: `synthetic-${itemName}`,
    ...changes
  }
}

test('착용 수 교체는 칭호, 오라, 크리쳐만 이름과 부위별로 세고, 다시 돌리면 지금 착용만 남긴다', {
  skip: port === undefined
}, async () => {
  const weapon = item('WEAPON', '합성 착용 무기', '도')
  const support = item('SUPPORT', '합성 착용 보조장비')

  await recordWearer('wear-a', [
    weapon,
    support,
    item('TITLE', '합성 칭호[45Lv]', '칭호'),
    item('AURORA', '합성 오라'),
    item('CREATURE', '합성 크리쳐')
  ])
  await recordWearer('wear-b', [weapon, item('TITLE', '합성 칭호[45Lv]', '칭호')])
  await recordWearer('wear-c', [
    item('TITLE', '합성 칭호', '칭호'),
    item('CREATURE', '합성 크리쳐')
  ])

  const first = new Date('2026-11-28T00:30:00Z')
  assert.equal(await replaceLabCandidateWearCounts(client, first), 4)
  assert.deepEqual(await readWearCounts(), [
    { itemName: '합성 오라', slotId: 'AURORA', count: 1, computedAt: first },
    { itemName: '합성 크리쳐', slotId: 'CREATURE', count: 2, computedAt: first },
    { itemName: '합성 칭호', slotId: 'TITLE', count: 1, computedAt: first },
    { itemName: '합성 칭호[45Lv]', slotId: 'TITLE', count: 2, computedAt: first }
  ])

  await recordWearer('wear-a', [weapon, support, item('TITLE', '합성 칭호', '칭호')])
  const second = new Date('2026-11-29T00:30:00Z')
  assert.equal(await replaceLabCandidateWearCounts(client, second), 3)
  assert.deepEqual(await readWearCounts(), [
    { itemName: '합성 크리쳐', slotId: 'CREATURE', count: 1, computedAt: second },
    { itemName: '합성 칭호', slotId: 'TITLE', count: 2, computedAt: second },
    { itemName: '합성 칭호[45Lv]', slotId: 'TITLE', count: 1, computedAt: second }
  ])
})

test('아이템 집계는 칭호, 크리쳐, 무기 아바타를 부위별로 세고 오라는 세지 않으며 다른 부위의 수는 그대로다', {
  skip: port === undefined
}, async () => {
  const weapon = item('WEAPON', '합성 집계 무기', '도')
  const ring = item('RING', '합성 집계 반지')
  const title = item('TITLE', '합성 집계 칭호[30Lv]', '칭호')

  await recordWearer('adoption-a', [weapon, ring], 80000)
  await recordWearer('adoption-b', [weapon], 79000)
  const query = { sample: 'all', ...job }

  await replaceItemAdoption(client, { computedAt: fetchedAt, maleCrusader })
  const { computedAt: _before, ...withoutWorn } = await readItemAdoption(client, query)

  await recordWearer(
    'adoption-a',
    [
      weapon,
      ring,
      title,
      item('AURORA', '합성 집계 오라'),
      item('CREATURE', '합성 집계 크리쳐[75Lv]'),
      item('WEAPON_AVATAR', '합성 집계 무기 아바타[30Lv]')
    ],
    80000
  )
  await recordWearer('adoption-b', [weapon, title], 79000)
  await replaceItemAdoption(client, { computedAt: fetchedAt, maleCrusader })
  const { computedAt: _after, ...withWorn } = await readItemAdoption(client, query)
  const countsOf = (slotId) =>
    withWorn.slots
      .find((slot) => slot.slotId === slotId)
      ?.items.filter(({ name }) => name.startsWith('합성 집계'))
      .map(({ name, count }) => [name, count])

  const equipmentOf = ({ slots }) =>
    slots.filter(({ slotId }) => ['WEAPON', 'RING'].includes(slotId))

  assert.equal(withWorn.sampleSize, withoutWorn.sampleSize)
  assert.deepEqual(equipmentOf(withWorn), equipmentOf(withoutWorn))
  assert.deepEqual(countsOf('TITLE'), [['합성 집계 칭호[30Lv]', 2]])
  assert.deepEqual(countsOf('CREATURE'), [['합성 집계 크리쳐[75Lv]', 1]])
  assert.deepEqual(countsOf('WEAPON_AVATAR'), [['합성 집계 무기 아바타[30Lv]', 1]])
  assert.ok(withWorn.slots.every(({ slotId }) => slotId !== 'AURORA'))
})

test('후보 조회는 집계 전에는 착용 수가 비고, 집계 뒤에는 종류의 부위로 센 수와 집계 시각을 내며 마법부여는 비운다', {
  skip: port === undefined
}, async () => {
  await client.$executeRaw`DELETE FROM "lab_candidate_wear_counts"`
  await upsertLabCandidates(client, {
    versionId: 'synthetic-version',
    importedAt: fetchedAt,
    items: [
      candidate('합성 후보 칭호', 'TITLE', { fame: 300 }),
      candidate('합성 후보 오라', 'AURA', { fame: 200 }),
      candidate('합성 후보 크리쳐', 'CREATURE', { fame: 150 }),
      candidate('합성 후보 안 낀 칭호', 'TITLE', { fame: 120 }),
      candidate('합성 후보 카드', 'ENCHANT', {
        categories: ['WEAPON'],
        roles: ['dealer'],
        fame: 110
      })
    ]
  })
  const wearOf = async () =>
    (await readLabCandidates(client)).map(({ itemName, wearCount, wearCountedAt }) => [
      itemName,
      wearCount,
      wearCountedAt
    ])

  assert.deepEqual(await wearOf(), [
    ['합성 후보 칭호', null, null],
    ['합성 후보 오라', null, null],
    ['합성 후보 크리쳐', null, null],
    ['합성 후보 안 낀 칭호', null, null],
    ['합성 후보 카드', null, null]
  ])

  // 같은 이름이 다른 부위에 있어도 후보 종류의 부위 수만 쓴다.
  await recordWearer('candidate-a', [
    item('TITLE', '합성 후보 칭호', '칭호'),
    item('AURORA', '합성 후보 오라'),
    item('CREATURE', '합성 후보 크리쳐')
  ])
  await recordWearer('candidate-b', [
    item('TITLE', '합성 후보 칭호', '칭호'),
    item('CREATURE', '합성 후보 칭호')
  ])
  await recordWearer('candidate-c', [item('WEAPON', '합성 후보 카드', '도')])
  const computedAt = new Date('2026-11-30T00:30:00Z')
  await replaceLabCandidateWearCounts(client, computedAt)

  assert.deepEqual(await wearOf(), [
    ['합성 후보 칭호', 2, computedAt],
    ['합성 후보 오라', 1, computedAt],
    ['합성 후보 크리쳐', 1, computedAt],
    ['합성 후보 안 낀 칭호', 0, computedAt],
    ['합성 후보 카드', null, null]
  ])
})

test('착용 id 조회는 칭호, 오라, 크리쳐 부위에서 이름마다 가장 많이 낀 id를 내고, 수가 같으면 id 순이며 다른 부위와 없는 이름은 내지 않는다', {
  skip: port === undefined
}, async () => {
  const worn = (slotId, itemName, itemId) => ({ slotId, itemId, itemName, typeDetail: null })

  await recordWearer('worn-id-a', [
    worn('CREATURE', '합성 착용 크리쳐', 'creature-b'),
    worn('AURORA', '합성 착용 오라', 'aura-b'),
    worn('WEAPON', '합성 착용 무기 이름', 'weapon-a')
  ])
  await recordWearer('worn-id-b', [
    worn('CREATURE', '합성 착용 크리쳐', 'creature-b'),
    worn('AURORA', '합성 착용 오라', 'aura-a')
  ])
  await recordWearer('worn-id-c', [worn('CREATURE', '합성 착용 크리쳐', 'creature-a')])

  const ids = await readMostWornItemIds(client, [
    '합성 착용 크리쳐',
    '합성 착용 오라',
    '합성 착용 무기 이름',
    '합성 아무도 안 낀 이름'
  ])

  assert.deepEqual(
    ids.toSorted((left, right) => left.itemName.localeCompare(right.itemName)),
    [
      { itemName: '합성 착용 오라', itemId: 'aura-a' },
      { itemName: '합성 착용 크리쳐', itemId: 'creature-b' }
    ]
  )
  assert.deepEqual(await readMostWornItemIds(client, []), [])
})
