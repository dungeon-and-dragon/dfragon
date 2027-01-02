// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { equipmentSimulationSchema } from '#entities/character-detail'
import { enchantOptionsSchema } from '#entities/item'
import { syntheticSimulation } from '#pages/character-simulator/api/simulation.fixture'
import { skillRatesResponseSchema } from '#pages/character-simulator/api/useSkillRatesSimulation'
import { simulatorCatalogView } from './simulator-catalog'
import { simulatorDiffOf } from './simulator-diff'
import {
  hasChanges,
  NO_CHANGES,
  simulationBody,
  simulatorReducer,
  toEquipmentSet
} from './simulator-draft'
import { simulatorHistoryReducer } from './simulator-history'
import { toSimulatorOath } from './simulator-oath'
import { encodeChanges, restoreChanges, simulatorCatalogRequest } from './simulator-share'
import { toSimulatorSwitching } from './simulator-switching'

const fixture = characterDetailFixture('dealer')
const { character } = fixture
const { jobId, jobGrowId } = character
const job = { jobId, jobGrowId, role: 'dealer', mainStat: '힘' } as const

const oldEmblem = {
  slotNo: 1,
  slotColor: '붉은빛',
  itemId: 'a'.repeat(32),
  itemName: '착용 엠블렘',
  itemRarity: '레어'
}
const avatar = {
  slotName: null,
  itemId: null,
  itemName: null,
  itemRarity: '레어',
  optionAbility: null,
  clone: null
}
const detail = {
  ...fixture,
  character,
  statusAnalysis: {
    dungeonCrit: null,
    element: null,
    efficiency: {
      role: 'dealer' as const,
      mainStat: '힘',
      dungeonElement: null,
      mainStatGain: null,
      attackGain: null
    }
  },
  creature: {
    itemId: 'c'.repeat(32),
    itemName: '테스트 크리쳐',
    itemRarity: '레어',
    artifact: [
      { slotColor: 'RED', itemId: 'd'.repeat(32), itemName: '착용 아티팩트', itemRarity: '유니크' }
    ]
  },
  avatar: [
    { ...avatar, slotId: 'HEADGEAR', emblems: [oldEmblem] },
    { ...avatar, slotId: 'HAIR', emblems: [] },
    { ...avatar, slotId: 'JACKET', emblems: [{ ...oldEmblem, slotColor: '플래티넘' }] },
    { ...avatar, slotId: 'PANTS', emblems: [{ ...oldEmblem, slotColor: '플래티넘' }] },
    { ...avatar, slotId: 'FACE', emblems: [{ ...oldEmblem, slotColor: '노란빛' }] }
  ],
  buff: {
    ...fixture.buff,
    avatar: {
      skillInfo: null,
      avatar: [{ ...avatar, slotId: 'PANTS', emblems: [{ ...oldEmblem, slotColor: '플래티넘' }] }]
    }
  }
}

const option = (id: string) => ({
  id,
  itemId: 'b'.repeat(32),
  itemName: id,
  itemRarity: '유니크' as const,
  status: 'ready' as const
})
const pending = {
  id: 'green-legendary',
  itemId: null,
  itemName: null,
  itemRarity: '레전더리',
  status: 'pending'
} as const
const { simulatorCatalog } = enchantOptionsSchema.parse({
  slots: [],
  slotItems: [],
  simulatorCatalog: {
    emblems: {
      붉은빛: [
        { ...option('emblem-red'), ...job },
        { ...option('emblem-red'), ...job, mainStat: null },
        { ...option('other-job'), ...job, jobId: 'f'.repeat(32) },
        { ...option('other-growth'), ...job, jobGrowId: 'f'.repeat(32) },
        { ...option('other-role'), ...job, role: 'buffer' },
        { ...option('other-stat'), ...job, mainStat: '지능' }
      ],
      노란빛: [],
      녹색빛: [],
      푸른빛: [],
      다색: []
    },
    platinum: {
      normal: [{ ...option('normal-platinum'), ...job }],
      buff: [{ ...option('buff-platinum'), ...job }]
    },
    artifacts: { RED: [option('red-unique')], BLUE: [option('blue-unique')], GREEN: [pending] }
  }
})

const source = { detail, role: 'dealer', catalog: simulatorCatalog } as const
const catalog = simulatorCatalogView(source, null)
const switching = toSimulatorSwitching(detail, 'dealer')!
const context = {
  wornRows: [],
  wornOath: toSimulatorOath(detail),
  equipmentSet: toEquipmentSet(detail),
  avatarPresetAvailable: true,
  switching,
  catalog: source
}

