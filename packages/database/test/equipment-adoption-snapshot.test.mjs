import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import {
  createDatabaseClient,
  readEquipmentAdoptionSample,
  readEquipmentAdoptionSections,
  readItemAdoptionDateSnapshot,
  readSetAdoptionDateSnapshot,
  recordCharacterBasic,
  recordCharacterHistory,
  recordItemDictionary,
  replaceEquipmentAdoptionDateSnapshots
} from '../dist/index.js'

const port = process.env.DFRAGON_TEST_TIMELINE_PORT
const migrationsDirectory = new URL('../prisma/migrations/', import.meta.url)

const connect = (database) =>
  createDatabaseClient({
    host: '127.0.0.1',
    port: Number(port),
    database,
    username: 'timeline_test',
    password: 'synthetic'
  })

async function migratedDatabase(t, database) {
  const admin = connect('timeline_test')

  try {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${database}"`)
    await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`)
  } finally {
    await admin.$disconnect()
  }

  const client = connect(database)
  t.after(() => client.$disconnect())
  const names = (await readdir(migrationsDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .toSorted()

  for (const name of names) {
    const sql = await readFile(new URL(`${name}/migration.sql`, migrationsDirectory), 'utf8')

    for (const statement of sql
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)) {
      await client.$executeRawUnsafe(statement)
    }
  }

  return client
}

// 합성 캐릭터와 섹션 원문이다. 실제 캐릭터, Neople 응답과 관계없다.
const job = { jobId: 'synthetic-equipment-job', jobGrowId: 'synthetic-equipment-grow' }
const patchedAt = new Date('2026-12-03T05:00:00+09:00')
const character = (characterId) => ({ serverId: 'cain', characterId })
const basic = (characterId, fame) => ({
  characterName: `합성${characterId}`,
  adventureName: '합성장비모험단',
  level: 115,
  ...job,
  jobName: '합성직업',
  jobGrowName: '眞 합성전직',
  fame,
  guildId: null,
  guildName: null
})
const sectionsOf = (weaponId) => ({
  equipment: { equipment: [{ slotId: 'WEAPON', itemId: weaponId }] },
  avatar: { avatar: [] },
  creature: { creature: null },
  oath: { oath: null },
  status: { status: [] }
})

async function addCharacter(client, characterId, fame) {
  await recordCharacterBasic(client, { ...character(characterId), ...basic(characterId, fame) })
}

function recordSections(client, characterId, observedAt, sections) {
  return recordCharacterHistory(client, {
    ...character(characterId),
    observedAt,
    basic: basic(characterId, 250000),
    sections,
    score: null
  })
}

function recordScoreCalculatedAt(client, characterId, calculatedAt, score = 1) {
  return client.$executeRaw`
    INSERT INTO character_scores
      (server_id, character_id, kind, score, calculated_at, engine_package, engine_rules_rev, engine_bundle_id)
    VALUES ('cain', ${characterId}, 'dealer', ${score}, ${calculatedAt}, 'synthetic', 'synthetic', 'synthetic')`
}

const engine = { package: 'synthetic', rulesRev: 'synthetic', bundleId: 'synthetic' }

function recordHistory(client, characterId, fame, score) {
  return recordCharacterHistory(client, {
    ...character(characterId),
    observedAt: new Date('2026-12-02T00:00:00Z'),
    basic: basic(characterId, fame),
    sections: sectionsOf('pre'),
    score
  })
}

const weaponOf = ({ sections }) => sections.equipment?.equipment[0].itemId

test('observedBefore보다 늦게 받은 행은 빼고 그 전의 가장 늦은 행을 고르며, 없으면 가장 늦은 행을 고른다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_sections')

  await addCharacter(client, 'changed', 250000)
  await recordSections(client, 'changed', new Date('2026-11-20T00:00:00Z'), sectionsOf('old'))
  await recordSections(
    client,
    'changed',
    new Date('2026-12-03T04:59:59.999+09:00'),
    sectionsOf('pre')
  )
  await recordSections(client, 'changed', patchedAt, sectionsOf('patched'))

  const before = await readEquipmentAdoptionSections(client, [character('changed')], {
    observedBefore: patchedAt
  })
  const latest = await readEquipmentAdoptionSections(client, [character('changed')])

  assert.deepEqual(before.map(weaponOf), ['pre'])
  assert.deepEqual(latest.map(weaponOf), ['patched'])
  assert.deepEqual(Object.keys(latest[0].sections).toSorted(), [
    'avatar',
    'creature',
    'equipment',
    'oath'
  ])
})

test('observedBefore 전에 받은 섹션이 없는 캐릭터는 빈 섹션으로 돌려준다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_sections_missing')

  await addCharacter(client, 'late', 250000)
  await recordSections(client, 'late', patchedAt, sectionsOf('patched'))

  const before = await readEquipmentAdoptionSections(client, [character('late')], {
    observedBefore: patchedAt
  })

  assert.deepEqual(before, [{ ...character('late'), sections: {} }])
})

test('표본은 비활성 캐릭터를 빼고, refetchedFrom을 주면 그 뒤에 다시 받지 않은 캐릭터도 뺀다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_sample')
  const beforePatch = new Date('2026-12-03T04:59:59.999+09:00')

  await addCharacter(client, 'refetched', 250004)
  await addCharacter(client, 'refetched-at-patch', 250003)
  await addCharacter(client, 'unchanged-after-patch', 250002)
  await addCharacter(client, 'stale', 250001)
  await addCharacter(client, 'unfetched', 250000)
  await addCharacter(client, 'inactive', 260000)
  await client.character.update({
    where: { serverId_characterId: character('inactive') },
    data: { inactiveSince: patchedAt }
  })
  await recordSections(client, 'refetched', new Date('2026-12-09T22:00:00+09:00'), sectionsOf('a'))
  await recordSections(client, 'refetched-at-patch', patchedAt, sectionsOf('a'))
  // 같은 내용을 패치 뒤에 다시 받으면 섹션 이력은 쌓이지 않고 기본 정보 이력의 확인 시각만 옮겨 간다.
  await recordSections(client, 'unchanged-after-patch', beforePatch, sectionsOf('a'))
  await recordSections(client, 'unchanged-after-patch', patchedAt, sectionsOf('a'))
  await recordSections(client, 'stale', beforePatch, sectionsOf('a'))

  const ids = ({ characters }) => characters.map(({ characterId }) => characterId).toSorted()
  const all = await readEquipmentAdoptionSample(client, job)
  const refetched = await readEquipmentAdoptionSample(client, job, { refetchedFrom: patchedAt })

  assert.deepEqual(ids(all), [
    'refetched',
    'refetched-at-patch',
    'stale',
    'unchanged-after-patch',
    'unfetched'
  ])
  assert.equal(all.minFame, 250000)
  assert.deepEqual(ids(refetched), ['refetched', 'refetched-at-patch', 'unchanged-after-patch'])
  assert.equal(refetched.minFame, 250000)
})

test('표본은 topCount를 주면 전직의 명성 상위 그 수까지만 넣는다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_sample_top_count')

  await addCharacter(client, 'first', 250002)
  await addCharacter(client, 'second', 250001)
  await addCharacter(client, 'third', 250000)

  const ids = ({ characters }) => characters.map(({ characterId }) => characterId).toSorted()
  const top = await readEquipmentAdoptionSample(client, job, { topCount: 2 })
  const all = await readEquipmentAdoptionSample(client, job)

  assert.deepEqual(ids(top), ['first', 'second'])
  assert.equal(top.minFame, 250001)
  assert.deepEqual(ids(all), ['first', 'second', 'third'])
})

test('refetchedFrom을 주면 명성이 최신 이력보다 낮아져 섹션 이력이 멈춘 캐릭터는 빼고, 점수 없이 다시 받아 섹션을 남긴 캐릭터는 점수가 낮아졌어도 남긴다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_sample_lowered')
  const afterPatch = new Date('2026-12-09T22:00:00+09:00')
  const dealerScore = (score, scoreEngine = engine) => ({
    kind: 'dealer',
    score,
    engine: scoreEngine,
    approximate: null
  })
  const characters = [
    ['kept', 250000, 250000, dealerScore(1)],
    ['fame-lowered', 250000, 260000, null],
    ['score-lowered', 250000, 250000, dealerScore(5)],
    ['other-engine', 250000, 250000, dealerScore(5, { ...engine, rulesRev: 'previous' })]
  ]

  for (const [characterId, fame, recordedFame, recordedScore] of characters) {
    await addCharacter(client, characterId, fame)
    await recordHistory(client, characterId, recordedFame, recordedScore)
    await recordScoreCalculatedAt(client, characterId, new Date('2026-12-02T00:00:00Z'))
    // 패치 뒤 장비 다시 받기처럼 점수 없이 다시 받는다. 명성이 낮아졌으면 확인 시각만 옮기고 섹션은 남기지 않는다.
    await recordCharacterHistory(client, {
      ...character(characterId),
      observedAt: afterPatch,
      basic: basic(characterId, fame),
      sections: sectionsOf('post'),
      score: null
    })
  }

  const ids = ({ characters }) => characters.map(({ characterId }) => characterId).toSorted()
  const all = await readEquipmentAdoptionSample(client, job)
  const refetched = await readEquipmentAdoptionSample(client, job, { refetchedFrom: patchedAt })

  assert.deepEqual(ids(all), ['fame-lowered', 'kept', 'other-engine', 'score-lowered'])
  assert.deepEqual(ids(refetched), ['kept', 'other-engine', 'score-lowered'])
})

test('같은 날짜로 다시 저장하면 그 날짜의 행만 새 값으로 바꾸고 다른 날짜는 그대로 둔다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_snapshot_replace')
  const adoption = (sampleSize) => ({
    minFame: 117014,
    sampleSize,
    items: [],
    equipmentSets: [],
    oathSets: [],
    oathUpgrades: [{ step: 1, options: [{ name: '합성 진의', count: sampleSize }] }]
  })
  const snapshots = (sampleSize) => [
    { ...job, computedAt: new Date(), adoption: adoption(sampleSize) },
    { ...job, role: 'dealer', computedAt: new Date(), adoption: adoption(sampleSize) }
  ]
  const rows = () =>
    client.$queryRaw`
      SELECT to_char(snapshot_date, 'YYYY-MM-DD') AS date, role, sample_size AS "sampleSize",
        oath_upgrades AS "oathUpgrades"
      FROM equipment_adoption_snapshots
      ORDER BY 1, 2`
  const row = (date, role, sampleSize) => ({
    date,
    role,
    sampleSize,
    oathUpgrades: adoption(sampleSize).oathUpgrades
  })

  await replaceEquipmentAdoptionDateSnapshots(client, {
    snapshotDate: '2026-12-02',
    snapshots: snapshots(1)
  })
  await replaceEquipmentAdoptionDateSnapshots(client, {
    snapshotDate: '2026-12-10',
    snapshots: snapshots(2)
  })
  await replaceEquipmentAdoptionDateSnapshots(client, {
    snapshotDate: '2026-12-02',
    snapshots: snapshots(3)
  })

  assert.deepEqual(await rows(), [
    row('2026-12-02', 'all', 3),
    row('2026-12-02', 'dealer', 3),
    row('2026-12-10', 'all', 2),
    row('2026-12-10', 'dealer', 2)
  ])
})

test('날짜별 저장분을 아이템, 세트 통계 응답 모양으로 읽고, 저장한 적 없는 날짜는 빈 값을 준다', {
  skip: port === undefined
}, async (t) => {
  const client = await migratedDatabase(t, 'equipment_adoption_snapshot_read')
  const computedAt = new Date('2026-12-02T21:00:00Z')
  const item = (itemId, name, count) => ({ itemId, name, typeDetail: null, count })
  const upgrades = [{ step: 1, options: [{ name: '합성 진의', count: 2 }] }]
  const equipmentSets = [{ setId: 'set-a', name: '합성 세트', count: 2 }]
  const oathSets = [{ setId: 1, name: '합성 서약', count: 2, options: [{ name: null, count: 2 }] }]
  const adoption = (sampleSize) => ({
    minFame: 117014,
    sampleSize,
    // 저장 행은 부위 ID 순이다.
    items: [
      { slotId: 'CREATURE', items: [item('creature-a', '합성 크리쳐', sampleSize)] },
      { slotId: 'TITLE', items: [item('title-a', '합성 칭호', sampleSize)] },
      {
        slotId: 'WEAPON',
        items: [item('weapon-a', '합성 무기', sampleSize), item('weapon-b', '합성 다른 무기', 1)]
      }
    ],
    equipmentSets,
    oathSets,
    oathUpgrades: upgrades
  })

  await recordItemDictionary(client, [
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
  await replaceEquipmentAdoptionDateSnapshots(client, {
    snapshotDate: '2026-12-02',
    snapshots: [
      { ...job, computedAt, adoption: adoption(2) },
      { ...job, role: 'dealer', computedAt, adoption: adoption(3) }
    ]
  })

  const query = { ...job, snapshotDate: '2026-12-02' }
  const withDictionary = (entry, rarity = null, level = null) => ({ ...entry, rarity, level })

  assert.deepEqual(await readItemAdoptionDateSnapshot(client, query), {
    computedAt,
    sampleSize: 2,
    slots: [
      {
        slotId: 'WEAPON',
        items: [
          withDictionary(item('weapon-a', '합성 무기', 2), '태초', 115),
          withDictionary(item('weapon-b', '합성 다른 무기', 1))
        ]
      },
      { slotId: 'TITLE', items: [withDictionary(item('title-a', '합성 칭호', 2))] },
      { slotId: 'CREATURE', items: [withDictionary(item('creature-a', '합성 크리쳐', 2))] }
    ],
    oathUpgrades: upgrades
  })
  assert.equal(
    (await readItemAdoptionDateSnapshot(client, { ...query, role: 'dealer' })).sampleSize,
    3
  )
  assert.deepEqual(await readSetAdoptionDateSnapshot(client, query), {
    computedAt,
    sampleSize: 2,
    equipmentSets,
    oathSets,
    combos: []
  })
  assert.deepEqual(
    await readItemAdoptionDateSnapshot(client, { ...query, snapshotDate: '2026-12-10' }),
    { computedAt: null, sampleSize: 0, slots: [], oathUpgrades: [] }
  )
  assert.deepEqual(await readSetAdoptionDateSnapshot(client, { ...query, role: 'buffer' }), {
    computedAt: null,
    sampleSize: 0,
    equipmentSets: [],
    oathSets: [],
    combos: []
  })
})
