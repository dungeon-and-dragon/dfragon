import assert from 'node:assert/strict'
import {
  createDatabaseClient,
  readDatabaseConfiguration,
  readItemAdoption,
  readSetAdoption,
  recordCharacterBasic,
  recordCharacterHistory,
  recordCharacterSets
} from '@dfragon/database'
import { parseCharacterSets } from '@dfragon/server-core/infrastructure/neople/index.js'
import {
  EquipmentAdoptionSnapshotService,
  StatsJobService,
  createEquipmentAdoptionSnapshotJob,
  createItemAdoptionJob,
  createSetAdoptionJob
} from './dist/application/ranking-stats/index.js'
import {
  DatabaseEquipmentAdoptionSnapshotRepository,
  DatabaseStatsJobRepository
} from './dist/infrastructure/database/index.js'

// 합성 캐릭터와 Neople 응답 모양만 따른 섹션 원문이다. 앞 단계가 넣은 캐릭터도 있어 이 검사의 전직만 비교한다.
// 점수 계산처럼 받은 섹션 원문을 섹션 이력에 남기고 같은 원문을 기존 파서로 읽어 세트 열과 아이템 행을 채운 뒤,
// 날짜 저장 job이 섹션 이력에서 다시 센 값이 item-adoption, set-adoption의 같은 표본 결과와 같은지 본다.
// equipment-b는 패치 시각 뒤에 무기를 바꾼 섹션이 더 있어, observedBefore가 그 행을 빼는지도 본다.
const job = { jobId: 'synthetic-equipment-job', jobGrowId: 'synthetic-equipment-blade' }
const observedAt = new Date('2026-12-02T12:00:00Z')
const patchedAt = new Date('2026-12-03T05:00:00+09:00')
const afterPatch = new Date('2026-12-04T00:00:00Z')
const effect = { status: [{ name: '합성 효과' }] }
const ignoreProgress = { reportProgress: () => {} }

const basic = (fame) => ({
  characterName: '합성장비',
  adventureName: '합성장비모험단',
  level: 115,
  ...job,
  jobName: '합성직업',
  jobGrowName: '眞 합성전직',
  fame,
  guildId: null,
  guildName: null
})

function sectionsOf({ weapon, equipmentSet, oathSet, upgrades }) {
  return {
    equipment: {
      equipment: [
        { slotId: 'WEAPON', ...weapon },
        {
          slotId: 'TITLE',
          itemId: 'equipment-title',
          itemName: '합성 칭호',
          itemTypeDetail: '칭호'
        },
        {
          slotId: 'EARRING',
          itemId: 'equipment-earring',
          itemName: '합성 귀걸이',
          itemTypeDetail: '귀걸이',
          exaltedInfo: {}
        }
      ],
      setItemInfo:
        equipmentSet === null
          ? []
          : [{ ...equipmentSet, active: { setPoint: { current: 2550 }, ...effect } }]
    },
    avatar: {
      avatar: [
        { slotId: 'WEAPON', itemId: 'equipment-weapon-avatar', itemName: '합성 무기 아바타' },
        { slotId: 'AURORA', itemId: 'equipment-aura', itemName: '합성 오라' }
      ]
    },
    creature: { creature: { itemId: 'equipment-creature', itemName: '합성 크리쳐' } },
    oath: {
      oath: {
        setInfo: oathSet === null ? null : { ...oathSet, active: effect },
        info: { oathUpgrade: { options: upgrades.map((optionName) => ({ optionName })) } }
      }
    }
  }
}

const weaponA = { itemId: 'equipment-weapon-a', itemName: '합성 무기', itemTypeDetail: '도' }
const setA = { setItemId: 'equipment-set-a', setItemName: '합성 세트' }
const oathA = { setId: 901, setName: '합성 서약', setOptionName: '합성 옵션' }
const characters = [
  [
    'equipment-a',
    sectionsOf({
      weapon: weaponA,
      equipmentSet: setA,
      oathSet: oathA,
      upgrades: ['첫 진의', '둘째 진의']
    })
  ],
  [
    'equipment-b',
    sectionsOf({
      weapon: { ...weaponA, itemName: '합성 무기 옛 이름', itemTypeDetail: null },
      equipmentSet: setA,
      oathSet: { ...oathA, setOptionName: '합성 다른 옵션' },
      upgrades: ['첫 진의']
    })
  ],
  [
    'equipment-c',
    sectionsOf({
      weapon: { itemId: 'equipment-weapon-b', itemName: '합성 다른 무기', itemTypeDetail: '낫' },
      equipmentSet: null,
      oathSet: null,
      upgrades: ['다른 첫 진의']
    })
  ]
]
const patchedB = sectionsOf({
  weapon: { itemId: 'equipment-weapon-z', itemName: '합성 패치 무기', itemTypeDetail: '도' },
  equipmentSet: null,
  oathSet: null,
  upgrades: []
})