it('색상 일괄 선택은 장착 가능한 옵션만 같은 색 소켓에 넣고 개별 소켓은 해제할 수 있다', () => {
  const red = catalog.sockets.filter(({ color }) => color === '붉은빛')
  expect(red.map(({ slotId, slotNo }) => [slotId, slotNo])).toEqual([
    ['HEADGEAR', 1],
    ['HEADGEAR', 2],
    ['HAIR', 1],
    ['HAIR', 2]
  ])
  expect(red[0]?.options.map(({ id }) => id)).toEqual(['emblem-red'])
  const applied = simulatorReducer(NO_CHANGES, {
    type: 'emblemColor',
    catalog,
    color: '붉은빛',
    optionId: 'emblem-red'
  })
  const removed = simulatorReducer(applied, {
    type: 'avatarEmblem',
    catalog,
    slotId: 'HEADGEAR',
    slotNo: 1,
    optionId: null
  })

  expect(simulationBody([], null, removed)).toEqual({
    equipment: [],
    avatarEmblems: [
      { slotId: 'HAIR', slotNo: 1, optionId: 'emblem-red' },
      { slotId: 'HAIR', slotNo: 2, optionId: 'emblem-red' },
      { slotId: 'HEADGEAR', slotNo: 1, optionId: null },
      { slotId: 'HEADGEAR', slotNo: 2, optionId: 'emblem-red' }
    ]
  })
  expect(
    simulatorReducer(removed, {
      type: 'emblemColor',
      catalog,
      color: '붉은빛',
      optionId: 'other-stat'
    })
  ).toEqual(removed)
})

it('일반과 버프 강화 플래티넘 네 곳, 아티팩트의 선택과 명시적 해제를 주소로 복원한다', () => {
  const jacket = simulatorReducer(NO_CHANGES, {
    type: 'avatarEmblem',
    catalog,
    slotId: 'JACKET',
    slotNo: 1,
    optionId: 'normal-platinum'
  })
  const pants = simulatorReducer(jacket, {
    type: 'avatarEmblem',
    catalog,
    slotId: 'PANTS',
    slotNo: 1,
    optionId: null
  })
  const buffJacket = simulatorReducer(pants, {
    type: 'buffPlatinum',
    catalog,
    slotId: 'JACKET',
    optionId: 'buff-platinum'
  })
  const buffPants = simulatorReducer(buffJacket, {
    type: 'buffPlatinum',
    catalog,
    slotId: 'PANTS',
    optionId: null
  })
  const red = simulatorReducer(buffPants, {
    type: 'artifact',
    catalog,
    color: 'RED',
    optionId: null
  })
  const blue = simulatorReducer(red, {
    type: 'artifact',
    catalog,
    color: 'BLUE',
    optionId: 'blue-unique'
  })
  const artifacts = simulatorReducer(blue, {
    type: 'artifact',
    catalog,
    color: 'GREEN',
    optionId: pending.id
  })
  const restored = restoreChanges(context, encodeChanges(artifacts))

  expect(hasChanges(restored)).toBe(true)
  expect(simulationBody([], null, restored, simulatorCatalogRequest(context, restored))).toEqual({
    equipment: [],
    avatarEmblems: [
      { slotId: 'JACKET', slotNo: 1, optionId: 'normal-platinum' },
      { slotId: 'PANTS', slotNo: 1, optionId: null }
    ],
    buffPlatinum: { JACKET: 'buff-platinum', PANTS: null },
    artifacts: { RED: null, BLUE: 'blue-unique', GREEN: pending.id }
  })
  expect(simulatorDiffOf(context, restored).direct).toContainEqual({
    kind: 'artifact',
    color: 'GREEN',
    before: catalog.artifacts.GREEN.wornItemName,
    after: '레전더리',
    pending: true
  })
})

it('수치 미정 아티팩트를 숨기면 아이템 ID가 같은 착용 항목만 선택지에서 제외한다', () => {
  const worn = detail.creature.artifact[0]!
  const hidden = { ...pending, id: 'hidden-red', itemId: worn.itemId }
  const visible = { ...option('pending-red'), status: 'pending' as const, itemName: worn.itemName }
  const updated = {
    ...simulatorCatalog,
    artifacts: { ...simulatorCatalog.artifacts, RED: [visible], GREEN: [] },
    hiddenArtifacts: { RED: [hidden], BLUE: [], GREEN: [pending] }
  }
  const { artifacts } = simulatorCatalogView({ ...source, catalog: updated }, null)
  expect(artifacts.RED.wornHidden).toBe(true)
  expect(artifacts.GREEN.wornHidden).toBe(false)
  expect(artifacts.RED.options).toEqual([visible])
})

