import assert from 'node:assert/strict'
import {
  createDatabaseClient,
  readDatabaseConfiguration,
  readItemAdoption,
  readSetAdoption,
  recordCharacterBasic,
  recordCharacterSets
} from '@dfragon/database'
import { parseCharacterSets } from '@dfragon/server-core/infrastructure/neople/index.js'
import {
  StatsJobService,
  createItemAdoptionJob,
  createSetAdoptionJob
} from './dist/application/ranking-stats/index.js'
import { DatabaseStatsJobRepository } from './dist/infrastructure/database/index.js'

// 합성 캐릭터와 Neople 응답 모양만 따른 섹션 원문이다. 앞 단계가 넣은 캐릭터도 있어 이 검사의 전직만 비교한다.
const job = { jobId: 'synthetic-equipment-job', jobGrowId: 'synthetic-equipment-blade' }
const observedAt = new Date('2026-12-02T12:00:00Z')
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
const client = createDatabaseClient(readDatabaseConfiguration(process.env))

try {
  for (const [index, [characterId, sections]] of characters.entries()) {
    const fame = 200000 - index

    await recordCharacterBasic(client, { serverId: 'cain', characterId, ...basic(fame) })
    await recordCharacterSets(client, {
      serverId: 'cain',
      characterId,
      ...parseCharacterSets(sections),
      fetchedAt: observedAt
    })
  }

  const stats = new StatsJobService(new DatabaseStatsJobRepository(client))
  await createItemAdoptionJob(stats).run({}, ignoreProgress)
  await createSetAdoptionJob(stats).run({}, ignoreProgress)

  const query = { ...job, sample: 'top' }
  const items = await readItemAdoption(client, query)
  const sets = await readSetAdoption(client, query)
  assert.equal(items.sampleSize, 3)
  assert.equal(sets.sampleSize, 3)
  assert.equal(sets.equipmentSets.find(({ setId }) => setId === setA.setItemId)?.count, 2)
  assert.equal(sets.oathSets.find(({ setId }) => setId === oathA.setId)?.count, 2)
  const weapons = items.slots.find(({ slotId }) => slotId === 'WEAPON')
  assert.equal(weapons.items.find(({ itemId }) => itemId === weaponA.itemId)?.count, 2)
  assert.deepEqual(items.oathUpgrades, [
    {
      step: 1,
      options: [
        { name: '첫 진의', count: 2 },
        { name: '다른 첫 진의', count: 1 }
      ]
    },
    { step: 2, options: [{ name: '둘째 진의', count: 1 }] }
  ])
} finally {
  await client.$disconnect()
}
