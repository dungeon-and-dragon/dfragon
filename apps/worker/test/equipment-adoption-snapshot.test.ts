import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  EquipmentAdoptionDateSnapshots,
  EquipmentAdoptionSections,
  JobSkillAdoptionQuery,
  SkillStyleSampleCharacter,
  SkillStyleSampleJob
} from '@dfragon/database'
import { parseCharacterSets } from '@dfragon/server-core/infrastructure/neople/index.js'
import type { EquipmentAdoptionSnapshotRepository } from '../src/application/ranking-stats/repository.js'
import {
  EquipmentAdoptionSnapshotService,
  createEquipmentAdoptionPatchRefreshJob,
  createEquipmentAdoptionSnapshotJob
} from '../src/application/ranking-stats/equipment-adoption-snapshot.js'

// 합성 값이다. 섹션 원문은 Neople 응답 모양만 따른 값이고, DB 읽기와 저장은 메모리 fake다.
// 섹션 이력의 시각 선택과 표본 조건은 packages/database/test/equipment-adoption-snapshot.test.mjs가,
// 같은 캐릭터에서 item-adoption, set-adoption과 같은 수가 나오는지는 container-equipment-adoption-check.mjs가 확인한다.

// Neople /df/jobs의 프리스트(남)와 眞 크루세이더 ID다.
const maleCrusader = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}
const weaponMaster = { jobId: 'synthetic-job', jobGrowId: 'synthetic-grow' }

type Sections = EquipmentAdoptionSections['sections']

const effect = { status: [{ name: '합성 효과' }] }

function sectionsOf({
  weapon = ['weapon-a', '합성 무기', '도'] as [string, string, string | null],
  equipmentSet = ['equipment-set-a', '합성 세트'] as [string, string] | null,
  oathSet = [1, '합성 서약', '합성 옵션'] as [number, string, string | null] | null,
  upgrades = ['고요한 호흡'] as string[]
} = {}): Sections {
  const [itemId, itemName, itemTypeDetail] = weapon

  return {
    equipment: {
      equipment: [
        { slotId: 'WEAPON', itemId, itemName, itemTypeDetail },
        { slotId: 'TITLE', itemId: 'title-a', itemName: '합성 칭호', itemTypeDetail: '칭호' },
        { slotId: 'JACKET', itemId: 'jacket-a', itemName: '합성 상의', itemTypeDetail: '천' },
        {
          slotId: 'SUPPORT',
          itemId: 'support-a',
          itemName: '합성 보조장비',
          itemTypeDetail: '보조장비',
          exaltedInfo: {}
        }
      ],
      setItemInfo:
        equipmentSet === null
          ? []
          : [
              {
                setItemId: equipmentSet[0],
                setItemName: equipmentSet[1],
                active: { setPoint: { current: 2550 }, ...effect }
              }
            ]
    },
    avatar: {
      avatar: [
        { slotId: 'WEAPON', itemId: 'weapon-avatar-a', itemName: '합성 무기 아바타' },
        { slotId: 'AURORA', itemId: 'aura-a', itemName: '합성 오라' }
      ]
    },
    creature: { creature: { itemId: 'creature-a', itemName: '합성 크리쳐' } },
    oath: {
      oath: {
        setInfo:
          oathSet === null
            ? null
            : { setId: oathSet[0], setName: oathSet[1], setOptionName: oathSet[2], active: effect },
        info: { oathUpgrade: { options: upgrades.map((optionName) => ({ optionName })) } }
      }
    }
  }
}

const key = (characterId: string): SkillStyleSampleCharacter => ({ serverId: 'cain', characterId })

function memoryStore({
  famedJobGrows = [weaponMaster] as SkillStyleSampleJob[],
  sections = new Map<string, Sections>(),
  failOn = undefined as string | undefined
} = {}) {
  const sampleOptions: { refetchedFrom?: Date; topCount: number }[] = []
  const sectionOptions: { observedBefore?: Date }[] = []
  const sectionBatches: number[] = []
  const replaced: EquipmentAdoptionDateSnapshots[] = []
  const store: EquipmentAdoptionSnapshotRepository = {
    readFamedJobGrows: async () => famedJobGrows,
    readSample: async (query: JobSkillAdoptionQuery, options) => {
      if (query.jobGrowId === failOn) {
        throw new Error('synthetic read failure')
      }

      const characters = [...sections.keys()].map(key)

      sampleOptions.push(options)

      return { minFame: 117014, characters }
    },
    readSections: async (characters, options) => {
      sectionOptions.push(options)
      sectionBatches.push(characters.length)

      return characters.map((character) => {
        const characterSections = sections.get(character.characterId) ?? {}

        return { ...character, sections: characterSections }
      })
    },
    replaceSnapshots: async (snapshots) => {
      replaced.push(snapshots)
    }
  }

  return { store, sampleOptions, sectionOptions, sectionBatches, replaced }
}

const ports = { parseSets: parseCharacterSets, now: () => new Date(0) }
const ignoreProgress = { reportProgress: () => {} }