const client = createDatabaseClient(readDatabaseConfiguration(process.env))

try {
  for (const [index, [characterId, sections]] of characters.entries()) {
    const fame = 200000 - index

    await recordCharacterBasic(client, { serverId: 'cain', characterId, ...basic(fame) })
    await recordCharacterHistory(client, {
      serverId: 'cain',
      characterId,
      observedAt,
      basic: basic(fame),
      sections,
      score: null
    })
    await recordCharacterSets(client, {
      serverId: 'cain',
      characterId,
      ...parseCharacterSets(sections),
      fetchedAt: observedAt
    })
  }

  await recordCharacterHistory(client, {
    serverId: 'cain',
    characterId: 'equipment-b',
    observedAt: afterPatch,
    basic: basic(199999),
    sections: patchedB,
    score: null
  })

  const stats = new StatsJobService(new DatabaseStatsJobRepository(client))
  await createItemAdoptionJob(stats).run({}, ignoreProgress)
  await createSetAdoptionJob(stats).run({}, ignoreProgress)

  const snapshots = new EquipmentAdoptionSnapshotService(
    new DatabaseEquipmentAdoptionSnapshotRepository(client),
    { parseSets: parseCharacterSets, now: () => new Date() }
  )

  await createEquipmentAdoptionSnapshotJob(snapshots).run(
    { snapshotDate: '2026-12-02', observedBefore: patchedAt.toISOString() },
    ignoreProgress
  )

  const [snapshot] = await client.$queryRaw`
    SELECT role, min_fame AS "minFame", sample_size AS "sampleSize", items,
      equipment_sets AS "equipmentSets", oath_sets AS "oathSets", oath_upgrades AS "oathUpgrades"
    FROM equipment_adoption_snapshots
    WHERE snapshot_date = '2026-12-02' AND job_id = ${job.jobId} AND job_grow_id = ${job.jobGrowId}`
  const query = { ...job, sample: 'top' }
  const items = await readItemAdoption(client, query)
  const sets = await readSetAdoption(client, query)
  const withoutDictionary = ({ slotId, items }) => ({
    slotId,
    items: items.map(({ rarity: _rarity, level: _level, ...item }) => item)
  })
  // 수가 같은 이름의 순서는 DB collation(en_US.utf8)과 job의 문자 비교가 달라, 수만 비교한다.
  const byName = (counts) =>
    counts
      .map(({ name, count }) => [name, count])
      .toSorted(([left], [right]) => (left < right ? -1 : 1))
  const sortedOptions = (groups) =>
    groups.map(({ options, ...group }) => ({ ...group, options: byName(options) }))

  assert.equal(snapshot.role, 'all')
  assert.equal(snapshot.minFame, 199998)
  assert.equal(snapshot.sampleSize, 3)
  assert.equal(snapshot.sampleSize, items.sampleSize)
  assert.equal(snapshot.sampleSize, sets.sampleSize)
  // 저장 행은 부위 ID 순이고, 화면의 부위 순서는 읽는 쪽이 정한다.
  assert.deepEqual(
    snapshot.items,
    items.slots
      .map(withoutDictionary)
      .toSorted((left, right) => (left.slotId < right.slotId ? -1 : 1))
  )
  assert.deepEqual(snapshot.equipmentSets, sets.equipmentSets)
  assert.deepEqual(sortedOptions(snapshot.oathSets), sortedOptions(sets.oathSets))
  assert.deepEqual(sortedOptions(snapshot.oathUpgrades), sortedOptions(items.oathUpgrades))
  assert.deepEqual(snapshot.oathUpgrades, [
    {
      step: 1,
      options: [
        { name: '첫 진의', count: 2 },
        { name: '다른 첫 진의', count: 1 }
      ]
    },
    { step: 2, options: [{ name: '둘째 진의', count: 1 }] }
  ])
  assert.equal(
    snapshot.items.some(({ items }) => items.some(({ itemId }) => itemId === 'equipment-weapon-z')),
    false
  )
} finally {
  await client.$disconnect()
}