it('숨긴 아티팩트는 링크와 프리셋에서 복원하고 다른 항목으로 교체한 뒤에는 다시 선택할 수 없다', () => {
  const hidden = { ...option('hidden'), itemId: 'e'.repeat(32), itemName: '[이벤트] 합성 발톱' }
  const { simulatorCatalog: updated } = enchantOptionsSchema.parse({
    slots: [],
    slotItems: [],
    simulatorCatalog: {
      ...simulatorCatalog,
      artifacts: { ...simulatorCatalog.artifacts, GREEN: [] },
      hiddenArtifacts: { RED: [], BLUE: [hidden], GREEN: [pending] }
    }
  })
  const current = { ...context, catalog: { ...source, catalog: updated } }
  const view = simulatorCatalogView(current.catalog, null)
  expect(view.artifacts.BLUE.options).toEqual([option('blue-unique')])
  expect(view.artifacts.GREEN.options).toEqual([])
  const artifacts = { RED: hidden.id, BLUE: hidden.id, GREEN: pending.id }
  const changes = { ...NO_CHANGES, artifacts }
  const preset = simulatorHistoryReducer(
    { changes: NO_CHANGES, previous: [] },
    { type: 'loadPreset', context: current, changes }
  )
  for (const restored of [restoreChanges(current, encodeChanges(changes)), preset.changes]) {
    const request = simulatorCatalogRequest(current, restored)
    expect(request).toEqual({ artifacts: { BLUE: hidden.id, GREEN: pending.id } })
    expect(hasChanges(restored, request)).toBe(true)
    expect(simulatorDiffOf(current, restored).direct).toMatchObject([
      { kind: 'artifact', color: 'BLUE', after: '합성 발톱', pending: false },
      { kind: 'artifact', color: 'GREEN', after: '레전더리', pending: true }
    ])
  }
  const edit = { type: 'artifact', catalog: view, color: 'BLUE' } as const
  const changed = simulatorReducer(preset.changes, { ...edit, optionId: 'blue-unique' })
  expect(changed.artifacts).toEqual({ BLUE: 'blue-unique', GREEN: pending.id })
  expect(simulatorReducer(changed, { ...edit, optionId: hidden.id })).toEqual(changed)
})

it('프리셋의 삭제된 옵션, 다른 직업 옵션과 빈 소켓 해제는 요청, 변경 내역, dirty 판정에서 제외한다', () => {
  const saved = {
    ...NO_CHANGES,
    avatarEmblems: [
      { slotId: 'HEADGEAR', slotNo: 1, optionId: 'other-job' },
      { slotId: 'HEADGEAR', slotNo: 2, optionId: 'deleted-emblem' },
      { slotId: 'HAIR', slotNo: 2, optionId: null }
    ],
    buffPlatinum: { JACKET: 'deleted-platinum' },
    artifacts: { RED: 'deleted-artifact' }
  } satisfies typeof NO_CHANGES
  const waiting = { ...context, catalog: null }
  const initial = { changes: NO_CHANGES, previous: [] }
  const pending = simulatorHistoryReducer(initial, {
    type: 'loadPreset',
    context: waiting,
    changes: saved
  }).changes
  const restored = simulatorHistoryReducer(initial, {
    type: 'loadPreset',
    context,
    changes: saved
  })

  expect(pending.avatarEmblems).toHaveLength(3)
  expect(restored).toBe(initial)
  for (const [currentContext, changes] of [
    [waiting, pending],
    [context, pending],
    [context, restored.changes]
  ] as const) {
    const request = simulatorCatalogRequest(currentContext, changes)
    expect(simulationBody([], null, changes, request)).toEqual({ equipment: [] })
    expect(simulatorDiffOf(currentContext, changes).direct).toEqual([])
    expect(hasChanges(changes, request)).toBe(false)
  }
})

it('짙편린은 마지막에 고른 등급의 수량을 우선하고 레전더리를 별도 필드로 보낸다', () => {
  const unique = simulatorReducer(NO_CHANGES, { type: 'switchingEquipment', switching, count: 10 })
  const mixed = simulatorReducer(unique, { type: 'legendarySwitching', switching, count: 5 })
  const raised = simulatorReducer(mixed, { type: 'switchingEquipment', switching, count: 11 })
  const restored = restoreChanges(context, encodeChanges(raised))

  expect(simulationBody([], null, mixed)).toEqual({
    equipment: [],
    switchingEquipment: 7,
    legendarySwitching: 5
  })
  expect(simulationBody([], null, restored)).toEqual({
    equipment: [],
    switchingEquipment: 11,
    legendarySwitching: 1
  })
  expect(restored.buffLevel).toBeNull()
  const result = syntheticSimulation(detail, { equipment: [], legendarySwitching: 4 })
  expect(result.simulated).toEqual(result.baseline)
  expect(result.meta?.legendarySwitching).toEqual({ count: 4, status: 'pending' })
})

it('크리쳐가 없는 캐릭터도 미정 옵션을 보존하고 크리쳐를 고르면 수치가 있는 아티팩트를 고를 수 있다', () => {
  const withoutCreature = { ...source, detail: { ...detail, creature: null } }
  const waiting = simulatorCatalogView(withoutCreature, null)
  const added = simulatorCatalogView(withoutCreature, null, true)

  expect(waiting.artifacts.BLUE.options).toEqual([])
  expect(waiting.artifacts.GREEN.options).toEqual([pending])
  expect(added.artifacts.BLUE.options).toEqual([option('blue-unique')])
})

it('장비 점수와 스킬 퍼쿨은 계산이 없어도 아티팩트와 레전더리의 미정 메타를 보존한다', () => {
  const meta = {
    pendingArtifacts: ['GREEN', 'BLUE'],
    legendarySwitching: { count: 2, status: 'pending' }
  }
  expect(equipmentSimulationSchema.parse({ baseline: null, simulated: null, meta }).meta).toEqual(
    meta
  )
  expect(skillRatesResponseSchema.parse({ skillRates: null, meta })).toEqual({
    skillRates: null,
    meta
  })
})