test('장비 채택률 날짜 저장 job은 받은 시각 조건으로 읽어 전직, 역할마다 한 행을 그 날짜로 한 번에 바꾼다', async () => {
  const { store, sampleOptions, sectionOptions, replaced } = memoryStore({
    famedJobGrows: [weaponMaster, maleCrusader],
    sections: new Map([['a', sectionsOf()]])
  })
  const job = createEquipmentAdoptionSnapshotJob(new EquipmentAdoptionSnapshotService(store, ports))
  const progress: [number, number | undefined][] = []

  const summary = await job.run(
    {
      snapshotDate: '2026-12-10',
      observedBefore: '2026-12-10T05:00:00+09:00',
      refetchedFrom: '2026-12-03T05:00:00+09:00'
    },
    { reportProgress: (done, total) => progress.push([done, total]) }
  )

  const refetchedFrom = new Date('2026-12-02T20:00:00Z')
  const observedBefore = new Date('2026-12-09T20:00:00Z')

  assert.deepEqual(sampleOptions, Array(4).fill({ refetchedFrom, topCount: 1000 }))
  assert.deepEqual(sectionOptions, Array(4).fill({ observedBefore }))
  assert.equal(replaced.length, 1)
  assert.equal(replaced[0]?.snapshotDate, '2026-12-10')
  assert.deepEqual(
    replaced[0]?.snapshots.map(({ jobGrowId, role, adoption }) => [
      jobGrowId,
      role,
      adoption.minFame,
      adoption.sampleSize
    ]),
    [
      [weaponMaster.jobGrowId, undefined, 117014, 1],
      [maleCrusader.jobGrowId, undefined, 117014, 1],
      [maleCrusader.jobGrowId, 'dealer', 117014, 1],
      [maleCrusader.jobGrowId, 'buffer', 117014, 1]
    ]
  )
  assert.deepEqual(progress, [
    [0, 2],
    [1, 2],
    [2, 2]
  ])
  assert.deepEqual(summary, { jobGrows: 2, rows: 4 })
  assert.equal(job.schedule, undefined)
})

test('장비 채택률 날짜 저장 job은 시각을 주지 않으면 조건 없이 가장 늦게 받은 섹션을 읽는다', async () => {
  const { store, sampleOptions, sectionOptions } = memoryStore({
    sections: new Map([['a', sectionsOf()]])
  })

  await createEquipmentAdoptionSnapshotJob(new EquipmentAdoptionSnapshotService(store, ports)).run(
    { snapshotDate: '2026-12-02' },
    ignoreProgress
  )

  assert.deepEqual(sampleOptions, [{ refetchedFrom: undefined, topCount: 1000 }])
  assert.deepEqual(sectionOptions, [{ observedBefore: undefined }])
})

test('패치 뒤 장비 채택률 갱신 job은 매시 30분에 패치 뒤 상세나 장비를 다시 받은 표본으로 패치 날짜의 값을 바꾼다', async () => {
  const { store, sampleOptions, sectionOptions, replaced } = memoryStore({
    sections: new Map([['a', sectionsOf()]])
  })
  const job = createEquipmentAdoptionPatchRefreshJob(
    new EquipmentAdoptionSnapshotService(store, ports)
  )

  const summary = await job.run({}, ignoreProgress)

  assert.equal(job.schedule, '30 * * * *')
  assert.deepEqual(sampleOptions, [
    { refetchedFrom: new Date('2026-12-02T20:00:00Z'), topCount: 1000 }
  ])
  assert.deepEqual(sectionOptions, [{ observedBefore: undefined }])
  assert.deepEqual(
    replaced.map(({ snapshotDate }) => snapshotDate),
    ['2026-12-03']
  )
  assert.deepEqual(summary, { jobGrows: 1, rows: 1 })
  assert.equal(job.argsSchema.safeParse({ snapshotDate: '2026-12-03' }).success, false)
})

test('부위별 아이템, 장비 세트, 서약 세트와 옵션, 묵언의 진의 단계별 선택지를 센다', async () => {
  const { store, replaced } = memoryStore({
    sections: new Map([
      ['a', sectionsOf({ upgrades: ['고요한 호흡', '자애의 마음'] })],
      ['b', sectionsOf({ upgrades: ['고요한 호흡', '굳센 의지'] })],
      [
        'c',
        sectionsOf({
          weapon: ['weapon-b', '합성 다른 무기', null],
          equipmentSet: null,
          oathSet: [2, '합성 다른 서약', null],
          upgrades: ['맑은 정신']
        })
      ],
      [
        'd',
        sectionsOf({ weapon: ['weapon-a', '합성 무기 옛 이름', null], oathSet: null, upgrades: [] })
      ]
    ])
  })

  await createEquipmentAdoptionSnapshotJob(new EquipmentAdoptionSnapshotService(store, ports)).run(
    { snapshotDate: '2026-12-02' },
    ignoreProgress
  )

  const adoption = replaced[0]?.snapshots[0]?.adoption
  const single = (itemId: string, name: string, typeDetail: string | null) => [
    { itemId, name, typeDetail, count: 4 }
  ]

  assert.deepEqual(adoption, {
    minFame: 117014,
    sampleSize: 4,
    items: [
      { slotId: 'CREATURE', items: single('creature-a', '합성 크리쳐', null) },
      { slotId: 'SUPPORT', items: single('support-a', '합성 보조장비', '보조장비') },
      { slotId: 'TITLE', items: single('title-a', '합성 칭호', '칭호') },
      {
        slotId: 'WEAPON',
        items: [
          { itemId: 'weapon-a', name: '합성 무기', typeDetail: '도', count: 3 },
          { itemId: 'weapon-b', name: '합성 다른 무기', typeDetail: null, count: 1 }
        ]
      },
      { slotId: 'WEAPON_AVATAR', items: single('weapon-avatar-a', '합성 무기 아바타', null) }
    ],
    equipmentSets: [
      { setId: 'equipment-set-a', name: '합성 세트', count: 3 },
      { setId: null, name: null, count: 1 }
    ],
    oathSets: [
      { setId: 1, name: '합성 서약', count: 2, options: [{ name: '합성 옵션', count: 2 }] },
      { setId: 2, name: '합성 다른 서약', count: 1, options: [{ name: null, count: 1 }] },
      { setId: null, name: null, count: 1, options: [{ name: null, count: 1 }] }
    ],
    oathUpgrades: [
      {
        step: 1,
        options: [
          { name: '고요한 호흡', count: 2 },
          { name: '맑은 정신', count: 1 }
        ]
      },
      {
        step: 2,
        options: [
          { name: '굳센 의지', count: 1 },
          { name: '자애의 마음', count: 1 }
        ]
      }
    ]
  })
})

test('네 섹션 가운데 하나라도 없거나 원문을 읽지 못한 캐릭터는 표본 수에도 넣지 않는다', async () => {
  const { oath: _oath, ...withoutOath } = sectionsOf()
  const { store, replaced } = memoryStore({
    sections: new Map([
      ['counted', sectionsOf()],
      ['no-oath', withoutOath],
      [
        'broken-oath',
        { ...sectionsOf(), oath: { oath: { info: { oathUpgrade: { options: 'x' } } } } }
      ],
      ['broken-equipment', { ...sectionsOf(), equipment: { equipment: 'x' } }]
    ])
  })

  await createEquipmentAdoptionSnapshotJob(new EquipmentAdoptionSnapshotService(store, ports)).run(
    { snapshotDate: '2026-12-02' },
    ignoreProgress
  )

  assert.equal(replaced[0]?.snapshots[0]?.adoption.sampleSize, 1)
})

test('표본을 500명씩 나눠 읽고 모든 캐릭터를 센다', async () => {
  const sections = new Map(
    Array.from({ length: 1001 }, (_, index) => [`c${index}`, sectionsOf()] as const)
  )
  const { store, sectionBatches, replaced } = memoryStore({ sections })

  await createEquipmentAdoptionSnapshotJob(new EquipmentAdoptionSnapshotService(store, ports)).run(
    { snapshotDate: '2026-12-02' },
    ignoreProgress
  )

  assert.deepEqual(sectionBatches, [500, 500, 1])
  assert.equal(replaced[0]?.snapshots[0]?.adoption.sampleSize, 1001)
})

test('장비 채택률 날짜 저장 job은 날짜 없이, 시간대 없는 시각, 모르는 인자로 실행하지 않는다', () => {
  const { store } = memoryStore()
  const { argsSchema } = createEquipmentAdoptionSnapshotJob(
    new EquipmentAdoptionSnapshotService(store, ports)
  )

  assert.equal(argsSchema.safeParse({}).success, false)
  assert.equal(argsSchema.safeParse({ snapshotDate: '2026-12-02T00:00:00Z' }).success, false)
  assert.equal(
    argsSchema.safeParse({ snapshotDate: '2026-12-02', observedBefore: '2026-12-03T05:00:00' })
      .success,
    false
  )
  assert.equal(
    argsSchema.safeParse({ snapshotDate: '2026-12-02', fetchedBefore: '2026-12-03T05:00:00+09:00' })
      .success,
    false
  )
  assert.equal(
    argsSchema.safeParse({
      snapshotDate: '2026-12-10',
      observedBefore: '2026-12-10T05:00:00+09:00',
      refetchedFrom: '2026-12-03T05:00:00+09:00'
    }).success,
    true
  )
})

test('장비 채택률 날짜 저장 job은 중간 전직의 계산이 실패하면 그 날짜의 행을 바꾸지 않는다', async () => {
  const { store, replaced } = memoryStore({
    famedJobGrows: [weaponMaster, maleCrusader],
    failOn: maleCrusader.jobGrowId
  })

  await assert.rejects(
    createEquipmentAdoptionSnapshotJob(new EquipmentAdoptionSnapshotService(store, ports)).run(
      { snapshotDate: '2026-12-02' },
      ignoreProgress
    )
  )

  assert.deepEqual(replaced, [])
})
