import {
  type SimulatorCatalogItemInput,
  simulatorArtifactDefaults,
  simulatorCatalogItemSchema,
  simulatorCatalogSeed
} from '@dfragon/lib/simulator-catalog'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import test, { type TestContext } from 'node:test'
import type {
  CharacterBasicInput,
  CharacterHistoryInput,
  CharacterScoreInput,
  LabItemPriceRow,
  StoredCharacterHistorySnapshot
} from '@dfragon/database'
import { NEOPLE_CHARACTER_SECTIONS } from '@dfragon/neople'
import { equipmentVariantsOf } from '@dfragon/lib/equipment-variants'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { toSectionBodies } from '@dfragon/server-core/domain/character-history/index.js'
import { createNeopleClientForTest } from '@dfragon/neople'
import {
  createNeopleCatalog,
  parseCharacterBasic
} from '@dfragon/server-core/infrastructure/neople/index.js'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import {
  ScoreEngineOverloadedError,
  type ScoreCalculator,
  type ScoreEngineInput,
  type ScoreEngineResult,
  type ScoreSimulationInput
} from '@dfragon/server-core/domain/score/index.js'
import type {
  ScoreWorker,
  ScoreWorkerMessage,
  ScoreWorkerRequest
} from '@dfragon/server-core/infrastructure/score/index.js'
import { openNativeScore } from '@dfragon/server-core/infrastructure/score/index.js'
import {
  REAL_SCORE_LIBRARY_PATH,
  payloadsFromEngineInput,
  readEngineInput
} from '@dfragon/server-core/test/score-fixtures.js'
import {
  type SimulationFeatures,
  supportsSimulation
} from '../src/domain/equipment-simulation/index.js'
import { emptyCharacterHistoryRepository } from '../src/application/character-history/repository.js'
import { TEST_ENCHANT_CARDS } from './fixtures/enchant-cards.js'
import type { FindGameItem } from '../src/application/lab-items/ports.js'
import { equipmentSimulationFailureResponse } from '../src/presentation/http/equipment-simulation/failures.js'
import { type ApiHttpAppOptions, createApiHttpApp } from '../src/runtime/api-app.js'
import { createApiRuntimeOptions } from '../src/runtime/application.js'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'
import { testNeopleBudget } from './fixtures/neople-budget.js'
import { memoryTimelineRequests } from './timeline-request-fixtures.js'

const NativeResponse = globalThis.Response

type FixtureName = 'dealer-blade' | 'buffer-muse'
type Item = Record<string, unknown>
type Reply = (request: ScoreWorkerRequest) => ScoreEngineResult | null

const INVALID_REQUEST = 'INVALID_SIMULATION_REQUEST'
const SYNTHETIC_LIBRARY_PATH = '/synthetic/libdnfscore.so'

test('점수 대기열이 가득 차면 재시도 시간을 붙인 정제된 503 응답으로 거절한다', () => {
  assert.deepEqual(equipmentSimulationFailureResponse(new ScoreEngineOverloadedError()), {
    status: 503,
    headers: { 'Retry-After': '1' },
    body: {
      error: {
        code: 'SCORE_ENGINE_BUSY',
        message: '현재 점수 계산을 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.'
      }
    }
  })
})

// 합성 결과다. 실제 엔진을 열지 않고, fake worker가 요청마다 이 결과로 답한다.
const versions = {
  package: 'dnfscore-native 0.5.0',
  rules_rev: 'rev15',
  bundle_id: 'phase33-rev15a'
}
const cardVersions = {
  package: 'dnfscore-native 0.5.0',
  rulesRev: 'rev15',
  bundleId: 'phase33-rev15a'
}

function engineResult(calculator: ScoreCalculator, input: ScoreEngineInput): ScoreEngineResult {
  const result: ScoreEngineResult = {
    calculator,
    score: 1741,
    skipped: null,
    approximate_score: null,
    approximate_source: null,
    warning: null,
    versions,
    display: { role: 'dealer', switchingLevel: 3, buff30: null, buff50: null, mainStat: '힘' }
  }

  if (input.simulation === undefined) {
    return result
  }

  return {
    ...result,
    simulation: {
      score: 1802,
      skipped: null,
      approximate_score: null,
      approximate_source: null,
      warning: null,
      display: { buff30: null, buff50: null }
    }
  }
}

function cardScore(calculator: ScoreCalculator, value: number) {
  return { calculator, value, skipped: null, approximate: null, versions: cardVersions }
}

// 표본 dealer-blade의 착용 명성이다.
const WORN_FAME = 77_045
const NO_FAME = { baseline: null, simulated: null }

const UNCHANGED_FAME = { baseline: WORN_FAME, simulated: WORN_FAME }

// 합성 아이템 상세로 바꾼 칸의 명성은 의미가 없어, 점수만 보는 테스트는 명성을 빼고 비교한다. 명성은
// equipment-simulation-fame.test.ts가 확인한다.
function scoresOf({ status, body }: { status: number; body: Record<string, unknown> }) {
  const { fame: _fame, ...scores } = body

  return { status, body: scores }
}

/** 엔진 worker의 메시지만 흉내 내고, 받은 요청을 남긴다. 답이 null이면 엔진이 오류 코드로 거부한 경우다. */
function scoring(reply: Reply = ({ calculator, input }) => engineResult(calculator, input)) {
  const requests: ScoreWorkerRequest[] = []
  const spawnScoreWorker = (): ScoreWorker => {
    const events = new EventEmitter()
    const answer = (request: ScoreWorkerRequest): ScoreWorkerMessage => {
      const result = reply(request)
      const text = result === null ? null : JSON.stringify(result)

      return { kind: 'result', id: request.id, text }
    }

    return {
      postMessage: (request) => {
        assert.ok(request.calculator !== 'main_stat')
        requests.push(request)
        queueMicrotask(() => events.emit('message', answer(request)))
      },
      on: events.on.bind(events),
      terminate: async () => undefined
    }
  }

  return { requests, options: { scoreLibraryPath: SYNTHETIC_LIBRARY_PATH, spawnScoreWorker } }
}

function fixture(
  name: FixtureName,
  edit: (items: Item[]) => Item[] = (items) => items,
  catalogItems: Readonly<Record<string, Item>> = {}
) {
  const original = readEngineInput(name)
  const payloads: CharacterPayloads = payloadsFromEngineInput(original)
  const equipment = payloads.equipment.equipment as Item[]
  payloads.equipment = { ...payloads.equipment, equipment: edit(structuredClone(equipment)) }
  const { characterId } = payloads.basic as Record<string, string>
  let fetches = 0
  const details: ApiHttpAppOptions['details'] = {
    fetchDetails: async () => {
      fetches++

      return payloads
    },
    catalog: new CatalogService(async (itemIds) => {
      const found = itemIds.flatMap((itemId) => {
        const data = original.items[itemId] ?? catalogItems[itemId]
        if (data === undefined) {
          return []
        }

        return [[itemId, data] as const]
      })

      return new Map(found)
    })
  }

  return {
    original,
    payloads,
    details,
    path: `/characters/siroco/${characterId}`,
    fetches: () => fetches
  }
}

async function listen(t: TestContext, options: Partial<ApiHttpAppOptions>) {
  const labItems = labItemsOf([...DEFAULT_LAB_ROWS, ...SLOT_LAB_ROWS])
  const { app } = await createApiHttpApp({
    labItems,
    findGameItem: findSlotGameItem,
    search: { searchCharacters: async () => assert.fail('검색을 부르면 안 된다') },
    details: {
      fetchDetails: async () => assert.fail('상세 조회를 부르면 안 된다'),
      catalog: new CatalogService(async () => new Map())
    },
    todayGrade: { fetchShopGrade: async () => assert.fail('오늘의 등급을 부르면 안 된다') },
    writeAccessLog: () => undefined,
    enchantCards: TEST_ENCHANT_CARDS,
    ...options
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')

  return await app.getUrl()
}

async function simulate(origin: string, path: string, body: unknown, init: RequestInit = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  const response = await fetch(new URL(`${path}/simulation`, origin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: text,
    ...init
  })

  return { status: response.status, body: await response.json() }
}

function itemOf(items: readonly unknown[], slotId: string): Item {
  const item = (items as Item[]).find((candidate) => candidate.slotId === slotId)
  assert.notEqual(item, undefined, slotId)

  return item!
}

// 아래 엔진 입력은 DEFAULT_LAB_ROWS의 소유자 항목을 엔진 입력 모양으로 바꾼 값이다.
const DEALER_JACKET_ENCHANT = {
  status: [
    { name: '물리 공격력', value: 110 },
    { name: '마법 공격력', value: 110 },
    { name: '독립 공격력', value: 110 },
    { name: '힘', value: 90 },
    { name: '지능', value: 90 },
    { name: '최종 데미지 증가', value: '2%' }
  ]
}
const BUFFER_WAIST_ENCHANT = {
  reinforceSkill: [
    { jobName: '프리스트(남)', skills: [{ name: '수호의 은총', value: '3' }] },
    { jobName: '프리스트(여)', skills: [{ name: '계시 : 아리아', value: '3' }] },
    { jobName: '마법사(여)', skills: [{ name: '퍼페티어', value: '3' }] },
    { jobName: '아처', skills: [{ name: '센세이션', value: '3' }] },
    { jobName: '거너(여)', skills: [{ name: 'apius::전장정보();', value: '3' }] }
  ],
  status: [
    { name: '힘', value: 120 },
    { name: '지능', value: 120 },
    { name: '체력', value: 120 },
    { name: '정신력', value: 120 },
    { name: '물리 크리티컬 히트', value: '7%' },
    { name: '마법 크리티컬 히트', value: '7%' }
  ]
}

test('솔플 점수는 변경 전후의 엔진 값을 보내고 장비를 그대로 두면 현재 값을 함께 쓴다', async (t) => {
  const { details, path } = fixture('dealer-blade')
  const engine = scoring(({ calculator, input }) => {
    const result = engineResult(calculator, input)
    result.solo_score = 420
    if (result.simulation) {
      result.simulation.solo_score = 453
    }

    return result
  })
  const origin = await listen(t, { details, ...engine.options })
  const worn = await simulate(origin, path, { equipment: [] })
  const changed = await simulate(origin, path, {
    equipment: [{ slotId: 'JACKET', reinforce: 12, amplified: false, enchantId: null }]
  })

  assert.deepEqual(worn.body.solo, { baseline: 420, simulated: 420 })
  assert.deepEqual(changed.body.solo, { baseline: 420, simulated: 453 })
})

test('딜러가 바꾼 부위는 강화 수치와 마법부여만 바꾸고 나머지 칸과 다른 부위는 원본 그대로 엔진에 넣는다', async (t) => {
  const { original, payloads, details, path } = fixture('dealer-blade')
  const before = structuredClone(payloads)
  const engine = scoring()
  const origin = await listen(t, { details, ...engine.options })
  const enchantId = await labEnchantId(origin, 'JACKET', 'dealer')
  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'JACKET', reinforce: 12, amplified: false, enchantId }]
  })

  assert.equal(response.status, 200)
  assert.deepEqual(scoresOf(response).body, {
    baseline: cardScore('equipment', 1741),
    simulated: cardScore('equipment', 1802)
  })
  assert.equal(engine.requests.length, 1)
  const { input, calculator } = engine.requests[0]!
  const { simulation, ...rest } = input
  assert.equal(calculator, 'equipment')
  assert.deepEqual(rest, original)
  assert.deepEqual(simulation, {
    equipment: [
      {
        ...itemOf(original.equipment.equipment as unknown[], 'JACKET'),
        reinforce: 12,
        amplificationName: null,
        enchant: DEALER_JACKET_ENCHANT
      }
    ]
  })
  assert.deepEqual(payloads, before)
})

test('증폭한 부위가 없는 캐릭터의 장비를 증폭으로 바꾸면 원본 계산의 주 스탯으로 증폭 이름을 정하고, 같은 캐릭터는 주 스탯을 다시 계산하지 않는다', async (t) => {
  const { original, details, path } = fixture('dealer-blade')
  const engine = scoring()
  const origin = await listen(t, { details, ...engine.options })
  const body = {
    equipment: [{ slotId: 'WEAPON', reinforce: 10, amplified: true, enchantId: null }]
  }

  const first = await simulate(origin, path, body)
  const second = await simulate(origin, path, body)

  // 원본 무기는 재련 8단계라 강화 13단계로 세므로, 증폭 10단계로 바꿔도 명성은 그대로다.
  assert.deepEqual(first, {
    status: 200,
    body: {
      baseline: cardScore('equipment', 1741),
      simulated: cardScore('equipment', 1802),
      fame: UNCHANGED_FAME
    }
  })
  assert.deepEqual(second, first)
  assert.deepEqual(
    engine.requests.map(({ input }) => input.simulation !== undefined),
    [false, true, true]
  )
  assert.deepEqual(engine.requests[1]!.input.simulation, {
    equipment: [
      {
        ...itemOf(original.equipment.equipment as unknown[], 'WEAPON'),
        reinforce: 10,
        amplificationName: '차원의 힘'
      }
    ]
  })
})

function amplifiedAs(names: Readonly<Record<string, string | null>>) {
  return (items: Item[]) =>
    items.map((item) => {
      const name = names[item.slotId as string]

      if (name === undefined) {
        return item
      }

      return { ...item, amplificationName: name }
    })
}

// 원본 장비 응답 순서는 WEAPON, TITLE, JACKET, SHOULDER, PANTS 순이다.
for (const [name, fixtureName, amplified, changes, expected] of [
  [
    '모든 부위를 같은 이름으로 증폭한 캐릭터는 그 이름을 쓴다',
    'buffer-muse',
    {
      WEAPON: '차원의 체력',
      JACKET: '차원의 체력',
      SHOULDER: '차원의 체력',
      PANTS: null,
      WAIST: '차원의 체력',
      SHOES: '차원의 체력',
      AMULET: '차원의 체력',
      WRIST: '차원의 체력',
      RING: '차원의 체력',
      SUPPORT: '차원의 체력',
      MAGIC_STON: '차원의 체력',
      EARRING: '차원의 체력'
    },
    [{ slotId: 'PANTS', reinforce: 10, amplified: true, enchantId: null }],
    '차원의 체력'
  ],
  [
    '증폭 이름이 섞이면 원본에서 가장 많이 쓴 이름을 쓰고, 칭호와 요청에서 증폭을 푼 부위는 이름 선택을 바꾸지 않는다',
    'dealer-blade',
    { WEAPON: '차원의 지능', TITLE: '차원의 지능', JACKET: '차원의 힘', SHOULDER: '차원의 힘' },
    [
      { slotId: 'JACKET', reinforce: 0, amplified: false, enchantId: null },
      { slotId: 'PANTS', reinforce: 10, amplified: true, enchantId: null }
    ],
    '차원의 힘'
  ],
  [
    '가장 많이 쓴 이름이 동률이면 장비 응답에서 먼저 나온 이름을 쓴다',
    'dealer-blade',
    { JACKET: '차원의 지능', SHOULDER: '차원의 힘' },
    [{ slotId: 'PANTS', reinforce: 10, amplified: true, enchantId: null }],
    '차원의 지능'
  ]
] as const) {
  test(`강화한 장비를 증폭으로 바꿀 때 ${name}, 주 스탯 계산은 하지 않는다`, async (t) => {
    const { payloads, details, path } = fixture(fixtureName, amplifiedAs(amplified))
    const engine = scoring()
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: changes })

    assert.equal(response.status, 200)
    assert.equal(engine.requests.length, 1)
    const items = payloads.equipment.equipment as unknown[]
    const pants = engine.requests[0]!.input.simulation!.equipment.find(
      (item) => item.slotId === 'PANTS'
    )
    assert.deepEqual(pants, {
      ...itemOf(items, 'PANTS'),
      reinforce: 10,
      amplificationName: expected
    })
  })
}

test('4스탯 항목이 있는 묶음은 주스탯을 계산하지 않고 그 항목을 엔진에 넣는다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse', (items) =>
    items.map((item) => ({ ...item, amplificationName: null }))
  )
  const engine = scoring()
  const origin = await listen(t, { details, ...engine.options })
  const enchantId = await labEnchantId(origin, 'WEAPON', 'buffer')

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'WEAPON', reinforce: 11, amplified: false, enchantId }]
  })

  assert.equal(response.status, 200)
  assert.equal(engine.requests.length, 1)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [
      {
        ...itemOf(payloads.equipment.equipment as unknown[], 'WEAPON'),
        reinforce: 11,
        amplificationName: null,
        enchant: {
          status: [
            { name: '힘', value: 100 },
            { name: '지능', value: 100 },
            { name: '체력', value: 100 },
            { name: '정신력', value: 100 }
          ]
        }
      }
    ]
  })
})

test('버퍼는 버프 점수로 계산하고, 증폭을 유지한 장비는 원본 증폭 이름을 두며 증폭을 끈 장비는 이름을 지운다', async (t) => {
  const { original, details, path } = fixture('buffer-muse')
  const engine = scoring()
  const origin = await listen(t, { details, ...engine.options })
  const enchantId = await labEnchantId(origin, 'WAIST', 'buffer')
  const response = await simulate(origin, path, {
    equipment: [
      { slotId: 'WEAPON', reinforce: 13, amplified: true, enchantId: null },
      { slotId: 'WAIST', reinforce: 11, amplified: false, enchantId }
    ]
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.baseline.calculator, 'buff')
  assert.equal(response.body.simulated.calculator, 'buff')
  assert.deepEqual(
    engine.requests.map(({ calculator }) => calculator),
    ['buff']
  )
  const items = original.equipment.equipment as unknown[]
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [
      { ...itemOf(items, 'WEAPON'), reinforce: 13, amplificationName: '차원의 정신력' },
      {
        ...itemOf(items, 'WAIST'),
        reinforce: 11,
        amplificationName: null,
        enchant: BUFFER_WAIST_ENCHANT
      }
    ]
  })
})

test('바꾼 부위가 없으면 시뮬레이션 입력 없이 원본을 한 번 계산해 두 칸에 같은 점수를 준다', async (t) => {
  const { original, details, path } = fixture('dealer-blade')
  const engine = scoring()
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [] })

  assert.deepEqual(response, {
    status: 200,
    body: {
      baseline: cardScore('equipment', 1741),
      simulated: cardScore('equipment', 1741),
      fame: UNCHANGED_FAME
    }
  })
  assert.equal(engine.requests.length, 1)
  assert.deepEqual(engine.requests[0]!.input, original)
})

// 점수 기록이 오지 않으면 대기에서 멈추지 않고 실패하도록 timeout을 둔다.
test('시뮬레이션은 상세 조회와 같은 캐릭터 캐시를 쓰고, 상세 본문 캐시와 조회 기록을 남기지 않는다', {
  timeout: 10_000
}, async (t) => {
  const { payloads, details, path, fetches } = fixture('dealer-blade')
  // golden 입력의 기본 정보는 가명이라 모험단이 없어 저장하지 않으므로, 상세 조회가 기록하는 합성 값을 넣는다.
  Object.assign(payloads.basic, { serverId: 'siroco', adventureName: '합성모험단', fame: 61234 })
  const engine = scoring()
  const basics: CharacterBasicInput[] = []
  const scores: CharacterScoreInput[] = []
  const origin = await listen(t, {
    details,
    ...engine.options,
    recordCharacterBasic: async (input) => {
      basics.push(input)
    },
    recordCharacterScore: async (input) => {
      scores.push(input)
    }
  })

  const simulated = await simulate(origin, path, {
    equipment: [{ slotId: 'WEAPON', reinforce: 12, amplified: false, enchantId: null }]
  })
  const detail = await fetch(new URL(path, origin))
  await detail.arrayBuffer()
  while (scores.length === 0) {
    await new Promise((resolve) => setTimeout(resolve, 5))
  }

  assert.equal(simulated.status, 200)
  assert.equal(detail.status, 200)
  assert.equal(fetches(), 1)
  // 시뮬레이션이 상세 본문을 저장했다면 상세 조회는 점수를 다시 계산하지 않는다.
  assert.deepEqual(
    engine.requests.map(({ input }) => input.simulation !== undefined),
    [true, false]
  )
  assert.equal(basics.length, 1)
  assert.deepEqual(
    scores.map(({ score }) => score),
    [1741]
  )
})

test('엔진이 없으면 두 점수 모두 null이다', async (t) => {
  const { details, path } = fixture('dealer-blade')
  const origin = await listen(t, { details })

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'WEAPON', reinforce: 10, amplified: true, enchantId: null }]
  })

  assert.deepEqual(response, {
    status: 200,
    body: { baseline: null, simulated: null, fame: NO_FAME }
  })
})

for (const [name, change, expectedRequests, fame] of [
  [
    '시뮬레이션 입력을 거부하면',
    { slotId: 'WEAPON', reinforce: 12, amplified: false, enchantId: null },
    [true],
    UNCHANGED_FAME
  ],
  [
    '주 스탯을 내지 않으면 시뮬레이션 입력을 보내지 않고',
    { slotId: 'WEAPON', reinforce: 10, amplified: true, enchantId: null },
    [false],
    NO_FAME
  ]
] as const) {
  test(`옛 엔진이 ${name} 두 점수 모두 null이다`, async (t) => {
    const { details, path } = fixture('dealer-blade')
    // 배포된 엔진은 모르는 simulation 키를 오류 코드로 거부하고 display.mainStat을 내지 않는다.
    const engine = scoring(({ calculator, input }) => {
      if (input.simulation !== undefined) {
        return null
      }

      const { mainStat: _mainStat, ...display } = engineResult(calculator, input).display

      return { ...engineResult(calculator, input), display }
    })
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [change] })

    assert.deepEqual(response, { status: 200, body: { baseline: null, simulated: null, fame } })
    assert.deepEqual(
      engine.requests.map(({ input }) => input.simulation !== undefined),
      expectedRequests
    )
  })
}

test('엔진이 지원하지 않는 변경은 시뮬레이션 점수 없이 건너뛴 사유를 준다', async (t) => {
  const { details, path } = fixture('dealer-blade')
  const skipped = { kind: 'simulation', message: '지원하지 않는 변경' }
  const engine = scoring(({ calculator, input }) => {
    const result = engineResult(calculator, input)

    return { ...result, simulation: { ...result.simulation!, score: null, skipped } }
  })
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'WEAPON', reinforce: 12, amplified: false, enchantId: null }]
  })

  assert.deepEqual(response.body, {
    baseline: cardScore('equipment', 1741),
    simulated: {
      calculator: 'equipment',
      value: null,
      skipped,
      approximate: null,
      versions: cardVersions
    },
    fame: UNCHANGED_FAME
  })
})

const change = { slotId: 'JACKET', reinforce: 10, amplified: false, enchantId: null }
const invalidBodies: readonly (readonly [string, unknown])[] = [
  ['깨진 JSON', '{"equipment": ['],
  ['빈 본문', ''],
  ['equipment가 없는 본문', {}],
  ['배열이 아닌 equipment', { equipment: change }],
  ['시뮬레이터에 없는 부위', { equipment: [{ ...change, slotId: 'TITLE' }] }],
  ['모르는 부위', { equipment: [{ ...change, slotId: 'HAT' }] }],
  ['중복 부위', { equipment: [change, { ...change, reinforce: 11 }] }],
  ['음수 수치', { equipment: [{ ...change, reinforce: -1 }] }],
  ['소수 수치', { equipment: [{ ...change, reinforce: 10.5 }] }],
  ['문자열 수치', { equipment: [{ ...change, reinforce: '10' }] }],
  ['20을 넘는 수치', { equipment: [{ ...change, reinforce: 21 }] }],
  ['원본 수치를 넘는 수치', { equipment: [{ ...change, slotId: 'WEAPON', reinforce: 26 }] }],
  ['착용하지 않은 부위', { equipment: [{ ...change, slotId: 'SUPPORT' }] }],
  ['boolean이 아닌 증폭', { equipment: [{ ...change, amplified: 'true' }] }],
  ['빠진 칸', { equipment: [{ slotId: 'JACKET', reinforce: 10, amplified: false }] }],
  ['임의 마법부여 값', { equipment: [{ ...change, status: [{ name: '힘', value: 999 }] }] }],
  ['모르는 마법부여', { equipment: [{ ...change, enchantId: 'missing-enchant-grade' }] }],
  ['지운 등급표의 id', { equipment: [{ ...change, enchantId: 'JACKET:10361759:dealer' }] }],
  ['모르는 최상위 칸', { equipment: [], fame: 1 }]
]

for (const [name, body] of invalidBodies) {
  test(`요청 본문 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    // 원본 수치가 20보다 높은 무기와 착용하지 않은 보조장비를 만든다.
    const { details, path } = fixture('dealer-blade', (items) =>
      items
        .filter((item) => item.slotId !== 'SUPPORT')
        .map((item) => (item.slotId === 'WEAPON' ? { ...item, reinforce: 25 } : item))
    )
    const engine = scoring()
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, body)

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

// 실험실 항목과 카드 상세는 지어낸 값이고, 카드 값은 아이템 상세처럼 문자열이다.
function labRow(
  category: string,
  role: string,
  itemName: string,
  itemId: string | null,
  ownerStatus: { name: string; value: string }[] | null = null
): LabItemPriceRow {
  const detail =
    ownerStatus === null
      ? null
      : {
          description: null,
          itemRarity: null,
          iconUpdatedAt: null,
          itemTypeDetail: null,
          availableLevel: null,
          fame: null,
          card: { slots: [], enchants: [{ upgrade: 0, status: ownerStatus }] }
        }

  return {
    category,
    role,
    tier: '배럭',
    itemName,
    itemId,
    itemRarity: null,
    unitPrice: null,
    checkedAt: null,
    cost: null,
    detail,
    candidate: null
  }
}

const LAB_JACKET_CARD = {
  itemName: '합성 상의 카드',
  cardInfo: {
    slots: [{ slotName: '상의' }],
    enchant: [
      { upgrade: 0, status: [{ name: '힘', value: '10' }] },
      {
        upgrade: 1,
        status: [
          { name: '힘', value: '25' },
          { name: '최종 데미지 증가', value: '1%' },
          { name: '모험가 명성', value: '150' }
        ]
      }
    ]
  }
}

function labItemsOf(rows: readonly LabItemPriceRow[]) {
  return {
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => [...rows],
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  }
}

const FOUR_STATS = ['힘', '지능', '체력', '정신력']

function stats(names: readonly string[], value: string) {
  return names.map((name) => ({ name, value }))
}

// 엔진 입력을 확인하는 테스트가 고르는 실험실 마법부여다. 모두 소유자가 옵션을 넣은 합성 항목이라 카드 상세를 받지 않는다.
const DEFAULT_LAB_ROWS: readonly LabItemPriceRow[] = [
  labRow('WEAPON', 'dealer', '합성 무기 보주', null, [{ name: '모든 속성 강화', value: '15' }]),
  labRow('WEAPON', 'buffer', '합성 체력 보주', null, stats(['체력'], '100')),
  labRow('WEAPON', 'buffer', '합성 4스탯 보주', null, stats(FOUR_STATS, '100')),
  labRow('WEAPON', 'buffer', '합성 정신력 보주', null, stats(['정신력'], '100')),
  labRow('JACKET', 'dealer', '합성 상의 보주', null, [
    ...stats(['물리 공격력', '마법 공격력', '독립 공격력'], '110'),
    ...stats(['힘', '지능'], '90'),
    { name: '최종 데미지 증가', value: '2%' }
  ]),
  labRow('SHOULDER', 'buffer', '합성 어깨 보주', null, [
    { name: '버프 패시브 스킬', value: '3' },
    ...stats(FOUR_STATS, '100')
  ]),
  labRow('WAIST', 'buffer', '합성 벨트 보주', null, [
    { name: '버프 패시브 스킬', value: '3' },
    ...stats(FOUR_STATS, '120'),
    ...stats(['물리 크리티컬 히트', '마법 크리티컬 히트'], '7%')
  ])
]

async function labOptionIds(origin: string) {
  const response = await fetch(new URL('/lab/enchant-options', origin))
  const { slots } = (await response.json()) as {
    slots: { slotId: string; role: string; tiers: { options: { id: string }[] }[] }[]
  }

  return new Map(
    slots.map(({ slotId, role, tiers }) => [`${slotId}:${role}`, tiers[0]!.options[0]!.id])
  )
}

async function labEnchantId(origin: string, slotId: string, role: string): Promise<string> {
  const id = (await labOptionIds(origin)).get(`${slotId}:${role}`)
  assert.notEqual(id, undefined, `${slotId} ${role}`)

  return id!
}

// 착용 반지의 모든 속성 강화 26은 130, 156 카드가 같은 옵션이라, 11월 20일에 카드를 바르며 명성이 156 오른 이력으로 156 카드로
// 정한다. 검은 마물의 편린 카드의 모든 속성 강화 25는 130이다.
test('착용 카드를 마법부여만으로 정하지 못하면 캐릭터 이력으로 정해 바꾼 뒤 명성을 낸다', async (t) => {
  const { original, details, path } = fixture('dealer-blade')
  const engine = scoring()
  const rows = [
    labRow('RING', 'dealer', '검은 마물의 편린 카드', null, [
      { name: '모든 속성 강화', value: '25' }
    ])
  ]
  const labItems = {
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => rows,
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  }
  const wornEquipment = original.equipment
  const bareRing = (wornEquipment.equipment as Item[]).map((slot) => {
    if (slot.slotId !== 'RING') {
      return slot
    }

    const { enchant: _enchant, ...bare } = slot

    return bare
  })
  const history = [
    {
      section: 'equipment',
      observedAt: new Date('2026-11-10T00:00:00Z'),
      data: { ...wornEquipment, equipment: bareRing }
    },
    {
      section: 'status',
      observedAt: new Date('2026-11-10T00:00:00Z'),
      data: { status: [{ name: '모험가 명성', value: WORN_FAME - 156 }] }
    },
    { section: 'equipment', observedAt: new Date('2026-11-20T00:00:00Z'), data: wornEquipment },
    {
      section: 'status',
      observedAt: new Date('2026-11-20T00:00:00Z'),
      data: { status: [{ name: '모험가 명성', value: WORN_FAME }] }
    }
  ]
  const characterHistory = { ...emptyCharacterHistoryRepository, readSections: async () => history }
  const withHistory = await listen(t, { details, labItems, characterHistory, ...engine.options })
  const withoutHistory = await listen(t, { details, labItems, ...engine.options })
  const enchantId = (await labOptionIds(withHistory)).get('RING:dealer')
  const body = { equipment: [{ slotId: 'RING', reinforce: 0, amplified: false, enchantId }] }

  const resolved = await simulate(withHistory, path, body)
  const unresolved = await simulate(withoutHistory, path, body)

  assert.deepEqual(resolved.body.fame, { baseline: WORN_FAME, simulated: WORN_FAME + 130 - 156 })
  assert.deepEqual(unresolved.body.fame, { baseline: WORN_FAME, simulated: null })
})

test('캐릭터 이력을 읽지 못하면 바꾼 뒤 명성만 비우고 점수는 낸다', async (t) => {
  const { details, path } = fixture('dealer-blade')
  const engine = scoring()
  const rows = [
    labRow('RING', 'dealer', '검은 마물의 편린 카드', null, [
      { name: '모든 속성 강화', value: '25' }
    ])
  ]
  const labItems = {
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => rows,
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  }
  const characterHistory = {
    ...emptyCharacterHistoryRepository,
    readSections: async () => {
      throw new Error('history unavailable')
    }
  }
  const origin = await listen(t, { details, labItems, characterHistory, ...engine.options })
  const enchantId = (await labOptionIds(origin)).get('RING:dealer')

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'RING', reinforce: 0, amplified: false, enchantId }]
  })

  assert.equal(response.status, 200)
  assert.notEqual(response.body.simulated, null)
  assert.deepEqual(response.body.fame, { baseline: WORN_FAME, simulated: null })
})

// 착용 상의 카드는 130 카드 하나이고, 정직한 픽툼 카드의 이 옵션은 240이다.
test('실험실 카드로 바꾸면 착용 카드와의 명성 차이를 더한다', async (t) => {
  const { details, path } = fixture('dealer-blade')
  const engine = scoring()
  const status = [
    { name: '물리 공격력', value: '110' },
    { name: '마법 공격력', value: '110' },
    { name: '독립 공격력', value: '110' },
    { name: '힘', value: '90' },
    { name: '지능', value: '90' },
    { name: '최종 데미지 증가', value: '2%' }
  ]
  const rows = [labRow('JACKET', 'dealer', '정직한 픽툼 카드', null, status)]
  const labItems = {
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => rows,
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  }
  const origin = await listen(t, { details, labItems, ...engine.options })
  const enchantId = (await labOptionIds(origin)).get('JACKET:dealer')

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'JACKET', reinforce: 0, amplified: false, enchantId }]
  })

  assert.deepEqual(response.body.fame, { baseline: WORN_FAME, simulated: WORN_FAME + 240 - 130 })
})

test('실험실 선택지 id로 계산하면 그 부위 enchant에 카드의 가장 높은 단계 옵션을 명성 줄 없이 정수는 숫자로 넣는다', async (t) => {
  const { original, details, path } = fixture('dealer-blade', undefined, {
    'lab-jacket-card': LAB_JACKET_CARD
  })
  const engine = scoring()
  const rows = [labRow('JACKET', 'dealer', '합성 상의 카드', 'lab-jacket-card')]
  const labItems = {
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => rows,
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  }
  const origin = await listen(t, { details, labItems, ...engine.options })
  const enchantId = (await labOptionIds(origin)).get('JACKET:dealer')

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'JACKET', reinforce: 12, amplified: false, enchantId }]
  })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [
      {
        ...itemOf(original.equipment.equipment as unknown[], 'JACKET'),
        reinforce: 12,
        amplificationName: null,
        enchant: {
          status: [
            { name: '힘', value: 25 },
            { name: '최종 데미지 증가', value: '1%' }
          ]
        }
      }
    ]
  })
})

test('소유자가 넣은 버프 패시브 스킬 항목으로 계산하면 직업별 스킬 강화 다섯 개를 그 값으로 넣는다', async (t) => {
  const { original, details, path } = fixture('buffer-muse')
  const engine = scoring()
  const rows = [
    labRow('WAIST', 'buffer', '합성 선택 상자', null, [
      { name: '버프 패시브 스킬', value: '3' },
      { name: '힘', value: '30' },
      { name: '지능', value: '30' },
      { name: '체력', value: '30' },
      { name: '정신력', value: '30' }
    ])
  ]
  const labItems = {
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => rows,
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  }
  const origin = await listen(t, { details, labItems, ...engine.options })
  const enchantId = (await labOptionIds(origin)).get('WAIST:buffer')

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'WAIST', reinforce: 11, amplified: false, enchantId }]
  })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [
      {
        ...itemOf(original.equipment.equipment as unknown[], 'WAIST'),
        reinforce: 11,
        amplificationName: null,
        enchant: {
          reinforceSkill: [
            { jobName: '프리스트(남)', skills: [{ name: '수호의 은총', value: '3' }] },
            { jobName: '프리스트(여)', skills: [{ name: '계시 : 아리아', value: '3' }] },
            { jobName: '마법사(여)', skills: [{ name: '퍼페티어', value: '3' }] },
            { jobName: '아처', skills: [{ name: '센세이션', value: '3' }] },
            { jobName: '거너(여)', skills: [{ name: 'apius::전장정보();', value: '3' }] }
          ],
          status: [
            { name: '힘', value: 30 },
            { name: '지능', value: 30 },
            { name: '체력', value: 30 },
            { name: '정신력', value: 30 }
          ]
        }
      }
    ]
  })
})

test('다른 부위, 다른 역할의 실험실 선택지 id와 지운 뒤의 카드 id는 400으로 거절하고, 지우기 전의 같은 id는 계산한다', async (t) => {
  const { details, path } = fixture('dealer-blade', undefined, {
    'lab-jacket-card': LAB_JACKET_CARD
  })
  const engine = scoring()
  let rows = [
    labRow('JACKET', 'dealer', '합성 상의 카드', 'lab-jacket-card'),
    labRow('JACKET', 'buffer', '합성 버퍼 상의 카드', 'lab-jacket-card'),
    labRow('PANTS', 'dealer', '합성 하의 카드', 'lab-jacket-card')
  ]
  const labItems = {
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => rows,
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  }
  const origin = await listen(t, { details, labItems, ...engine.options })
  const ids = await labOptionIds(origin)
  const jacket = (enchantId: string | undefined) => ({
    equipment: [{ slotId: 'JACKET', reinforce: 12, amplified: false, enchantId }]
  })
  const rejected = { status: 400, body: { error: { code: INVALID_REQUEST } } }

  assert.deepEqual(await simulate(origin, path, jacket(ids.get('PANTS:dealer'))), rejected)
  assert.deepEqual(await simulate(origin, path, jacket(ids.get('JACKET:buffer'))), rejected)
  assert.equal((await simulate(origin, path, jacket(ids.get('JACKET:dealer')))).status, 200)
  rows = rows.filter(({ category, role }) => category !== 'JACKET' || role !== 'dealer')
  assert.deepEqual(await simulate(origin, path, jacket(ids.get('JACKET:dealer'))), rejected)
  assert.equal(engine.requests.length, 1)
})

test('원본 수치가 20보다 높은 부위는 원본 수치까지 받는다', async (t) => {
  const { details, path } = fixture('dealer-blade', (items) =>
    items.map((item) => (item.slotId === 'WEAPON' ? { ...item, reinforce: 25 } : item))
  )
  const engine = scoring()
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'WEAPON', reinforce: 25, amplified: false, enchantId: null }]
  })

  assert.equal(response.status, 200)
})

for (const [name, init] of [
  ['Content-Length가 있는', {}],
  ['chunked로 보낸', { chunked: true }]
] as const) {
  test(`${name} 16KB를 넘는 본문은 읽지 않고 거절한다`, async (t) => {
    const { details, path } = fixture('dealer-blade')
    const engine = scoring()
    const origin = await listen(t, { details, ...engine.options })
    const text = `${JSON.stringify({ equipment: [] })}${' '.repeat(16 * 1024)}`
    const body =
      'chunked' in init
        ? { body: new Blob([text]).stream(), duplex: 'half' as const }
        : { body: text }

    const response = await simulate(origin, path, text, body)

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

test('캐릭터를 찾지 못하면 상세 조회와 같은 실패 응답이다', async (t) => {
  const origin = await listen(t, {
    details: {
      fetchDetails: async () => {
        throw new CharacterDetailFailure('notFound')
      },
      catalog: new CatalogService(async () => new Map())
    }
  })

  const response = await simulate(origin, '/characters/siroco/missing', { equipment: [] })

  assert.equal(response.status, 404)
  assert.equal(response.body.error.code, 'CHARACTER_NOT_FOUND')
})

// 닫기가 진행 중인 계산을 기다리지 못하고 멈추면 실패하도록 timeout을 둔다.
test('점수 계산을 기다리는 시뮬레이션이 있을 때 app을 닫으면 계산을 끊지 않고 끝난 뒤 닫힌다', {
  timeout: 10_000
}, async () => {
  const { details, path } = fixture('dealer-blade')
  const events = new EventEmitter()
  let pending: ScoreWorkerRequest | undefined
  let markCalculating!: () => void
  const calculating = new Promise<void>((resolve) => {
    markCalculating = resolve
  })
  const { app } = await createApiHttpApp({
    search: { searchCharacters: async () => assert.fail('검색을 부르면 안 된다') },
    details,
    todayGrade: { fetchShopGrade: async () => assert.fail('오늘의 등급을 부르면 안 된다') },
    writeAccessLog: () => undefined,
    scoreLibraryPath: SYNTHETIC_LIBRARY_PATH,
    spawnScoreWorker: () => ({
      postMessage: (request) => {
        assert.ok(request.calculator !== 'main_stat')
        pending = request
        markCalculating()
      },
      on: events.on.bind(events),
      terminate: async () => undefined
    })
  })
  await app.listen(0, '127.0.0.1')
  const response = simulate(await app.getUrl(), path, { equipment: [] })
  await calculating

  const closing = app.close()
  const { id, input, calculator } = pending!
  events.emit('message', {
    kind: 'result',
    id,
    text: JSON.stringify(engineResult(calculator, input))
  } satisfies ScoreWorkerMessage)
  await closing

  assert.deepEqual(await response, {
    status: 200,
    body: {
      baseline: cardScore('equipment', 1741),
      simulated: cardScore('equipment', 1741),
      fame: UNCHANGED_FAME
    }
  })
})

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 시뮬레이션 입력을 받아 원본 점수와 바꾼 점수를 낸다', {
  skip: REAL_SCORE_LIBRARY_PATH === null && '점수 엔진 라이브러리가 없음',
  timeout: 60_000
}, async (t) => {
  const dealer = fixture('dealer-blade')
  const buffer = fixture('buffer-muse')
  const realOrigin = (details: ApiHttpAppOptions['details']) =>
    listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })

  const dealerOrigin = await realOrigin(dealer.details)
  const bufferOrigin = await realOrigin(buffer.details)
  const scoresOf = async (origin: string, path: string, equipment: unknown[]) => {
    const response = await simulate(origin, path, { equipment })

    assert.equal(response.status, 200)
    assert.equal(response.body.baseline.skipped, null)
    assert.equal(response.body.simulated.skipped, null)

    return response.body as {
      baseline: { calculator: string; value: number }
      simulated: { calculator: string; value: number }
    }
  }

  const allDealerSlots = (reinforce: number) =>
    (dealer.payloads.equipment.equipment as Item[])
      .filter(({ slotId }) => slotId !== 'TITLE')
      .map(({ slotId }) => ({ slotId, reinforce, amplified: false, enchantId: null }))

  const unchanged = await scoresOf(dealerOrigin, dealer.path, [])
  assert.equal(unchanged.simulated.value, unchanged.baseline.value)

  const raised = await scoresOf(dealerOrigin, dealer.path, allDealerSlots(12))
  assert.ok(raised.simulated.value > raised.baseline.value)

  const jacketEnchant = await labEnchantId(dealerOrigin, 'JACKET', 'dealer')
  const enchanted = await scoresOf(dealerOrigin, dealer.path, [
    { slotId: 'JACKET', reinforce: 0, amplified: false, enchantId: jacketEnchant }
  ])
  // 원본 상의 마법부여(공격력 50, 힘과 지능 20)보다 공격력 110, 힘과 지능 90, 최종 데미지 2% 항목이 높다.
  assert.ok(enchanted.simulated.value > enchanted.baseline.value)

  const amplified = await scoresOf(dealerOrigin, dealer.path, [
    { slotId: 'JACKET', reinforce: 12, amplified: true, enchantId: null }
  ])
  assert.ok(amplified.simulated.value > amplified.baseline.value)

  const buffRaised = await scoresOf(bufferOrigin, buffer.path, [
    { slotId: 'WEAPON', reinforce: 13, amplified: true, enchantId: null }
  ])
  assert.equal(buffRaised.baseline.calculator, 'buff')
  assert.ok(buffRaised.simulated.value > buffRaised.baseline.value)

  // 스킬 레벨 3은 원본 어깨와 같고 4스탯이 원본 120보다 낮은 100이라 점수가 내려간다.
  const shoulderEnchant = await labEnchantId(bufferOrigin, 'SHOULDER', 'buffer')
  const skillEnchanted = await scoresOf(bufferOrigin, buffer.path, [
    { slotId: 'SHOULDER', reinforce: 11, amplified: true, enchantId: shoulderEnchant }
  ])
  assert.ok(skillEnchanted.simulated.value < skillEnchanted.baseline.value)
})

// 칭호, 크리쳐, 오라 교체 아이템의 Neople 상세 가운데 엔진이 읽는 명성, 스탯, 버프 칸만 옮긴 값이다.
const slotItemDetails = JSON.parse(
  readFileSync(new URL('../../test/fixtures/slot-item-details.json', import.meta.url), 'utf8')
) as Record<string, Item>

const TITLE_ITEM = {
  itemId: '42fd3d4144f788b37ed19c70281dcda6',
  itemName: '프로스트의 전설',
  itemRarity: '레어'
}
const CREATURE_ITEM = {
  itemId: 'd1a086d0205f4928ec5f04b53b308521',
  itemName: '톱니꼬마 던니니',
  itemRarity: '레어'
}
const AURA_ITEM = {
  itemId: '6997321d175648e99eb75adf5c8e2625',
  itemName: '초월한 폭풍의 기세',
  itemRarity: '레어'
}
// 실험실 항목 이름이고, simulateSlotItems가 실험실 선택지 id로 바꿔 보낸다.
const TITLE_ID = TITLE_ITEM.itemName
const CREATURE_ID = CREATURE_ITEM.itemName
const TOP_CREATURE_ID = '운명을 담는 재단사'
const AURA_ID = AURA_ITEM.itemName
const TOP_AURA_ID = '열대야의 추억'
const SLOT_LAB_ROWS: readonly LabItemPriceRow[] = [
  labRow('TITLE', 'all', TITLE_ID, null),
  labRow('CREATURE', 'all', CREATURE_ID, null),
  labRow('CREATURE', 'all', TOP_CREATURE_ID, null),
  labRow('AURA', 'all', AURA_ID, null),
  labRow('AURA', 'all', TOP_AURA_ID, null)
]

// 교체 아이템 상세가 있는 이름만 Neople 검색에 잡힌 것으로 본다.
const findSlotGameItem: FindGameItem = async (itemName) => {
  const found = Object.entries(slotItemDetails).find(([, detail]) => detail.itemName === itemName)

  if (found === undefined) {
    return null
  }

  return { itemId: found[0], itemRarity: '레어' }
}

type SlotItemBody = Readonly<Record<string, unknown>>

/** title, creature, aura에 넣은 실험실 항목 이름을 어느 종류든 그 이름의 카드가 든 선택지 id로 바꾼다. 목록에 없는 값은 그대로 둔다. */
async function withSlotItemIds(origin: string, body: SlotItemBody): Promise<SlotItemBody> {
  const response = await fetch(new URL('/lab/enchant-options', origin))
  const { slotItems } = (await response.json()) as {
    slotItems: { tiers: { options: { id: string; cards: { itemName: string }[] }[] }[] }[]
  }
  const options = slotItems.flatMap(({ tiers }) => tiers.flatMap(({ options }) => options))
  const idOf = (value: unknown) =>
    options.find(({ cards }) => cards.some(({ itemName }) => itemName === value))?.id ?? value
  const ids = Object.fromEntries(
    (['title', 'creature', 'aura'] as const)
      .filter((category) => category in body)
      .map((category) => [category, idOf(body[category])])
  )

  return { ...body, ...ids }
}

async function simulateSlotItems(origin: string, path: string, body: SlotItemBody) {
  return await simulate(origin, path, await withSlotItemIds(origin, body))
}

/** 그 버전 엔진이 낸 결과처럼 버전만 바꾼다. */
function versionedEngine(package_ = 'dnfscore-native 0.6.0'): Reply {
  return ({ calculator, input }) => {
    const result = engineResult(calculator, input)

    return { ...result, versions: { ...result.versions, package: package_ } }
  }
}

test('칭호, 크리쳐, 오라를 바꾸면 원본 항목의 아이템 칸만 바꿔 넣고 새 아이템 상세를 items에 더한다', async (t) => {
  const { original, payloads, details, path } = fixture('buffer-muse', undefined, slotItemDetails)
  const before = structuredClone(payloads)
  const engine = scoring(versionedEngine())
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulateSlotItems(origin, path, {
    equipment: [],
    title: TITLE_ID,
    creature: CREATURE_ID,
    aura: AURA_ID
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.baseline.value, 1741)
  assert.equal(response.body.simulated.value, 1802)
  assert.equal(engine.requests.length, 1)
  const { input } = engine.requests[0]!
  const avatar = original.avatar.avatar as unknown[]
  assert.deepEqual(input.simulation, {
    equipment: [
      {
        ...itemOf(original.equipment.equipment as unknown[], 'TITLE'),
        ...TITLE_ITEM,
        itemAvailableLevel: 1,
        enchant: {
          status: [
            { name: '모든 속성 강화', value: 4 },
            { name: '힘', value: 25 },
            { name: '지능', value: 25 },
            { name: '체력', value: 25 },
            { name: '정신력', value: 25 }
          ]
        }
      }
    ],
    creature: { ...(original.creature.creature as Item), ...CREATURE_ITEM },
    avatar: [
      {
        ...itemOf(avatar, 'AURORA'),
        ...AURA_ITEM,
        clone: { itemId: null, itemName: null },
        emblems: itemOf(avatar, 'AURORA').emblems
      }
    ]
  })
  for (const { itemId } of [TITLE_ITEM, CREATURE_ITEM, AURA_ITEM]) {
    assert.deepEqual(input.items[itemId], slotItemDetails[itemId], itemId)
  }
  const wornAuraId = itemOf(avatar, 'AURORA').itemId as string
  assert.deepEqual(input.items[wornAuraId], original.items[wornAuraId])
  assert.deepEqual(
    (input.simulation!.creature as Item).artifact,
    (original.creature.creature as Item).artifact
  )
  assert.deepEqual(payloads, before)
})

test('칭호 교체는 12부위 변경과 함께 보낼 수 있고 칭호는 장비 목록 뒤에 들어간다', async (t) => {
  const { original, details, path } = fixture('dealer-blade', undefined, slotItemDetails)
  const engine = scoring(versionedEngine())
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulateSlotItems(origin, path, {
    equipment: [{ slotId: 'WEAPON', reinforce: 12, amplified: false, enchantId: null }],
    title: TITLE_ID,
    creature: null
  })

  assert.equal(response.status, 200)
  const items = original.equipment.equipment as unknown[]
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [
      { ...itemOf(items, 'WEAPON'), reinforce: 12, amplificationName: null },
      { ...itemOf(items, 'TITLE'), ...TITLE_ITEM, itemAvailableLevel: 1 }
    ]
  })
})

test('새 아이템 상세를 받지 못하면 엔진을 부르지 않고 두 점수 모두 null이다', async (t) => {
  const { details, path } = fixture('buffer-muse')
  const engine = scoring(versionedEngine())
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulateSlotItems(origin, path, { equipment: [], creature: CREATURE_ID })

  assert.deepEqual(response, {
    status: 200,
    body: { baseline: null, simulated: null, fame: NO_FAME }
  })
  assert.equal(engine.requests.length, 0)
})

for (const [name, package_, body, expected] of [
  [
    '0.6.0 전 엔진에 칭호 교체를 보내면 두 점수 모두 null이다',
    'dnfscore-native 0.5.1',
    { equipment: [], title: TITLE_ID },
    { baseline: null, simulated: null }
  ],
  [
    '0.6.0 전 엔진도 12부위만 바꾼 요청은 점수를 낸다',
    'dnfscore-native 0.5.1',
    { equipment: [{ slotId: 'WEAPON', reinforce: 12, amplified: false, enchantId: null }] },
    { baseline: 1741, simulated: 1802 }
  ],
  [
    '0.10.0 엔진은 0.6.0 이후로 본다',
    'dnfscore-native 0.10.0',
    { equipment: [], title: TITLE_ID },
    { baseline: 1741, simulated: 1802 }
  ]
] as const) {
  test(`엔진 버전: ${name}`, async (t) => {
    const { details, path } = fixture('dealer-blade', undefined, slotItemDetails)
    const engine = scoring(versionedEngine(package_))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulateSlotItems(origin, path, body)

    assert.equal(response.status, 200)
    assert.deepEqual(
      {
        baseline: response.body.baseline?.value ?? null,
        simulated: response.body.simulated?.value ?? null
      },
      expected
    )
  })
}

for (const [name, body, edit] of [
  [
    '모르는 칭호 id',
    { equipment: [], title: 'lab:title:missing' },
    (payloads: CharacterPayloads) => payloads
  ],
  [
    '오라 목록의 id를 칭호로 보냄',
    { equipment: [], title: TOP_AURA_ID },
    (payloads: CharacterPayloads) => payloads
  ],
  [
    '문자열이 아닌 크리쳐 id',
    { equipment: [], creature: 1261 },
    (payloads: CharacterPayloads) => payloads
  ]
] as const) {
  test(`요청 본문 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture('dealer-blade', undefined, slotItemDetails)
    edit(payloads)
    const engine = scoring(versionedEngine())
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulateSlotItems(origin, path, body)

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

const ADDED_SLOT_ENGINE = 'dnfscore-native 0.16.0'

test('칭호, 크리쳐, 오라가 비어 있으면 고른 아이템을 아이템 칸만으로 더한다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, slotItemDetails)
  payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).filter(
    ({ slotId }) => slotId !== 'TITLE'
  )
  payloads.creature.creature = null
  payloads.avatar.avatar = (payloads.avatar.avatar as Item[]).filter(
    ({ slotId }) => slotId !== 'AURORA'
  )
  const engine = scoring(versionedEngine(ADDED_SLOT_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulateSlotItems(origin, path, {
    equipment: [],
    title: TITLE_ID,
    creature: CREATURE_ID,
    aura: AURA_ID
  })

  assert.equal(response.status, 200)
  const { simulation } = engine.requests[0]!.input
  assert.deepEqual(bySlot(simulation!.equipment).TITLE, { slotId: 'TITLE', ...TITLE_ITEM })
  assert.deepEqual(simulation!.creature, CREATURE_ITEM)
  assert.deepEqual(simulation!.avatar, [
    { slotId: 'AURORA', ...AURA_ITEM, clone: { itemId: null, itemName: null } }
  ])
})

test('0.16.0 전 엔진에 비어 있는 칭호를 더한 요청을 보내면 두 점수 모두 null이다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, slotItemDetails)
  payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).filter(
    ({ slotId }) => slotId !== 'TITLE'
  )
  const engine = scoring(versionedEngine('dnfscore-native 0.15.0'))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulateSlotItems(origin, path, { equipment: [], title: TITLE_ID })

  assert.deepEqual(scoresOf(response), { status: 200, body: { baseline: null, simulated: null } })
})

function realEnginePackage(): string | null {
  if (REAL_SCORE_LIBRARY_PATH === null) {
    return null
  }

  const score = openNativeScore({ path: REAL_SCORE_LIBRARY_PATH })
  const text = score?.(readEngineInput('dealer-blade'), 'equipment') ?? null

  if (text === null) {
    return null
  }

  return (JSON.parse(text) as ScoreEngineResult).versions.package
}

const REAL_ENGINE_PACKAGE = realEnginePackage()

const NO_SIMULATION_FEATURES: SimulationFeatures = {
  slotItems: false,
  equipmentItems: false,
  oathTunes: false,
  equipmentSet: false,
  weaponTune: false,
  weaponItem: false,
  weaponType: false,
  addedSlots: false,
  addedOath: false,
  oathItems: false,
  oathUpgrade: false,
  buffLevel: false,
  switchingEquipment: false,
  avatar: false,
  oathWithoutSetInfo: false
}

function realEngineSupports(features: Partial<SimulationFeatures>): boolean {
  if (REAL_ENGINE_PACKAGE === null) {
    return false
  }

  return supportsSimulation(REAL_ENGINE_PACKAGE, { ...NO_SIMULATION_FEATURES, ...features })
}

const REAL_SLOT_ITEM_ENGINE = realEngineSupports({ slotItems: true })

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 딜러의 칭호, 크리쳐, 오라를 더 높은 명성 묶음으로 바꾸면 점수를 올린다', {
  skip: !REAL_SLOT_ITEM_ENGINE && '칭호, 크리쳐, 오라 교체를 반영하는 0.6.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  // 원본은 칭호 숙명을 지닌 자[루크](명성 601), 크리쳐 에지(731), 오라 풍요의 파도(325)다.
  const { details, path } = fixture('dealer-blade', undefined, slotItemDetails)
  const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })

  for (const body of [
    { equipment: [], title: TITLE_ID },
    { equipment: [], creature: TOP_CREATURE_ID },
    { equipment: [], aura: TOP_AURA_ID }
  ]) {
    const response = await simulateSlotItems(origin, path, body)

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated.skipped, null, JSON.stringify(body))
    assert.ok(response.body.simulated.value > response.body.baseline.value, JSON.stringify(body))
  }
})

// 교체 아이템의 Neople 상세 가운데 엔진과 API가 읽는 칸만 운영 공개 API 응답에서 옮긴 값이다.
// 공개 API에 없는 종류 id는 부위마다 같은 Neople 값을 착용 장비 응답에서, 세트 칸은 선택 목록의 세트에서 채웠다.
const equipmentItemDetails = JSON.parse(
  readFileSync(new URL('../../test/fixtures/equipment-item-details.json', import.meta.url), 'utf8')
) as Record<string, Item>

const ITEM_ENGINE = 'dnfscore-native 0.7.0'
const OATH_ENGINE = 'dnfscore-native 0.8.0'
const PURIFICATION_SET = {
  setItemId: '11f7d203a05ea6f13300c0facb39f11e',
  setItemName: '칠흑의 정화 세트'
}
const GOLDEN_SET = {
  setItemId: '7f788a703a87d783079b41d0fe6448c9',
  setItemName: '영원히 이어지는 황금향 세트'
}
const NO_SET = { setItemId: null, setItemName: null }
const PURIFICATION_EPIC_JACKET = 'd51d0071c181d4fe99b04e19f2fd6a82'
const PURIFICATION_EPIC_RING = '854d52a64fe061dc2586a10bf274676b'
const SHADOW_EPIC_JACKET = '712eef49bfaeef17d21b4d984b6c28b0'
const EXALTED_RING = 'aa5273499f19ddba846919dbb6857d82'
const GOLDEN_EPIC_SUPPORT = '5c6d51da9fb172943219d333a06c9868'
const GOLDEN_EPIC_JACKET = 'a1b024bc3c80c0028e8408a5e008f915'
const PURIFICATION_CONSECRATED = {
  JACKET: 'fc6be2db9857338ad5a17a0d202bd34f',
  SHOULDER: '1411123f8393e57af10a7aeef33c483c',
  PANTS: '71085a9389839043a87b6ef6c29e8875',
  SHOES: 'f9ec0ece26ea9cda37e1d16618d240d5',
  WAIST: 'd687b2d94eefb217a39d09784670509d'
}

/** 바꾸지 않는 강화, 증폭, 마법부여는 원본 그대로 보내고 새 칸만 더한다. */
function itemChange(items: readonly unknown[], slotId: string, fields: Item): Item {
  const worn = itemOf(items, slotId)

  return {
    slotId,
    reinforce: worn.reinforce,
    amplified: worn.amplificationName !== null,
    enchantId: null,
    ...fields
  }
}

function detailFields(itemId: string): Item {
  const detail = equipmentItemDetails[itemId]!
  const { itemName, itemRarity, itemTypeId, itemType, itemTypeDetailId, itemTypeDetail } = detail
  const { setItemId, setItemName } = detail

  return {
    itemId,
    itemName,
    itemRarity,
    itemTypeId,
    itemType,
    itemTypeDetailId,
    itemTypeDetail,
    setItemId,
    setItemName
  }
}

function withoutKeys(item: Item, keys: readonly string[]): Item {
  return Object.fromEntries(Object.entries(item).filter(([key]) => !keys.includes(key)))
}

function bySlot(entries: readonly unknown[]): Record<string, Item> {
  return Object.fromEntries((entries as Item[]).map((entry) => [entry.slotId as string, entry]))
}

test('새 칸을 null로 보내고 서약을 빈 배열로 보낸 요청은 새 칸이 없는 요청과 같은 엔진 입력을 만든다', async (t) => {
  const { details, path } = fixture('dealer-blade')
  const engine = scoring()
  const origin = await listen(t, { details, ...engine.options })
  const enchantId = await labEnchantId(origin, 'JACKET', 'dealer')
  const change = { slotId: 'JACKET', reinforce: 12, amplified: false, enchantId }

  const plain = await simulate(origin, path, { equipment: [change] })
  const nulls = await simulate(origin, path, {
    equipment: [{ ...change, variantId: null, tune: null, potency: null }],
    oath: []
  })

  assert.deepEqual(nulls, plain)
  assert.equal(plain.body.simulated.value, 1802)
  assert.deepEqual(engine.requests[1]!.input, engine.requests[0]!.input)
})

test('스킬 레벨 변경을 함께 보낸 요청은 그 값이 스킬 퍼쿨에서 거절될 값이어도 키가 없는 요청과 같은 응답과 엔진 입력을 만든다', async (t) => {
  const { details, path } = fixture('dealer-blade')
  const engine = scoring()
  const origin = await listen(t, { details, ...engine.options })
  const enchantId = await labEnchantId(origin, 'JACKET', 'dealer')
  const change = { slotId: 'JACKET', reinforce: 12, amplified: false, enchantId }

  const plain = await simulate(origin, path, { equipment: [change] })
  const leveled = await simulate(origin, path, {
    equipment: [change],
    skillLevels: [{ skillId: 'f1fdc6c2482ecc510a2a9f04201ba125', level: 60 }]
  })
  const invalid = await simulate(origin, path, {
    equipment: [change],
    skillLevels: [{ skillId: 'f1fdc6c2482ecc510a2a9f04201ba125', level: -1 }]
  })

  assert.deepEqual(leveled, plain)
  assert.deepEqual(invalid, plain)
  assert.equal(plain.body.simulated.value, 1802)
  assert.deepEqual(engine.requests[1]!.input, engine.requests[0]!.input)
  assert.deepEqual(engine.requests[2]!.input, engine.requests[0]!.input)
})

test('딜러 상의를 같은 세트의 에픽으로 바꾸면 아이템 칸을 새 상세로 바꾸고 강화, 증폭, 품질과 조율 단계는 유지한다', async (t) => {
  const { original, payloads, details, path } = fixture(
    'dealer-blade',
    undefined,
    equipmentItemDetails
  )
  const before = structuredClone(payloads)
  const engine = scoring(versionedEngine(ITEM_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'JACKET', { variantId: PURIFICATION_EPIC_JACKET })]
  })

  assert.equal(response.status, 200)
  assert.deepEqual(scoresOf(response).body, {
    baseline: {
      ...cardScore('equipment', 1741),
      versions: { ...cardVersions, package: ITEM_ENGINE }
    },
    simulated: {
      ...cardScore('equipment', 1802),
      versions: { ...cardVersions, package: ITEM_ENGINE }
    }
  })
  assert.equal(engine.requests.length, 1)
  const { input } = engine.requests[0]!
  // 원본 상의는 레전더리 조율 2단계(185)이고 에픽 2단계는 235다.
  assert.deepEqual(input.simulation, {
    equipment: [
      {
        ...itemOf(items, 'JACKET'),
        ...detailFields(PURIFICATION_EPIC_JACKET),
        ...PURIFICATION_SET,
        itemName: '칠흑의 정화 상의',
        itemRarity: '에픽',
        itemGradeName: '상급',
        reinforce: 0,
        amplificationName: null,
        tune: [{ level: 2, setPoint: 235 }]
      }
    ]
  })
  assert.deepEqual(input.items, {
    ...original.items,
    [PURIFICATION_EPIC_JACKET]: equipmentItemDetails[PURIFICATION_EPIC_JACKET]
  })
  assert.deepEqual(payloads, before)
})

test('선택 목록에 없는 세트의 장비를 낀 부위는 목록에 있는 세트 가운데 포인트가 가장 큰 주 세트의 선택지로 바꾼다', async (t) => {
  const unlistedSet = {
    setItemId: 'ffffffffffffffffffffffffffffffff',
    setItemName: '목록에 없는 세트'
  }
  const { payloads, details, path } = fixture(
    'dealer-blade',
    (entries) =>
      entries.map((entry) => (entry.slotId === 'JACKET' ? { ...entry, ...unlistedSet } : entry)),
    equipmentItemDetails
  )
  // 포인트가 더 큰 세트가 목록에 없으면 주 세트 후보에서 빠진다.
  const setItemInfo = payloads.equipment.setItemInfo as Item[]
  payloads.equipment.setItemInfo = [
    { ...unlistedSet, active: { setPoint: { current: 2620 } } },
    ...setItemInfo
  ]
  const engine = scoring(versionedEngine(ITEM_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'JACKET', { variantId: PURIFICATION_EPIC_JACKET })]
  })

  assert.equal(response.status, 200)
  const { input } = engine.requests[0]!
  assert.deepEqual(input.simulation, {
    equipment: [
      {
        ...itemOf(items, 'JACKET'),
        ...detailFields(PURIFICATION_EPIC_JACKET),
        ...PURIFICATION_SET,
        itemName: '칠흑의 정화 상의',
        reinforce: 0,
        amplificationName: null,
        tune: [{ level: 2, setPoint: 235 }]
      }
    ]
  })
  assert.deepEqual(
    input.items[PURIFICATION_EPIC_JACKET],
    equipmentItemDetails[PURIFICATION_EPIC_JACKET]
  )
})

test('세트 밖 유일 장비를 낀 부위는 주 세트의 선택지로 바꾸고, 5축성이면 공용 이름 아이템으로 넣으며 유일 장비 칸을 지운다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse', undefined, equipmentItemDetails)
  const engine = scoring(versionedEngine(ITEM_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]
  const consecratedSupport = 'd8d7fc1c77c8b955e0f137ec1e1c52c2'

  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'SUPPORT', { variantId: GOLDEN_EPIC_SUPPORT })]
  })

  assert.equal(response.status, 200)
  const { input } = engine.requests[0]!
  assert.deepEqual(input.simulation, {
    equipment: [
      {
        ...withoutKeys(itemOf(items, 'SUPPORT'), ['exaltedInfo', 'potency']),
        ...detailFields(consecratedSupport),
        ...GOLDEN_SET,
        itemName: '초연한 청렴의 보조장비',
        reinforce: 11,
        amplificationName: '차원의 정신력',
        tune: [{ level: 0, setPoint: 215 }]
      }
    ]
  })
  assert.deepEqual(input.items[consecratedSupport], equipmentItemDetails[consecratedSupport])
})

for (const [name, potency, expected] of [
  ['정밀도를 보내지 않으면 100으로 넣는다', null, 100],
  ['보낸 정밀도를 넣는다', 37, 37]
] as const) {
  test(`반지를 유일 장비로 바꾸면 세트 칸을 비우고 조율을 유일 장비의 0단계로 자르며 ${name}`, async (t) => {
    const { payloads, details, path } = fixture(
      'dealer-blade',
      (entries) =>
        entries.map((entry) =>
          entry.slotId === 'RING' ? { ...entry, tune: [{ level: 2, setPoint: 235 }] } : entry
        ),
      equipmentItemDetails
    )
    const engine = scoring(versionedEngine(ITEM_ENGINE))
    const origin = await listen(t, { details, ...engine.options })
    const items = payloads.equipment.equipment as unknown[]

    const response = await simulate(origin, path, {
      equipment: [itemChange(items, 'RING', { variantId: EXALTED_RING, potency })]
    })

    assert.equal(response.status, 200)
    assert.deepEqual(engine.requests[0]!.input.simulation, {
      equipment: [
        {
          ...itemOf(items, 'RING'),
          ...detailFields(EXALTED_RING),
          ...NO_SET,
          itemName: '광휘를 머금은 눈동자',
          itemRarity: '태초',
          reinforce: 0,
          amplificationName: null,
          tune: [{ level: 0, setPoint: 265 }],
          potency: { value: expected }
        }
      ]
    })
  })
}

test('조율만 바꾸면 아이템과 items는 그대로 두고 그 단계의 세트 포인트를 넣는다', async (t) => {
  const { original, payloads, details, path } = fixture('dealer-blade')
  const engine = scoring(versionedEngine(ITEM_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'SHOES', { tune: 3 })]
  })

  assert.equal(response.status, 200)
  const { input } = engine.requests[0]!
  assert.deepEqual(input.simulation, {
    equipment: [
      {
        ...itemOf(items, 'SHOES'),
        amplificationName: null,
        tune: [{ level: 3, setPoint: 145 }]
      }
    ]
  })
  assert.deepEqual(input.items, original.items)
})

test('유일 장비를 유지하며 정밀도만 바꾸면 정밀도 수치만 넣고 유일 장비 칸은 그대로 둔다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse')
  const engine = scoring(versionedEngine(ITEM_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'SUPPORT', { potency: 50 })]
  })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [{ ...itemOf(items, 'SUPPORT'), potency: { value: 50 } }]
  })
})

test('방어구 5부위를 모두 축성으로 바꾸면 방어구와 건드리지 않은 태초 목걸이, 에픽 마법석을 공용 이름 아이템으로 바꾼다', async (t) => {
  const { original, payloads, details, path } = fixture(
    'dealer-blade',
    undefined,
    equipmentItemDetails
  )
  const engine = scoring(versionedEngine(ITEM_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipment: Object.entries(PURIFICATION_CONSECRATED).map(([slotId, variantId]) =>
      itemChange(items, slotId, { variantId })
    )
  })

  assert.equal(response.status, 200)
  const { input } = engine.requests[0]!
  const replaced = bySlot(input.simulation!.equipment)
  const expected = {
    JACKET: ['43803200c544fd434d9ab5c9880bebd3', '긍휼 속 자비의 상의', 255],
    SHOULDER: ['1fd5aa7227fb90d934620fd2b9bfbef6', '숭고한 심판의 어깨', 235],
    PANTS: ['0bf45c3b01cddaf53ee81a5271b20ae4', '명예로운 공경의 하의', 235],
    SHOES: ['a771af545571ab8a78f45c463bab947a', '고요한 안식의 신발', 245],
    WAIST: ['951150903ca24cb8598e758ba4875995', '완전한 침묵의 벨트', 235],
    AMULET: ['223dc58926c3f1b1d70b3577965010fb', '성스러운 믿음의 목걸이', 265],
    MAGIC_STON: ['96f87549f21b13bbb93d703e7244d621', '무결한 순수의 마법석', 215]
  } as const
  assert.deepEqual(Object.keys(replaced).sort(), Object.keys(expected).sort())
  for (const [slotId, [itemId, itemName, setPoint]] of Object.entries(expected)) {
    const consecrate = slotId in PURIFICATION_CONSECRATED ? { consecrate: true } : {}
    const { tune: _tune, ...worn } = itemOf(items, slotId)

    assert.deepEqual(
      replaced[slotId],
      {
        ...worn,
        ...detailFields(itemId),
        ...PURIFICATION_SET,
        ...consecrate,
        itemName,
        amplificationName: null,
        tune: [{ level: (itemOf(items, slotId).tune as Item[])[0]!.level, setPoint }]
      },
      slotId
    )
    assert.deepEqual(input.items[itemId], equipmentItemDetails[itemId], slotId)
  }
  assert.equal(Object.keys(input.items).length, Object.keys(original.items).length + 7)
})

test('5축성 캐릭터가 상의를 축성이 아닌 에픽으로 바꾸면 나머지 방어구를 축성 아이템으로, 에픽 마법석과 귀걸이를 세트 이름 아이템으로 되돌리고 흑아와 유일 장비는 그대로 둔다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse', undefined, equipmentItemDetails)
  const engine = scoring(versionedEngine(ITEM_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'JACKET', { variantId: GOLDEN_EPIC_JACKET })]
  })

  assert.equal(response.status, 200)
  const replaced = bySlot(engine.requests[0]!.input.simulation!.equipment)
  const expected = {
    JACKET: ['a1b024bc3c80c0028e8408a5e008f915', '찬란한 황금향의 플레이트 아머', 215],
    SHOULDER: ['90e09e1ad869e07977b94fbf9cd6acce', '축성 : 찬란한 황금향의 플레이트 숄더', 235],
    PANTS: ['700fb5abf341de4f8f210213ccc5e7df', '축성 : 찬란한 황금향의 플레이트 레깅스', 235],
    SHOES: ['92d13dc1c38895202ee62b05e2b5d11e', '축성 : 찬란한 황금향의 플레이트 부츠', 235],
    WAIST: ['9c026e5d38dec89186fe2ac1f9a7da5c', '축성 : 찬란한 황금향의 플레이트 코일', 235],
    MAGIC_STON: ['30457efb8b2d19c2ca0b3b071b557af1', '찬란한 황금향의 저주 - 마법석', 215],
    EARRING: ['6dec30d4dbf75153cfad5af20cda006d', '찬란한 황금향의 이면 - 귀걸이', 215]
  } as const
  assert.deepEqual(Object.keys(replaced).sort(), Object.keys(expected).sort())
  for (const [slotId, [itemId, itemName, setPoint]] of Object.entries(expected)) {
    const consecrate = itemName.startsWith('축성 : ') ? { consecrate: true } : {}
    const worn = withoutKeys(itemOf(items, slotId), ['consecrate'])

    assert.deepEqual(
      replaced[slotId],
      {
        ...worn,
        ...detailFields(itemId),
        ...GOLDEN_SET,
        ...consecrate,
        itemName,
        amplificationName: '차원의 정신력',
        tune: [{ level: 0, setPoint }]
      },
      slotId
    )
  }
})

test('서약 결정의 조율을 바꾸면 바꾼 결정만 조율 단계와 그 단계의 세트 포인트를 바꿔 넣는다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse')
  const engine = scoring(versionedEngine(OATH_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    oath: [
      { slotNo: 3, tune: 1 },
      { slotNo: 9, tune: 0 }
    ]
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated.value, 1802)
  const crystals = (payloads.oath.oath as Item).crystal as Item[]
  // 에픽 결정은 0~3단계(165, 175, 185, 195), 태초 결정은 0단계(205)뿐이다.
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      crystal: [
        { ...crystals[3], tune: { level: 1, setPoint: 175 } },
        { ...crystals[9], tune: { level: 0, setPoint: 205 } }
      ]
    }
  })
})

test('새 장비 아이템의 상세를 받지 못하면 엔진을 부르지 않고 두 점수 모두 null이다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade')
  const engine = scoring(versionedEngine(ITEM_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'JACKET', { variantId: PURIFICATION_EPIC_JACKET })]
  })

  assert.deepEqual(response, {
    status: 200,
    body: { baseline: null, simulated: null, fame: NO_FAME }
  })
  assert.equal(engine.requests.length, 0)
})

for (const [name, package_, body, expected] of [
  [
    '0.7.0 전 엔진에 아이템 교체를 보내면 두 점수 모두 null이다',
    'dnfscore-native 0.6.0',
    { equipment: [{ slotId: 'JACKET', variantId: PURIFICATION_EPIC_JACKET }] },
    null
  ],
  [
    '0.7.0 전 엔진에 조율 변경을 보내면 두 점수 모두 null이다',
    'dnfscore-native 0.6.0',
    { equipment: [{ slotId: 'SHOES', tune: 3 }] },
    null
  ],
  [
    '0.7.0 엔진은 아이템 교체를 반영한다',
    ITEM_ENGINE,
    { equipment: [{ slotId: 'JACKET', variantId: PURIFICATION_EPIC_JACKET }] },
    1802
  ],
  [
    '0.8.0 전 엔진에 서약 결정 조율을 보내면 두 점수 모두 null이다',
    ITEM_ENGINE,
    { equipment: [], oath: [{ slotNo: 0, tune: 1 }] },
    null
  ],
  [
    '0.8.0 엔진은 서약 결정 조율을 반영한다',
    OATH_ENGINE,
    { equipment: [], oath: [{ slotNo: 0, tune: 1 }] },
    1802
  ],
  [
    '0.7.0 전 엔진도 강화만 바꾼 요청은 점수를 낸다',
    'dnfscore-native 0.6.0',
    { equipment: [{ slotId: 'JACKET', reinforce: 12 }] },
    1802
  ]
] as const) {
  test(`엔진 버전: ${name}`, async (t) => {
    const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
    const engine = scoring(versionedEngine(package_))
    const origin = await listen(t, { details, ...engine.options })
    const items = payloads.equipment.equipment as unknown[]
    const equipment = body.equipment.map(({ slotId, ...fields }) =>
      itemChange(items, slotId, fields)
    )

    const response = await simulate(origin, path, { ...body, equipment })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated?.value ?? null, expected)
    assert.equal(engine.requests.length, 1)
  })
}

type PayloadEdit = (payloads: CharacterPayloads) => void

const keepPayloads: PayloadEdit = () => undefined

function editedItem(slotId: string, fields: Item): PayloadEdit {
  return (payloads) => {
    payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).map((item) =>
      item.slotId === slotId ? { ...item, ...fields } : item
    )
  }
}

const invalidItemCases: readonly (readonly [string, FixtureName, Item, PayloadEdit])[] = [
  [
    '무기의 아이템 교체',
    'dealer-blade',
    { slotId: 'WEAPON', variantId: PURIFICATION_EPIC_JACKET },
    keepPayloads
  ],
  ['무기의 정밀도', 'dealer-blade', { slotId: 'WEAPON', potency: 50 }, keepPayloads],
  [
    '모르는 선택지 id',
    'dealer-blade',
    { slotId: 'JACKET', variantId: 'missing-variant' },
    keepPayloads
  ],
  [
    '다른 세트의 선택지 id',
    'dealer-blade',
    { slotId: 'JACKET', variantId: SHADOW_EPIC_JACKET },
    keepPayloads
  ],
  [
    '다른 부위의 선택지 id',
    'dealer-blade',
    { slotId: 'JACKET', variantId: PURIFICATION_EPIC_RING },
    keepPayloads
  ],
  [
    '주 세트가 없는 캐릭터의 세트 밖 부위 교체',
    'buffer-muse',
    { slotId: 'SUPPORT', variantId: GOLDEN_EPIC_SUPPORT },
    (payloads) => {
      payloads.equipment.setItemInfo = []
    }
  ],
  ['조율 단계 밖의 조율', 'dealer-blade', { slotId: 'JACKET', tune: 4 }, keepPayloads],
  ['조율할 수 없는 태초 장비의 조율', 'dealer-blade', { slotId: 'AMULET', tune: 1 }, keepPayloads],
  [
    '바꾼 유일 장비의 단계 밖 조율',
    'dealer-blade',
    { slotId: 'RING', variantId: EXALTED_RING, tune: 1 },
    keepPayloads
  ],
  [
    '선택 목록에 없는 착용 아이템의 조율',
    'dealer-blade',
    { slotId: 'SHOES', tune: 2 },
    editedItem('SHOES', {
      itemId: '00000000000000000000000000000000',
      itemName: '목록에 없는 신발'
    })
  ],
  [
    '유일 장비가 아닌 착용 아이템의 정밀도',
    'dealer-blade',
    { slotId: 'RING', potency: 50 },
    keepPayloads
  ],
  [
    '유일 장비가 아닌 아이템으로 바꾸며 보낸 정밀도',
    'buffer-muse',
    { slotId: 'SUPPORT', variantId: GOLDEN_EPIC_SUPPORT, potency: 50 },
    keepPayloads
  ],
  ['100을 넘는 정밀도', 'buffer-muse', { slotId: 'SUPPORT', potency: 101 }, keepPayloads],
  ['음수 조율', 'dealer-blade', { slotId: 'JACKET', tune: -1 }, keepPayloads],
  ['소수 조율', 'dealer-blade', { slotId: 'JACKET', tune: 1.5 }, keepPayloads],
  ['문자열이 아닌 선택지 id', 'dealer-blade', { slotId: 'JACKET', variantId: 1 }, keepPayloads]
]

for (const [name, fixtureName, change, edit] of invalidItemCases) {
  test(`장비 아이템 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture(fixtureName, undefined, equipmentItemDetails)
    const { slotId, ...fields } = change
    const wornItems = structuredClone(payloads.equipment.equipment) as unknown[]
    edit(payloads)
    const engine = scoring(versionedEngine(OATH_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, {
      equipment: [itemChange(wornItems, slotId as string, fields)]
    })

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

function oathOf(payloads: CharacterPayloads): Item {
  return payloads.oath.oath as Item
}

const invalidOathCases: readonly (readonly [string, unknown, PayloadEdit])[] = [
  ['원본에 없는 슬롯', [{ slotNo: 11, tune: 1 }], keepPayloads],
  [
    '서약이 없는 캐릭터',
    [{ slotNo: 0, tune: 1 }],
    (payloads) => {
      payloads.oath = { ...payloads.oath, oath: null }
    }
  ],
  ['조율 단계 밖', [{ slotNo: 0, tune: 4 }], keepPayloads],
  ['조율할 수 없는 태초 결정', [{ slotNo: 8, tune: 1 }], keepPayloads],
  [
    '조율 단계를 모르는 결정',
    [{ slotNo: 0, tune: 1 }],
    (payloads) => {
      const crystals = oathOf(payloads).crystal as Item[]
      oathOf(payloads).crystal = crystals.map((crystal) =>
        crystal.slotNo === 0 ? { ...crystal, itemName: '없는 결정' } : crystal
      )
    }
  ],
  [
    '중복 슬롯',
    [
      { slotNo: 0, tune: 1 },
      { slotNo: 0, tune: 2 }
    ],
    keepPayloads
  ],
  ['문자열 조율', [{ slotNo: 0, tune: '1' }], keepPayloads],
  ['모르는 칸', [{ slotNo: 0, tune: 1, setPoint: 999 }], keepPayloads],
  ['배열이 아닌 서약', { slotNo: 0, tune: 1 }, keepPayloads]
]

for (const [name, oath, edit] of invalidOathCases) {
  test(`서약 결정 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture('buffer-muse')
    edit(payloads)
    const engine = scoring(versionedEngine(OATH_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], oath })

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

const REAL_ITEM_ENGINE = realEngineSupports({ equipmentItems: true })

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 딜러의 레전더리 상의를 에픽으로, 에픽 반지를 유일 장비로 바꾸면 점수를 올리고 조율을 올리면 내리지 않는다', {
  skip: !REAL_ITEM_ENGINE && '장비 아이템과 조율 교체를 반영하는 0.7.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
  const items = payloads.equipment.equipment as unknown[]
  const scoresOf = async (fields: Item) => {
    const { slotId, ...change } = fields
    const response = await simulate(origin, path, {
      equipment: [itemChange(items, slotId as string, change)]
    })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated.skipped, null, JSON.stringify(fields))

    return response.body as { baseline: { value: number }; simulated: { value: number } }
  }

  const epic = await scoresOf({ slotId: 'JACKET', variantId: PURIFICATION_EPIC_JACKET })
  assert.ok(epic.simulated.value > epic.baseline.value)

  const exalted = await scoresOf({ slotId: 'RING', variantId: EXALTED_RING })
  assert.ok(exalted.simulated.value > exalted.baseline.value)

  const tuned = await scoresOf({ slotId: 'JACKET', tune: 3 })
  assert.ok(tuned.simulated.value >= tuned.baseline.value)
})

const REAL_OATH_ENGINE = realEngineSupports({ oathTunes: true })

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 서약 결정만 바꾼 요청을 건너뛰지 않고 계산해, 딜러의 조율을 올리면 점수가 오르고 버퍼의 조율을 내리면 내려간다', {
  skip: !REAL_OATH_ENGINE && '서약 결정 조율을 반영하는 0.8.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const scoresOf = async (name: FixtureName, oath: unknown[]) => {
    const { details, path } = fixture(name)
    const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
    const response = await simulate(origin, path, { equipment: [], oath })

    assert.equal(response.status, 200)
    assert.equal(response.body.baseline.skipped, null, `${name} ${JSON.stringify(oath)}`)
    assert.equal(response.body.simulated.skipped, null, `${name} ${JSON.stringify(oath)}`)

    return response.body as {
      baseline: { calculator: string; value: number }
      simulated: { calculator: string; value: number }
    }
  }

  // 딜러는 유니크, 레어 결정이 모두 0단계이고, 버퍼는 에픽 결정 8개가 3단계다.
  const raised = await scoresOf(
    'dealer-blade',
    [0, 1, 2, 3, 4, 5, 6, 7].map((slotNo) => ({ slotNo, tune: 3 }))
  )
  assert.ok(raised.simulated.value > raised.baseline.value)

  const lowered = await scoresOf(
    'buffer-muse',
    [0, 1, 2, 3, 4, 5, 6, 7].map((slotNo) => ({ slotNo, tune: 0 }))
  )
  assert.equal(lowered.baseline.calculator, 'buff')
  assert.ok(lowered.simulated.value < lowered.baseline.value)
})

const SET_ENGINE = 'dnfscore-native 0.9.0'
const SHADOW_SET = {
  setItemId: '3af7c961e7d8cd8b5b42c5f82af2a0ad',
  setItemName: '그림자에 숨은 죽음 세트'
}
const VALKYRIE_OATH_SET = 16209
const FOX_OATH_SET = 16210
const MANA_OATH_SET = 16212
const SHADOW_EPIC_OATH = 'acde288e06c6a6dda5e2b5d1e606dd00'
const FOX_EPIC_OATH = '6a9706ebcbfe44e754a77c45f8d4a4aa'
const EPIC_MIST_OATH = '316e1b0f26a3a471be2a95e33a315171'
const PRIMEVAL_MIST_OATH = 'ac0586536083d560b38659de8bc0c2b8'
const SHADOW_PRIMEVAL_OATH = '72adf78e645d9a821b9adcc98ef00044'
const SHADOW_PRIMAL_CRYSTAL = '5fe3c29985f15b1fdafd4c4d6a247839'
const SHADOW_UNIQUE_CRYSTAL = '5a984f4a7e3e3d7360c183b95b6546bb'
const SHADOW_EPIC_CRYSTAL = '5f722339a3f5c7ef9ba0b290873e19f1'
const VALKYRIE_EPIC_CRYSTAL = '4b842bd9f4b36b3136b05c91d4f1e55b'
const FOX_EPIC_CRYSTAL = '05efe7c9d4cf9f5bd0fc1aa56f1cf157'

const ADDED_OATH_ENGINE = 'dnfscore-native 0.17.0'

test('서약이 없는 캐릭터는 고른 본체를 아이템 칸만으로 더하고, 결정은 그 본체의 세트 선택지로 빈 칸에 더한다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  payloads.oath = { oath: null }
  const engine = scoring(versionedEngine(ADDED_OATH_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    oathBody: SHADOW_PRIMEVAL_OATH,
    oath: [{ slotNo: 3, variantId: SHADOW_EPIC_CRYSTAL, tune: 1 }]
  })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      info: oathItem(SHADOW_PRIMEVAL_OATH, '태초의 어둠 속 그림자 서약', '태초'),
      crystal: [
        {
          slotNo: 3,
          ...oathItem(SHADOW_EPIC_CRYSTAL, '그림자 : 완전한 광휘 결정', '에픽'),
          tune: { level: 1, setPoint: 175 }
        }
      ]
    }
  })
})

test('비어 있는 결정 칸에는 착용 세트의 선택지로 결정을 더한다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  const oath = payloads.oath.oath as Item
  payloads.oath = {
    oath: { ...oath, crystal: (oath.crystal as Item[]).filter(({ slotNo }) => slotNo !== 10) }
  }
  const engine = scoring(versionedEngine(ADDED_OATH_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    oath: [{ slotNo: 10, variantId: VALKYRIE_EPIC_CRYSTAL }]
  })

  assert.equal(response.status, 200)
  const [added] = engine.requests[0]!.input.simulation!.oath!.crystal! as Item[]
  assert.deepEqual(added, {
    slotNo: 10,
    ...oathItem(VALKYRIE_EPIC_CRYSTAL, '발키리 : 완전한 광휘 결정', '에픽'),
    tune: { level: 0, setPoint: 165 }
  })
})

test('서약 세트를 추론할 수 없는 서약은 고른 세트의 선택지로 빈 칸에 결정을 더하고, 엔진에는 세트를 넣지 않는다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  const section = payloads.oath.oath as Item
  section.setInfo = null
  section.info = {
    ...(section.info as Item),
    ...oathItem(PRIMEVAL_MIST_OATH, '영겁의 안개 서약', '태초')
  }
  section.crystal = []
  const engine = scoring(versionedEngine(ADDED_OATH_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    oathSet: FOX_OATH_SET,
    oath: [{ slotNo: 0, variantId: FOX_EPIC_CRYSTAL }]
  })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation!.oath, {
    crystal: [
      {
        slotNo: 0,
        ...oathItem(FOX_EPIC_CRYSTAL, '여우 : 완전한 광휘 결정', '에픽'),
        tune: { level: 0, setPoint: 165 }
      }
    ]
  })
})

test('0.17.0 전 엔진에 서약이 없는 캐릭터의 본체를 더한 요청을 보내면 두 점수 모두 null이다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  payloads.oath = { oath: null }
  const engine = scoring(versionedEngine('dnfscore-native 0.16.0'))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], oathBody: SHADOW_PRIMEVAL_OATH })

  assert.deepEqual(scoresOf(response), { status: 200, body: { baseline: null, simulated: null } })
})

test('0.17.0 전 엔진에 비어 있는 결정 칸을 채운 요청을 보내면 두 점수 모두 null이다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  const oath = payloads.oath.oath as Item
  payloads.oath = {
    oath: { ...oath, crystal: (oath.crystal as Item[]).filter(({ slotNo }) => slotNo !== 10) }
  }
  const engine = scoring(versionedEngine('dnfscore-native 0.16.0'))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    oath: [{ slotNo: 10, variantId: VALKYRIE_EPIC_CRYSTAL }]
  })

  assert.deepEqual(scoresOf(response), { status: 200, body: { baseline: null, simulated: null } })
})

for (const [name, body] of [
  [
    '본체 없이 결정만 더하는 요청',
    { equipment: [], oath: [{ slotNo: 0, variantId: SHADOW_EPIC_CRYSTAL }] }
  ],
  [
    '칸 밖의 결정',
    {
      equipment: [],
      oathBody: SHADOW_PRIMEVAL_OATH,
      oath: [{ slotNo: 11, variantId: SHADOW_EPIC_CRYSTAL }]
    }
  ],
  [
    '다른 세트의 결정',
    {
      equipment: [],
      oathBody: SHADOW_PRIMEVAL_OATH,
      oath: [{ slotNo: 0, variantId: VALKYRIE_EPIC_CRYSTAL }]
    }
  ]
] as const) {
  test(`서약이 없는 캐릭터의 ${name}은 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
    payloads.oath = { oath: null }
    const engine = scoring(versionedEngine(ADDED_OATH_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, body)

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

function crystalsOf(payloads: CharacterPayloads): Item[] {
  return (payloads.oath.oath as Item).crystal as Item[]
}

function oathItem(itemId: string, itemName: string, itemRarity: string) {
  return { itemId, itemName, itemRarity }
}

// 태초 본체는 세트 전용 서약과 영겁의 안개 서약의 세트 포인트가 같아(655) 원본 서약 세트 포인트가 그대로 맞는다.
function wearingPrimevalMist(payloads: CharacterPayloads): void {
  const section = payloads.oath.oath as Item
  section.info = {
    ...(section.info as Item),
    ...oathItem(PRIMEVAL_MIST_OATH, '영겁의 안개 서약', '태초')
  }
}

test('장비 세트를 고르면 비어 있는 부위를 그 세트에서 등급이 가장 높은 일반 장비로 채운다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).filter(
    ({ slotId }) => slotId !== 'JACKET'
  )
  const engine = scoring(versionedEngine('dnfscore-native 0.16.0'))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipmentSet: SHADOW_SET.setItemId,
    equipment: []
  })

  assert.equal(response.status, 200)
  const jacket = bySlot(engine.requests[0]!.input.simulation!.equipment).JACKET!
  // 그림자 세트 상의의 일반 장비는 에픽이 가장 높다.
  const filled = equipmentVariantsOf(SHADOW_SET.setItemId, 'JACKET').find(
    ({ rarity, kind }) => rarity === '에픽' && kind === '일반'
  )!
  assert.deepEqual(
    {
      itemId: jacket.itemId,
      setItemId: jacket.setItemId,
      itemGradeName: jacket.itemGradeName,
      tune: jacket.tune,
      reinforce: jacket.reinforce
    },
    {
      itemId: filled.item.itemId,
      setItemId: SHADOW_SET.setItemId,
      itemGradeName: '최상급',
      tune: [{ level: 0, setPoint: filled.tuneSetPoints[0] }],
      reinforce: undefined
    }
  )
})

test('장비 세트를 고르면 11부위를 새 세트의 같은 등급으로 바꾸고 조율 단계를 유지한다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipmentSet: SHADOW_SET.setItemId,
    equipment: []
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated.value, 1802)
  const { input } = engine.requests[0]!
  const replaced = bySlot(input.simulation!.equipment)
  // 원본 조율은 상의 2단계, 신발 1단계이고 나머지는 0단계다.
  const expected = {
    JACKET: ['c28adff4d999079e03626b5b04f0a7cc', '어두운 그림자를 입은 죽음 상의', 2, 185],
    SHOULDER: ['cec8dadc0b87a2faa188ba4dacfbb32b', '어두운 그림자가 드리운 얼굴', 0, 165],
    PANTS: ['88c015be8ad68d67fb35cfa693dbe639', '어두운 그림자를 녹여내는 하의', 0, 165],
    SHOES: ['2dee8e5022e85c907d129922477b81e6', '옅은 그림자의 걸음', 1, 125],
    WAIST: ['32b763107adb97a3f1f2717ad92f1995', '어두운 그림자를 자아내는 벨트', 0, 165],
    AMULET: ['ce90fd8107a2dec651b9f7c41a84888c', '칠흑같은 그림자 속 목걸이 - 혈', 0, 265],
    WRIST: ['2b7b57418c2c75fc74d1cdebe44147bb', '어두운 그림자 속 팔찌 - 화', 0, 165],
    RING: ['21753478bab6cd9d3f5265ae36abc34d', '짙은 그림자 속 반지 - 독', 0, 215],
    SUPPORT: ['d02a39cfb1501bcc8453229b7f85a43e', '어두운 그림자 속 보조장비 - 예', 0, 165],
    MAGIC_STON: ['1585efdc5a6a16de5fa29d55e956665b', '짙은 그림자 속 마법석 - 폭', 0, 215],
    EARRING: ['6f89828858bb37275f88e02e54b4e94f', '옅은 그림자 속 귀걸이 - 전', 0, 115]
  } as const
  assert.deepEqual(Object.keys(replaced).sort(), Object.keys(expected).sort())
  for (const [slotId, [itemId, itemName, level, setPoint]] of Object.entries(expected)) {
    assert.deepEqual(
      replaced[slotId],
      {
        ...itemOf(items, slotId),
        ...detailFields(itemId),
        ...SHADOW_SET,
        itemName,
        tune: [{ level, setPoint }]
      },
      slotId
    )
    assert.deepEqual(input.items[itemId], equipmentItemDetails[itemId], slotId)
  }
})

test('5축성 캐릭터의 장비 세트를 바꾸면 새 세트의 공용 이름 아이템과 흑아로 바꾸고 유일 장비는 그대로 둔다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse', undefined, equipmentItemDetails)
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const response = await simulate(origin, path, {
    equipmentSet: SHADOW_SET.setItemId,
    equipment: []
  })

  assert.equal(response.status, 200)
  const replaced = bySlot(engine.requests[0]!.input.simulation!.equipment)
  const expected = {
    JACKET: ['ce653434e129a67945878c1c2e66ce73', '긍휼 속 자비의 상의', 235],
    SHOULDER: ['cd5697ca4f68d2f06b5965ee2fc5662b', '숭고한 심판의 어깨', 235],
    PANTS: ['2fe1185d9c958b52272cf57f36ffbc80', '명예로운 공경의 하의', 235],
    SHOES: ['2912e0efaa521dbceef5b00e7b29fd43', '고요한 안식의 신발', 235],
    WAIST: ['6195206e63ffc979e7cd8c0ae01ebfd3', '완전한 침묵의 벨트', 235],
    AMULET: ['31259fd7ac677855394e80a8e37fd5e9', '흑아 : 칠흑같은 그림자 속 목걸이 - 혈', 265],
    WRIST: ['5e88d49f703473fd5227d4fd32a3981e', '흑아 : 칠흑같은 그림자 속 팔찌 - 화', 265],
    RING: ['e6ffc6ca5528bb4250770f6bce91e47a', '흑아 : 칠흑같은 그림자 속 반지 - 독', 265],
    MAGIC_STON: ['97a123ba55e5a3808dacb1f295871216', '무결한 순수의 마법석', 215],
    EARRING: ['ff2594fc8475d76fcb2fbb080a8467d1', '강인한 절제의 귀걸이', 215]
  } as const
  assert.deepEqual(Object.keys(replaced).sort(), Object.keys(expected).sort())
  for (const [slotId, [itemId, itemName, setPoint]] of Object.entries(expected)) {
    const consecrate = slotId in PURIFICATION_CONSECRATED ? { consecrate: true } : {}

    assert.deepEqual(
      replaced[slotId],
      {
        ...withoutKeys(itemOf(items, slotId), ['consecrate']),
        ...detailFields(itemId),
        ...SHADOW_SET,
        ...consecrate,
        itemName,
        tune: [{ level: 0, setPoint }]
      },
      slotId
    )
  }
})

test('장비 세트를 고른 뒤 부위별 등급은 새 세트의 선택지로 고르고, 원래 세트의 선택지는 거절한다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]

  const shadow = await simulate(origin, path, {
    equipmentSet: SHADOW_SET.setItemId,
    equipment: [itemChange(items, 'JACKET', { variantId: SHADOW_EPIC_JACKET })]
  })
  const purification = await simulate(origin, path, {
    equipmentSet: SHADOW_SET.setItemId,
    equipment: [itemChange(items, 'JACKET', { variantId: PURIFICATION_EPIC_JACKET })]
  })

  assert.equal(shadow.status, 200)
  const jacket = bySlot(engine.requests[0]!.input.simulation!.equipment).JACKET!
  assert.equal(jacket.itemName, '짙은 그림자를 입은 죽음 상의')
  assert.deepEqual(jacket.tune, [{ level: 2, setPoint: 235 }])
  assert.deepEqual(purification, { status: 400, body: { error: { code: INVALID_REQUEST } } })
  assert.equal(engine.requests.length, 1)
})

test('무기 조율을 바꾸면 원본 무기 항목의 첫 조율 단계만 바꾸고 표시값은 그대로 둔다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade')
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]
  const weapon = itemOf(items, 'WEAPON')
  const [tune] = weapon.tune as Item[]

  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'WEAPON', { tune: 3 })]
  })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [{ ...weapon, amplificationName: null, tune: [{ ...tune, level: 3 }] }]
  })
})

test('서약 세트를 고르면 세트 전용 본체와 광휘 결정을 새 세트의 같은 등급으로 바꾸고 조율 단계를 유지한다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse')
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const crystals = crystalsOf(payloads)

  const response = await simulate(origin, path, { equipment: [], oathSet: FOX_OATH_SET })

  assert.equal(response.status, 200)
  const info = (payloads.oath.oath as Item).info as Item
  // 버퍼는 에픽 결정 8개가 3단계(195), 태초 결정 3개가 0단계(205)다.
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      info: {
        ...info,
        ...oathItem('15a42c9cfd0709f609b22bb590f0a1e8', '강림한 여우 서약', '태초'),
        setPoint: 655
      },
      set: { setId: FOX_OATH_SET },
      crystal: crystals.map((crystal, index) => {
        if (index < 8) {
          return {
            ...crystal,
            ...oathItem(FOX_EPIC_CRYSTAL, '여우 : 완전한 광휘 결정', '에픽'),
            tune: { level: 3, setPoint: 195 }
          }
        }

        return {
          ...crystal,
          ...oathItem('c78cae5798f4b3d8991323d6e9274463', '여우 : 태초의 광휘 결정', '태초'),
          tune: { level: 0, setPoint: 205 }
        }
      })
    }
  })
})

test('서약 세트를 바꿔도 영겁의 안개 서약 본체와 광휘가 아닌 결정은 그대로 두고, 원본과 같은 세트를 골라 옮길 것이 없으면 원본만 계산한다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade')
  const section = payloads.oath.oath as Item
  section.info = {
    ...(section.info as Item),
    ...oathItem(EPIC_MIST_OATH, '영겁의 안개 서약', '에픽')
  }
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const crystals = crystalsOf(payloads)

  const moved = await simulate(origin, path, { equipment: [], oathSet: MANA_OATH_SET })
  const same = await simulate(origin, path, { equipment: [], oathSet: VALKYRIE_OATH_SET })

  assert.equal(moved.status, 200)
  // 딜러는 발키리 유니크 광휘 결정 8개와 미광의 서약 결정 3개다.
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      set: { setId: MANA_OATH_SET },
      crystal: crystals.slice(0, 8).map((crystal) => ({
        ...crystal,
        ...oathItem('e3f4ca0fc46dba190b74820740a97863', '마력 : 희미한 광휘 결정', '유니크'),
        tune: { level: 0, setPoint: 85 }
      }))
    }
  })
  assert.deepEqual(same.body, {
    baseline: {
      ...cardScore('equipment', 1741),
      versions: { ...cardVersions, package: SET_ENGINE }
    },
    simulated: {
      ...cardScore('equipment', 1741),
      versions: { ...cardVersions, package: SET_ENGINE }
    },
    fame: UNCHANGED_FAME
  })
  assert.equal(engine.requests[1]!.input.simulation, undefined)
})

test('서약 본체 등급은 서약 세트를 옮긴 뒤의 계열에서 고르고 본체 칸만 바꾼다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse')
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const info = (payloads.oath.oath as Item).info as Item

  const kept = await simulate(origin, path, { equipment: [], oathBody: SHADOW_EPIC_OATH })
  const moved = await simulate(origin, path, {
    equipment: [],
    oathSet: FOX_OATH_SET,
    oathBody: FOX_EPIC_OATH
  })

  assert.equal(kept.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      info: {
        ...info,
        ...oathItem(SHADOW_EPIC_OATH, '짙은 어둠 속 그림자 서약', '에픽'),
        setPoint: 455
      }
    }
  })
  assert.equal(moved.status, 200)
  const oath = engine.requests[1]!.input.simulation!.oath!
  assert.equal(oath.info?.itemName, '빙의된 여우 서약')
  assert.deepEqual(oath.set, { setId: FOX_OATH_SET })
})

// 점수 계산은 서약 본체 상세를 쓰지 않아, 바꾼 본체의 명성은 상세를 따로 받아야 정한다. 표본 착용 명성 127,740에서 본체 명성
// 6,315를 빼고, 영겁의 안개 서약(아이템 명성 0)이라 안개 융화 100단계 명성 6,075를 더한다. 서약 세트 포인트는 655점 그대로다.
test('바꾼 서약 본체의 상세를 따로 받아 바꾼 뒤 명성을 정하고, 받지 못하면 점수는 그대로 내고 명성만 비운다', async (t) => {
  const withDetail = fixture('buffer-muse', undefined, { [PRIMEVAL_MIST_OATH]: { fame: 0 } })
  const withoutDetail = fixture('buffer-muse')
  const engine = scoring(versionedEngine(SET_ENGINE))
  const found = await listen(t, { details: withDetail.details, ...engine.options })
  const missing = await listen(t, { details: withoutDetail.details, ...engine.options })
  const body = { equipment: [], oathBody: PRIMEVAL_MIST_OATH }

  const resolved = await simulate(found, withDetail.path, body)
  const unresolved = await simulate(missing, withoutDetail.path, body)

  assert.deepEqual(resolved.body.fame, { baseline: 127_740, simulated: 127_500 })
  assert.equal(unresolved.status, 200)
  assert.notEqual(unresolved.body.simulated, null)
  assert.equal(unresolved.body.fame.simulated, null)
})

test('서약 본체는 지금 서약 세트의 세트 전용 서약과 영겁의 안개 서약 사이에서 바꿀 수 있고 본체 칸만 바꾼다', async (t) => {
  const setBody = fixture('buffer-muse')
  const mistBody = fixture('buffer-muse')
  wearingPrimevalMist(mistBody.payloads)
  const engine = scoring(versionedEngine(SET_ENGINE))
  const setBodyOrigin = await listen(t, { details: setBody.details, ...engine.options })
  const mistBodyOrigin = await listen(t, { details: mistBody.details, ...engine.options })
  const setInfo = (setBody.payloads.oath.oath as Item).info as Item
  const mistInfo = (mistBody.payloads.oath.oath as Item).info as Item

  const toMist = await simulate(setBodyOrigin, setBody.path, {
    equipment: [],
    oathBody: PRIMEVAL_MIST_OATH
  })
  const toSet = await simulate(mistBodyOrigin, mistBody.path, {
    equipment: [],
    oathBody: SHADOW_PRIMEVAL_OATH
  })
  const toMovedSet = await simulate(mistBodyOrigin, mistBody.path, {
    equipment: [],
    oathSet: FOX_OATH_SET,
    oathBody: FOX_EPIC_OATH
  })

  assert.equal(toMist.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      info: {
        ...setInfo,
        ...oathItem(PRIMEVAL_MIST_OATH, '영겁의 안개 서약', '태초'),
        setPoint: 655
      }
    }
  })
  assert.equal(toSet.status, 200)
  assert.deepEqual(engine.requests[1]!.input.simulation, {
    equipment: [],
    oath: {
      info: {
        ...mistInfo,
        ...oathItem(SHADOW_PRIMEVAL_OATH, '태초의 어둠 속 그림자 서약', '태초'),
        setPoint: 655
      }
    }
  })
  assert.equal(toMovedSet.status, 200)
  const moved = engine.requests[2]!.input.simulation!.oath!
  assert.equal(moved.info?.itemName, '빙의된 여우 서약')
  assert.deepEqual(moved.set, { setId: FOX_OATH_SET })
})

test('결정 등급을 바꾸면 조율 단계를 새 결정의 최대 단계로 자르고, 함께 보낸 조율은 새 결정으로 검증하며 광휘가 아닌 결정도 바꿀 수 있다', async (t) => {
  const buffer = fixture('buffer-muse')
  const dealer = fixture('dealer-blade')
  const engine = scoring(versionedEngine(SET_ENGINE))
  const bufferOrigin = await listen(t, { details: buffer.details, ...engine.options })
  const dealerOrigin = await listen(t, { details: dealer.details, ...engine.options })
  const bufferCrystals = crystalsOf(buffer.payloads)
  const dealerCrystals = crystalsOf(dealer.payloads)

  const bufferResponse = await simulate(bufferOrigin, buffer.path, {
    equipment: [],
    oath: [
      { slotNo: 0, variantId: SHADOW_PRIMAL_CRYSTAL },
      { slotNo: 1, variantId: SHADOW_UNIQUE_CRYSTAL, tune: 2 },
      { slotNo: 8, variantId: SHADOW_EPIC_CRYSTAL }
    ]
  })
  const dealerResponse = await simulate(dealerOrigin, dealer.path, {
    equipment: [],
    oath: [{ slotNo: 8, variantId: VALKYRIE_EPIC_CRYSTAL }]
  })

  assert.equal(bufferResponse.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      crystal: [
        {
          ...bufferCrystals[0],
          ...oathItem(SHADOW_PRIMAL_CRYSTAL, '그림자 : 태초의 광휘 결정', '태초'),
          tune: { level: 0, setPoint: 205 }
        },
        {
          ...bufferCrystals[1],
          ...oathItem(SHADOW_UNIQUE_CRYSTAL, '그림자 : 희미한 광휘 결정', '유니크'),
          tune: { level: 2, setPoint: 105 }
        },
        {
          ...bufferCrystals[8],
          ...oathItem(SHADOW_EPIC_CRYSTAL, '그림자 : 완전한 광휘 결정', '에픽'),
          tune: { level: 0, setPoint: 165 }
        }
      ]
    }
  })
  assert.equal(dealerResponse.status, 200)
  assert.deepEqual(engine.requests[1]!.input.simulation, {
    equipment: [],
    oath: {
      crystal: [
        {
          ...dealerCrystals[8],
          ...oathItem(VALKYRIE_EPIC_CRYSTAL, '발키리 : 완전한 광휘 결정', '에픽'),
          tune: { level: 0, setPoint: 165 }
        }
      ]
    }
  })
})

// 버퍼는 태초 결정 3개(slot 8~10)를 낀 상태다.
for (const [name, oath, expected] of [
  [
    '결정 하나를 태초로 올려 4개가 되면 거절한다',
    [{ slotNo: 0, variantId: SHADOW_PRIMAL_CRYSTAL }],
    400
  ],
  [
    '태초로 올리면서 다른 태초를 에픽으로 내려 3개면 받는다',
    [
      { slotNo: 0, variantId: SHADOW_PRIMAL_CRYSTAL },
      { slotNo: 8, variantId: SHADOW_EPIC_CRYSTAL }
    ],
    200
  ],
  ['결정을 바꾸지 않고 조율만 바꾸면 태초 수를 보지 않는다', [{ slotNo: 0, tune: 2 }], 200]
] as const) {
  test(`태초 결정 상한: ${name}`, async (t) => {
    const { payloads, details, path } = fixture('buffer-muse')
    const engine = scoring(versionedEngine(SET_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], oath })

    assert.equal(response.status, expected)
    assert.equal(engine.requests.length, expected === 200 ? 1 : 0)

    if (expected === 200) {
      const crystals = engine.requests[0]!.input.simulation!.oath!.crystal!
      const final = crystalsOf(payloads).map(
        (crystal) => crystals.find(({ slotNo }) => slotNo === crystal.slotNo) ?? crystal
      )
      assert.ok(final.filter(({ itemRarity }) => itemRarity === '태초').length <= 3)
    }
  })
}

type SimulationCheck = (simulation: ScoreSimulationInput) => void

const noCheck: SimulationCheck = () => undefined

const VARIANT_SLOTS = [
  'AMULET',
  'EARRING',
  'JACKET',
  'MAGIC_STON',
  'PANTS',
  'RING',
  'SHOES',
  'SHOULDER',
  'SUPPORT',
  'WAIST',
  'WRIST'
]

const switchedToShadow: SimulationCheck = ({ equipment, oath }) => {
  const replaced = bySlot(equipment)

  assert.deepEqual(Object.keys(replaced).sort(), VARIANT_SLOTS)
  for (const [slotId, entry] of Object.entries(replaced)) {
    const { setItemId, setItemName } = entry

    assert.deepEqual({ setItemId, setItemName }, SHADOW_SET, slotId)
  }
  assert.equal(oath, undefined)
}

const weaponTunedAndOathMoved: SimulationCheck = ({ equipment, oath }) => {
  const replaced = bySlot(equipment)
  const [tune] = replaced.WEAPON!.tune as Item[]

  assert.deepEqual(Object.keys(replaced), ['WEAPON'])
  assert.equal(tune!.level, 1)
  assert.deepEqual(oath?.set, { setId: MANA_OATH_SET })
}

for (const [name, package_, body, expected, check] of [
  [
    '0.9.0 전 엔진에 장비 세트 전환을 보내면 두 점수 모두 null이다',
    OATH_ENGINE,
    { equipmentSet: SHADOW_SET.setItemId, equipment: [] },
    null,
    noCheck
  ],
  [
    '0.9.0 전 엔진에 무기 조율을 보내면 두 점수 모두 null이다',
    OATH_ENGINE,
    { equipment: [{ slotId: 'WEAPON', tune: 1 }] },
    null,
    noCheck
  ],
  [
    '0.9.0 전 엔진에 서약 세트 전환을 보내면 두 점수 모두 null이다',
    OATH_ENGINE,
    { equipment: [], oathSet: MANA_OATH_SET },
    null,
    noCheck
  ],
  [
    '0.9.0 전 엔진에 결정 등급 교체를 보내면 두 점수 모두 null이다',
    OATH_ENGINE,
    { equipment: [], oath: [{ slotNo: 0, variantId: VALKYRIE_EPIC_CRYSTAL }] },
    null,
    noCheck
  ],
  [
    '0.9.0 전 엔진도 결정 조율만 바꾼 요청은 점수를 낸다',
    OATH_ENGINE,
    { equipment: [], oath: [{ slotNo: 0, tune: 1 }] },
    1802,
    noCheck
  ],
  [
    '0.9.0 엔진은 장비 세트 전환을 반영한다',
    SET_ENGINE,
    { equipmentSet: SHADOW_SET.setItemId, equipment: [] },
    1802,
    switchedToShadow
  ],
  [
    '0.9.0 엔진은 무기 조율과 서약 세트 전환을 반영한다',
    SET_ENGINE,
    { equipment: [{ slotId: 'WEAPON', tune: 1 }], oathSet: MANA_OATH_SET },
    1802,
    weaponTunedAndOathMoved
  ]
] as const) {
  test(`엔진 버전: ${name}`, async (t) => {
    const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
    const engine = scoring(versionedEngine(package_))
    const origin = await listen(t, { details, ...engine.options })
    const items = payloads.equipment.equipment as unknown[]
    const equipment = body.equipment.map(({ slotId, ...fields }) =>
      itemChange(items, slotId, fields)
    )

    const response = await simulate(origin, path, { ...body, equipment })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated?.value ?? null, expected)
    assert.equal(engine.requests.length, 1)
    check(engine.requests[0]!.input.simulation!)
  })
}

const BEFORE_INFERRED_OATH_SET_ENGINE = 'dnfscore-native 0.14.0'
const INFERRED_OATH_SET_ENGINE = 'dnfscore-native 0.15.0'
const PACK_OATH_SET = 16211
const PACK_EPIC_CRYSTAL = '4d753a61b206e085665be3de2e53f2d0'
const PACK_PRIMEVAL_OATH = '20103b50a325efab69497427d864aad8'
const GLIMMER_CRYSTAL = 'f834b16af8341719efe94a3be49d381e'

function packCrystal(itemId: string, itemName: string, itemRarity: string, setPoint: number) {
  return { ...oathItem(itemId, `무리 : ${itemName}`, itemRarity), tune: { level: 0, setPoint } }
}

// 응답에 서약 세트가 없는 캐릭터처럼 태초 안개 서약 본체에 미광의 서약 결정 3개와 무리 광휘 결정 8개를 낀다.
const WORN_WITHOUT_SET_INFO = [
  ...Array.from({ length: 3 }, () => ({
    ...oathItem(GLIMMER_CRYSTAL, '미광의 서약 결정', '레어'),
    tune: { level: 0, setPoint: 45 }
  })),
  ...Array.from({ length: 4 }, () =>
    packCrystal('d61a64fd59177de8d2d9bb3cc6f4e43c', '희미한 광휘 결정', '유니크', 85)
  ),
  ...Array.from({ length: 3 }, () =>
    packCrystal('667733fbd81888807f5c69226a375171', '선명한 광휘 결정', '레전더리', 125)
  ),
  packCrystal('04702c73a373a5f5c9a504f2123dc80b', '태초의 광휘 결정', '태초', 205)
]

function withoutSetInfo(payloads: CharacterPayloads): void {
  const section = oathOf(payloads)
  section.setInfo = null
  section.info = {
    ...(section.info as Item),
    ...oathItem('ac0586536083d560b38659de8bc0c2b8', '영겁의 안개 서약', '태초'),
    setPoint: 655
  }
  section.crystal = (section.crystal as Item[]).map((crystal, index) => ({
    ...crystal,
    ...WORN_WITHOUT_SET_INFO[index]
  }))
}

test('서약 세트 정보가 없는 캐릭터는 세트 포인트 합이 가장 큰 세트를 지금 세트로 두고 서약 세트와 결정을 바꿔 엔진에 넣는다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse')
  withoutSetInfo(payloads)
  const engine = scoring(versionedEngine(INFERRED_OATH_SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const crystals = crystalsOf(payloads)

  const moved = await simulate(origin, path, { equipment: [], oathSet: FOX_OATH_SET })
  const crystal = await simulate(origin, path, {
    equipment: [],
    oath: [{ slotNo: 0, variantId: PACK_EPIC_CRYSTAL }]
  })
  const same = await simulate(origin, path, { equipment: [], oathSet: PACK_OATH_SET })

  assert.equal(moved.status, 200)
  assert.equal(moved.body.simulated.value, 1802)
  const movedOath = engine.requests[0]!.input.simulation!.oath!
  assert.deepEqual(movedOath.set, { setId: FOX_OATH_SET })
  assert.equal(movedOath.info, undefined)
  assert.deepEqual(
    movedOath.crystal!.map(({ slotNo, itemName }) => [slotNo, itemName]),
    [
      ...[3, 4, 5, 6].map((slotNo) => [slotNo, '여우 : 희미한 광휘 결정']),
      ...[7, 8, 9].map((slotNo) => [slotNo, '여우 : 선명한 광휘 결정']),
      [10, '여우 : 태초의 광휘 결정']
    ]
  )
  assert.equal(crystal.status, 200)
  assert.deepEqual(engine.requests[1]!.input.simulation, {
    equipment: [],
    oath: {
      crystal: [
        {
          ...crystals[0],
          ...oathItem(PACK_EPIC_CRYSTAL, '무리 : 완전한 광휘 결정', '에픽'),
          tune: { level: 0, setPoint: 165 }
        }
      ]
    }
  })
  assert.equal(same.status, 200)
  assert.equal(engine.requests[2]!.input.simulation, undefined)
})

test('서약 세트 정보가 없는 캐릭터의 영겁의 안개 서약은 추론한 세트의 세트 전용 서약으로 바꿀 수 있다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse')
  withoutSetInfo(payloads)
  const engine = scoring(versionedEngine(INFERRED_OATH_SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const info = oathOf(payloads).info as Item

  const response = await simulate(origin, path, { equipment: [], oathBody: PACK_PRIMEVAL_OATH })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      info: {
        ...info,
        ...oathItem(PACK_PRIMEVAL_OATH, '태동하는 울림의 무리 서약', '태초'),
        setPoint: 655
      }
    }
  })
})

for (const [name, body] of [
  ['서약 세트 전환', { equipment: [], oathSet: FOX_OATH_SET }],
  ['결정 조율 변경', { equipment: [], oath: [{ slotNo: 3, tune: 1 }] }],
  ['묵언의 진의 변경', { equipment: [], oathUpgrade: [] }]
] as const) {
  test(`엔진 버전: 0.15.0 전 엔진에 서약 세트 정보가 없는 캐릭터의 ${name}을 보내면 바꾼 점수가 null이다`, async (t) => {
    const { payloads, details, path } = fixture('buffer-muse')
    withoutSetInfo(payloads)
    const before = scoring(versionedEngine(BEFORE_INFERRED_OATH_SET_ENGINE))
    const after = scoring(versionedEngine(INFERRED_OATH_SET_ENGINE))
    const beforeOrigin = await listen(t, { details, ...before.options })
    const afterOrigin = await listen(t, { details, ...after.options })

    const unsupported = await simulate(beforeOrigin, path, body)
    const supported = await simulate(afterOrigin, path, body)

    assert.equal(unsupported.status, 200)
    assert.equal(unsupported.body.simulated, null)
    assert.equal(supported.status, 200)
    assert.equal(supported.body.simulated.value, 1802)
  })
}

const invalidSetCases: readonly (readonly [string, FixtureName, Item, PayloadEdit])[] = [
  [
    '목록에 없는 장비 세트',
    'dealer-blade',
    { equipmentSet: 'ffffffffffffffffffffffffffffffff', equipment: [] },
    keepPayloads
  ],
  ['문자열이 아닌 장비 세트', 'dealer-blade', { equipmentSet: 1, equipment: [] }, keepPayloads],
  [
    '최대 단계를 넘는 무기 조율',
    'dealer-blade',
    { equipment: [{ slotId: 'WEAPON', tune: 4 }] },
    keepPayloads
  ],
  [
    '조율할 수 없는 무기의 조율',
    'buffer-muse',
    { equipment: [{ slotId: 'WEAPON', tune: 0 }] },
    keepPayloads
  ],
  ['목록에 없는 서약 세트', 'buffer-muse', { equipment: [], oathSet: 16213 }, keepPayloads],
  [
    '서약 세트 정보가 없는 캐릭터의 추론한 세트 밖 결정',
    'buffer-muse',
    { equipment: [], oath: [{ slotNo: 0, variantId: FOX_EPIC_CRYSTAL }] },
    (payloads) => withoutSetInfo(payloads)
  ],
  [
    '서약이 없는 캐릭터의 서약 세트 전환',
    'buffer-muse',
    { equipment: [], oathSet: FOX_OATH_SET },
    (payloads) => {
      payloads.oath = { ...payloads.oath, oath: null }
    }
  ],
  [
    '지금 서약 세트가 아닌 세트의 본체',
    'buffer-muse',
    { equipment: [], oathBody: FOX_EPIC_OATH },
    keepPayloads
  ],
  [
    '서약 세트를 옮기기 전 세트의 본체',
    'buffer-muse',
    { equipment: [], oathSet: FOX_OATH_SET, oathBody: SHADOW_EPIC_OATH },
    keepPayloads
  ],
  [
    '영겁의 안개 서약을 낀 캐릭터의 지금 서약 세트가 아닌 세트의 본체',
    'buffer-muse',
    { equipment: [], oathBody: FOX_EPIC_OATH },
    wearingPrimevalMist
  ],
  [
    '서약 세트 정보가 없고 세트에 속한 본체와 광휘 결정도 없는 캐릭터의 세트 전용 본체',
    'buffer-muse',
    { equipment: [], oathBody: SHADOW_EPIC_OATH },
    (payloads) => {
      withoutSetInfo(payloads)
      const section = oathOf(payloads)
      section.crystal = (section.crystal as Item[]).map((crystal) => ({
        ...crystal,
        ...oathItem(GLIMMER_CRYSTAL, '미광의 서약 결정', '레어'),
        tune: { level: 0, setPoint: 45 }
      }))
    }
  ],
  [
    '선택 목록에 없는 본체의 등급 교체',
    'buffer-muse',
    { equipment: [], oathBody: SHADOW_EPIC_OATH },
    (payloads) => {
      const section = payloads.oath.oath as Item
      section.info = {
        ...(section.info as Item),
        ...oathItem('00000000000000000000000000000000', '레어 서약', '레어')
      }
    }
  ],
  [
    '다른 서약 세트의 결정',
    'buffer-muse',
    { equipment: [], oath: [{ slotNo: 0, variantId: FOX_EPIC_CRYSTAL }] },
    keepPayloads
  ],
  [
    '새 결정의 단계 밖 조율',
    'buffer-muse',
    { equipment: [], oath: [{ slotNo: 0, variantId: SHADOW_PRIMAL_CRYSTAL, tune: 1 }] },
    keepPayloads
  ],
  [
    '문자열이 아닌 결정 선택지 id',
    'buffer-muse',
    { equipment: [], oath: [{ slotNo: 0, variantId: 1 }] },
    keepPayloads
  ],
  ['정수가 아닌 서약 세트', 'buffer-muse', { equipment: [], oathSet: '16210' }, keepPayloads]
]

for (const [name, fixtureName, body, edit] of invalidSetCases) {
  test(`세트, 서약, 무기 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture(fixtureName, undefined, equipmentItemDetails)
    const items = structuredClone(payloads.equipment.equipment) as unknown[]
    edit(payloads)
    const engine = scoring(versionedEngine(SET_ENGINE))
    const origin = await listen(t, { details, ...engine.options })
    const equipment = (body.equipment as Item[]).map(({ slotId, ...fields }) =>
      itemChange(items, slotId as string, fields)
    )

    const response = await simulate(origin, path, { ...body, equipment })

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

const REAL_SET_ENGINE = realEngineSupports({
  equipmentSet: true,
  weaponTune: true,
  oathItems: true
})

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 장비 세트, 서약 세트, 본체와 결정 등급, 무기 조율을 바꾼 요청을 건너뛰지 않고 계산한다', {
  skip: !REAL_SET_ENGINE && '세트, 서약, 무기 조율 교체를 반영하는 0.9.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const scoresOf = async (name: FixtureName, body: Item) => {
    const { payloads, details, path } = fixture(name, undefined, equipmentItemDetails)
    const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
    const items = payloads.equipment.equipment as unknown[]
    const equipment = ((body.equipment ?? []) as Item[]).map(({ slotId, ...fields }) =>
      itemChange(items, slotId as string, fields)
    )
    const response = await simulate(origin, path, { ...body, equipment })

    assert.equal(response.status, 200)
    assert.equal(response.body.baseline.skipped, null, `${name} ${JSON.stringify(body)}`)
    assert.equal(response.body.simulated.skipped, null, `${name} ${JSON.stringify(body)}`)

    return response.body as { baseline: { value: number }; simulated: { value: number } }
  }

  // 같은 등급끼리 옮긴 세트는 점수가 같을 수 있어, 옮긴 세트에서 등급을 올린 쪽이 더 높은지로 본다.
  const equipmentSet = await scoresOf('dealer-blade', { equipmentSet: SHADOW_SET.setItemId })
  const epicJacket = await scoresOf('dealer-blade', {
    equipmentSet: SHADOW_SET.setItemId,
    equipment: [{ slotId: 'JACKET', variantId: SHADOW_EPIC_JACKET }]
  })
  assert.ok(epicJacket.simulated.value > equipmentSet.simulated.value)

  await scoresOf('buffer-muse', { equipmentSet: SHADOW_SET.setItemId })
  // 딜러 서약 포인트(865)는 서약 세트 1번 선택지 표에 행이 없어 엔진이 건너뛰므로 버퍼로 확인한다.
  await scoresOf('buffer-muse', { oathSet: FOX_OATH_SET })

  // 버퍼의 본체는 태초라 에픽으로 내리면 점수가 내려간다.
  const lowerBody = await scoresOf('buffer-muse', { oathBody: SHADOW_EPIC_OATH })
  assert.ok(lowerBody.simulated.value < lowerBody.baseline.value)

  // 딜러의 결정은 유니크라 에픽으로 올리면 점수가 오른다.
  const higherCrystal = await scoresOf('dealer-blade', {
    oath: [{ slotNo: 0, variantId: VALKYRIE_EPIC_CRYSTAL }]
  })
  assert.ok(higherCrystal.simulated.value > higherCrystal.baseline.value)

  const weapon = await scoresOf('dealer-blade', { equipment: [{ slotId: 'WEAPON', tune: 3 }] })
  assert.ok(weapon.simulated.value > weapon.baseline.value)
})

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 영겁의 안개 서약을 세트 전용 태초 서약으로 바꾸면 점수를 올리고 반대로 바꾸면 내린다', {
  skip: !REAL_SET_ENGINE && '서약 본체 교체를 반영하는 0.9.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const scoresOf = async (edit: PayloadEdit, oathBody: string) => {
    const { payloads, details, path } = fixture('buffer-muse')
    edit(payloads)
    const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
    const response = await simulate(origin, path, { equipment: [], oathBody })

    assert.equal(response.status, 200)
    assert.equal(response.body.baseline.skipped, null, oathBody)
    assert.equal(response.body.simulated.skipped, null, oathBody)

    return response.body as { baseline: { value: number }; simulated: { value: number } }
  }

  const toSet = await scoresOf(wearingPrimevalMist, SHADOW_PRIMEVAL_OATH)
  assert.ok(toSet.simulated.value > toSet.baseline.value)

  const toMist = await scoresOf(keepPayloads, PRIMEVAL_MIST_OATH)
  assert.ok(toMist.simulated.value < toMist.baseline.value)
})

const REAL_INFERRED_OATH_SET_ENGINE = realEngineSupports({ oathWithoutSetInfo: true })

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 건너뛰지 않는지만 확인한다.
test('실제 엔진은 서약 세트 정보가 없는 캐릭터의 서약 세트와 결정 교체를 건너뛰지 않고 계산한다', {
  skip:
    !REAL_INFERRED_OATH_SET_ENGINE &&
    '서약 세트 정보가 없는 캐릭터의 서약 세트를 만드는 0.15.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const { payloads, details, path } = fixture('buffer-muse')
  oathOf(payloads).setInfo = null
  const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })

  for (const body of [
    { equipment: [], oathSet: FOX_OATH_SET },
    { equipment: [], oath: [{ slotNo: 0, variantId: SHADOW_UNIQUE_CRYSTAL }] }
  ]) {
    const response = await simulate(origin, path, body)

    assert.equal(response.status, 200)
    assert.equal(response.body.baseline.skipped, null, JSON.stringify(body))
    assert.equal(response.body.simulated.skipped, null, JSON.stringify(body))
  }
})

// 무기 상세는 점수 엔진 저장소 테스트 자료에 있는 운영 공개 API 응답에서 엔진과 API가 읽는 칸만 옮긴 값이다.
// 광검 상세에 없는 종류 id는 같은 무기 종류의 착용 장비 응답에서 채웠다.
const weaponItemDetails = JSON.parse(
  readFileSync(new URL('../../test/fixtures/weapon-item-details.json', import.meta.url), 'utf8')
) as Record<string, Item>

const BEFORE_WEAPON_ENGINE = 'dnfscore-native 0.12.0'
const WEAPON_ENGINE = 'dnfscore-native 0.13.0'
// 딜러 원본 무기는 대검 에픽 기본 계열(제2형 - 수식, 방어의 운검), 재련 8이다.
const GREATSWORD_PRIMEVAL = 'f4ebda346ccd4281a9c37de9cb8936a5'
const GREATSWORD_TUNED = 'd0bd701ea42d1e6ee03ae7e4c77faa09'
const GREATSWORD_RELEASE = '91334afd67ca965ff4ed8dab5c4b2352'
const GREATSWORD_STAR = '9f0dde7a9c78384a9c5a80ff41f98e68'
const BEAMSWORD_PRIMEVAL = '74bfcf0bd8b6998fc1e5a896d5a90fd7'
const BEAMSWORD_RELEASE = 'f3302674470356cbaeaf31e46b7067ff'
const BEAMSWORD_PENDING = '1e8147c4dd8b4f726d772fdda7f85417'
const BEAMSWORD_TYPE = {
  itemTypeDetailId: 'bd9c897afd0825ad854f0a81fc8d42ae',
  itemTypeDetail: '광검'
}

// 블레이드는 광검을 낄 수 없고, 같은 귀검사(여)의 베가본드는 낄 수 있다.
const VAGABOND = {
  jobId: '1645c45aabb008c98406b3a16447040d',
  jobGrowId: 'c9b492038ee3ca8d27d7004cf58d59f3'
}

function weaponDetailFields(itemId: string): Item {
  const { itemTypeId, itemType, itemTypeDetailId, itemTypeDetail, itemAvailableLevel } =
    weaponItemDetails[itemId]!

  return { itemTypeId, itemType, itemTypeDetailId, itemTypeDetail, itemAvailableLevel }
}

function wornWeapon(fields: Item): (items: Item[]) => Item[] {
  return (items) => items.map((item) => (item.slotId === 'WEAPON' ? { ...item, ...fields } : item))
}

const wornBeamsword = wornWeapon({
  ...BEAMSWORD_TYPE,
  itemId: BEAMSWORD_PRIMEVAL,
  itemName: '멸룡검 발뭉',
  itemRarity: '태초',
  tune: [{ level: 2, status: [{ name: '최종 데미지 증가', value: '400%' }] }]
})

const wornPendingRelease = wornWeapon({
  ...BEAMSWORD_TYPE,
  itemId: BEAMSWORD_PENDING,
  itemName: '억압 - 구속하는 공작의 차원도',
  itemRarity: '태초',
  weaponRelease: { value: 81, damage: '9.9%', buff: 3600 }
})

async function weaponSimulation(
  t: TestContext,
  edit: (items: Item[]) => Item[],
  fields: Item,
  job: Item = {}
) {
  const { original, payloads, details, path } = fixture('dealer-blade', edit, weaponItemDetails)
  payloads.basic = { ...payloads.basic, ...job }
  const engine = scoring(versionedEngine(WEAPON_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const items = payloads.equipment.equipment as unknown[]
  const response = await simulate(origin, path, {
    equipment: [itemChange(items, 'WEAPON', fields)]
  })
  const weapon = itemOf(items, 'WEAPON')

  return { original, weapon, engine, response }
}

test('무기를 같은 종류의 다른 선택지로 바꾸면 아이템과 종류 칸을 새 상세로 바꾸고 옛 무기 옵션을 빼며, 강화, 재련, 마법부여, 품질과 조율 단계는 유지한다', async (t) => {
  const { original, weapon, engine, response } = await weaponSimulation(
    t,
    wornWeapon({
      tune: [{ level: 2, status: [] }],
      asrahanOption: { options: [] },
      fixedOption: { damage: '1%' }
    }),
    { variantId: GREATSWORD_STAR }
  )

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated.value, 1802)
  const { input } = engine.requests[0]!
  assert.deepEqual(input.simulation, {
    equipment: [
      {
        ...withoutKeys(weapon, ['asrahanOption', 'fixedOption']),
        ...weaponDetailFields(GREATSWORD_STAR),
        itemId: GREATSWORD_STAR,
        itemName: '태초의 별 - 대검',
        itemRarity: '태초',
        amplificationName: null,
        tune: [{ level: 2 }]
      }
    ]
  })
  assert.equal(weapon.refine, 8)
  assert.deepEqual(input.items, {
    ...original.items,
    [GREATSWORD_STAR]: weaponItemDetails[GREATSWORD_STAR]
  })
})

test('무기는 착용한 종류가 아니어도 전직이 낄 수 있는 종류의 선택지로 바꾸고, 종류 칸을 새 상세로 바꾼다', async (t) => {
  const { weapon, engine, response } = await weaponSimulation(
    t,
    wornWeapon({}),
    { variantId: BEAMSWORD_RELEASE },
    VAGABOND
  )

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [
      {
        ...weapon,
        ...weaponDetailFields(BEAMSWORD_RELEASE),
        itemId: BEAMSWORD_RELEASE,
        itemName: '구속하는 공작의 차원도',
        itemRarity: '태초',
        amplificationName: null,
        tune: [{ level: 0 }],
        weaponRelease: { value: 100 }
      }
    ]
  })
})

test('전직 표에 없는 종류를 낀 무기도 전직이 낄 수 있는 종류로 바꿀 수 있다', async (t) => {
  const { engine, response } = await weaponSimulation(t, wornBeamsword, {
    variantId: GREATSWORD_STAR
  })

  assert.equal(response.status, 200)

  const replaced = bySlot(engine.requests[0]!.input.simulation!.equipment).WEAPON!
  assert.deepEqual(
    { itemId: replaced.itemId, itemTypeDetail: replaced.itemTypeDetail },
    { itemId: GREATSWORD_STAR, itemTypeDetail: '대검' }
  )
})

for (const [name, fields, expected] of [
  ['조율을 마친 무기는 조율 0으로 바꾼다', { variantId: GREATSWORD_TUNED }, 0],
  ['함께 보낸 조율은 새 무기로 검증해 넣는다', { variantId: GREATSWORD_PRIMEVAL, tune: 3 }, 3]
] as const) {
  test(`무기 교체: ${name}`, async (t) => {
    const { engine, response } = await weaponSimulation(
      t,
      wornWeapon({ tune: [{ level: 2, status: [] }] }),
      fields
    )

    assert.equal(response.status, 200)
    const replaced = bySlot(engine.requests[0]!.input.simulation!.equipment).WEAPON!
    assert.equal(replaced.itemId, fields.variantId)
    assert.deepEqual(replaced.tune, [{ level: expected }])
  })
}

test('해방 계열로 바꾸면 해방 수치 100의 해방 아이템이 되고, 100 미만을 함께 보내면 "억압 - " 아이템과 그 수치가 된다', async (t) => {
  const full = await weaponSimulation(t, wornBeamsword, { variantId: BEAMSWORD_RELEASE })
  const pending = await weaponSimulation(t, wornBeamsword, {
    variantId: BEAMSWORD_RELEASE,
    release: 81
  })

  assert.equal(full.response.status, 200)
  assert.deepEqual(full.engine.requests[0]!.input.simulation, {
    equipment: [
      {
        ...full.weapon,
        ...weaponDetailFields(BEAMSWORD_RELEASE),
        itemId: BEAMSWORD_RELEASE,
        itemName: '구속하는 공작의 차원도',
        amplificationName: null,
        tune: [{ level: 0 }],
        weaponRelease: { value: 100 }
      }
    ]
  })
  assert.equal(pending.response.status, 200)
  const { input } = pending.engine.requests[0]!
  // 상세의 이름("LV.115 억압 - ...의 형상")이 아니라 엔진 카탈로그의 이름으로 넣는다.
  assert.deepEqual(input.simulation, {
    equipment: [
      {
        ...pending.weapon,
        ...weaponDetailFields(BEAMSWORD_PENDING),
        itemId: BEAMSWORD_PENDING,
        itemName: '억압 - 구속하는 공작의 차원도',
        amplificationName: null,
        tune: [{ level: 0 }],
        weaponRelease: { value: 81 }
      }
    ]
  })
  assert.deepEqual(input.items[BEAMSWORD_PENDING], weaponItemDetails[BEAMSWORD_PENDING])
})

test('해방 계열 무기는 수치만 바꿀 수 있고, 100으로 올리면 해방 아이템이 되며 100 미만끼리는 아이템을 그대로 둔다', async (t) => {
  const full = await weaponSimulation(t, wornPendingRelease, { release: 100 })
  const lower = await weaponSimulation(t, wornPendingRelease, { release: 50 })

  assert.equal(full.response.status, 200)
  assert.deepEqual(full.engine.requests[0]!.input.simulation, {
    equipment: [
      {
        ...full.weapon,
        ...weaponDetailFields(BEAMSWORD_RELEASE),
        itemId: BEAMSWORD_RELEASE,
        itemName: '구속하는 공작의 차원도',
        amplificationName: null,
        tune: [{ level: 0 }],
        weaponRelease: { value: 100 }
      }
    ]
  })
  assert.equal(lower.response.status, 200)
  assert.deepEqual(lower.engine.requests[0]!.input.simulation, {
    equipment: [{ ...lower.weapon, amplificationName: null, weaponRelease: { value: 50 } }]
  })
})

test('착용한 해방 수치와 같은 수치를 보낸 무기는 아이템과 해방 칸을 원본 그대로 둔다', async (t) => {
  const { weapon, engine, response } = await weaponSimulation(t, wornPendingRelease, {
    release: 81
  })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [{ ...weapon, amplificationName: null }]
  })
})

for (const [name, package_, fields, expected] of [
  [
    '0.13.0 전 엔진에 무기 아이템 교체를 보내면 두 점수 모두 null이다',
    BEFORE_WEAPON_ENGINE,
    { variantId: GREATSWORD_STAR },
    null
  ],
  [
    '0.13.0 전 엔진에 해방 수치 변경을 보내면 두 점수 모두 null이다',
    BEFORE_WEAPON_ENGINE,
    { release: 100 },
    null
  ],
  ['0.13.0 전 엔진도 무기 조율만 바꾼 요청은 점수를 낸다', BEFORE_WEAPON_ENGINE, { tune: 1 }, 1802],
  ['0.13.0 엔진은 무기 아이템 교체를 반영한다', WEAPON_ENGINE, { variantId: GREATSWORD_STAR }, 1802]
] as const) {
  test(`엔진 버전: ${name}`, async (t) => {
    const edit = 'release' in fields ? wornPendingRelease : undefined
    const { payloads, details, path } = fixture('dealer-blade', edit, weaponItemDetails)
    const engine = scoring(versionedEngine(package_))
    const origin = await listen(t, { details, ...engine.options })
    const items = payloads.equipment.equipment as unknown[]

    const response = await simulate(origin, path, {
      equipment: [itemChange(items, 'WEAPON', fields)]
    })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated?.value ?? null, expected)
    assert.equal(engine.requests.length, 1)
  })
}

for (const [name, package_, weaponType, expected] of [
  ['0.17.4 엔진은 무기 종류 교체를 반영하지 못한다', 'dnfscore-native 0.17.4', true, false],
  ['0.17.4 엔진도 같은 종류 안의 무기 교체는 반영한다', 'dnfscore-native 0.17.4', false, true],
  ['0.18.0 엔진은 무기 종류 교체를 반영한다', 'dnfscore-native 0.18.0', true, true]
] as const) {
  test(`엔진 버전 검사: ${name}`, () => {
    const features = { ...NO_SIMULATION_FEATURES, weaponTune: true, weaponItem: true, weaponType }

    assert.equal(supportsSimulation(package_, features), expected)
  })
}

for (const [name, package_, variantId, scored] of [
  [
    '0.18.0 전 엔진에 다른 무기 종류로 바꾼 요청을 보내면 두 점수 모두 null이다',
    'dnfscore-native 0.17.4',
    BEAMSWORD_RELEASE,
    false
  ],
  [
    '0.18.0 전 엔진도 같은 종류 안의 무기 교체는 점수를 낸다',
    'dnfscore-native 0.17.4',
    GREATSWORD_STAR,
    true
  ],
  [
    '0.18.0 엔진은 다른 무기 종류로 바꾼 요청도 점수를 낸다',
    'dnfscore-native 0.18.0',
    BEAMSWORD_RELEASE,
    true
  ],
  [
    '0.18.0 엔진은 같은 종류 안의 무기 교체도 점수를 낸다',
    'dnfscore-native 0.18.0',
    GREATSWORD_STAR,
    true
  ]
] as const) {
  test(`엔진 버전: ${name}`, async (t) => {
    const { payloads, details, path } = fixture('dealer-blade', wornWeapon({}), weaponItemDetails)
    payloads.basic = { ...payloads.basic, ...VAGABOND }
    const engine = scoring(versionedEngine(package_))
    const origin = await listen(t, { details, ...engine.options })
    const items = payloads.equipment.equipment as unknown[]

    const response = await simulate(origin, path, {
      equipment: [itemChange(items, 'WEAPON', { variantId })]
    })

    assert.equal(response.status, 200)
    assert.equal(response.body.baseline === null, !scored)
    assert.equal(response.body.simulated?.value ?? null, scored ? 1802 : null)
    assert.equal(engine.requests.length, 1)
  })
}

const invalidWeaponCases: readonly (readonly [string, (items: Item[]) => Item[], Item])[] = [
  [
    '전직이 낄 수 없는 무기 종류의 선택지',
    wornWeapon({}),
    { slotId: 'WEAPON', variantId: BEAMSWORD_RELEASE }
  ],
  [
    '장비 부위의 선택지 id',
    wornWeapon({}),
    { slotId: 'WEAPON', variantId: PURIFICATION_EPIC_JACKET }
  ],
  [
    '해방 계열 무기의 조율',
    wornWeapon({}),
    { slotId: 'WEAPON', variantId: GREATSWORD_RELEASE, tune: 0 }
  ],
  [
    '조율을 마친 무기의 조율',
    wornWeapon({}),
    { slotId: 'WEAPON', variantId: GREATSWORD_TUNED, tune: 1 }
  ],
  ['해방 계열이 아닌 착용 무기의 해방 수치', wornWeapon({}), { slotId: 'WEAPON', release: 50 }],
  [
    '해방 계열이 아닌 선택지의 해방 수치',
    wornPendingRelease,
    { slotId: 'WEAPON', variantId: GREATSWORD_STAR, release: 100 }
  ],
  ['무기가 아닌 부위의 해방 수치', wornPendingRelease, { slotId: 'JACKET', release: 50 }],
  ['100을 넘는 해방 수치', wornPendingRelease, { slotId: 'WEAPON', release: 101 }],
  ['정수가 아닌 해방 수치', wornPendingRelease, { slotId: 'WEAPON', release: 50.5 }]
]

for (const [name, edit, change] of invalidWeaponCases) {
  test(`무기 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture('dealer-blade', edit, weaponItemDetails)
    const engine = scoring(versionedEngine(WEAPON_ENGINE))
    const origin = await listen(t, { details, ...engine.options })
    const items = payloads.equipment.equipment as unknown[]
    const { slotId, ...fields } = change

    const response = await simulate(origin, path, {
      equipment: [itemChange(items, slotId as string, fields)]
    })

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

const withoutWeapon = (items: Item[]) => items.filter((item) => item.slotId !== 'WEAPON')
const bareChange = { slotId: 'WEAPON', reinforce: 0, amplified: false, enchantId: null }

// addedWeaponSimulation이 이 값을 실험실의 딜러 무기 선택지 id로 바꿔 보낸다.
const WEAPON_LAB_ENCHANT = 'WEAPON:dealer'

async function addedWeaponSimulation(
  t: TestContext,
  fields: Item,
  { package_ = ADDED_SLOT_ENGINE, job = {} }: { package_?: string; job?: Item } = {}
) {
  const { payloads, details, path } = fixture('dealer-blade', withoutWeapon, weaponItemDetails)
  payloads.basic = { ...payloads.basic, ...job }
  const engine = scoring(versionedEngine(package_))
  const origin = await listen(t, { details, ...engine.options })
  const change: Item = { ...bareChange, ...fields }

  if (change.enchantId === WEAPON_LAB_ENCHANT) {
    change.enchantId = await labEnchantId(origin, 'WEAPON', 'dealer')
  }

  const response = await simulate(origin, path, { equipment: [change] })

  return { engine, response }
}

test('무기를 끼지 않은 캐릭터는 직업이 낄 수 있는 종류의 선택지로 최상급 무기를 더하고, 강화, 마법부여를 고르지 않으면 싣지 않는다', async (t) => {
  const { engine, response } = await addedWeaponSimulation(t, {
    variantId: GREATSWORD_STAR,
    tune: 2
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated.value, 1802)
  const { input } = engine.requests[0]!
  assert.deepEqual(input.simulation, {
    equipment: [
      {
        slotId: 'WEAPON',
        ...weaponDetailFields(GREATSWORD_STAR),
        itemId: GREATSWORD_STAR,
        itemName: '태초의 별 - 대검',
        itemRarity: '태초',
        itemGradeName: '최상급',
        tune: [{ level: 2 }]
      }
    ]
  })
  assert.deepEqual(input.items[GREATSWORD_STAR], weaponItemDetails[GREATSWORD_STAR])
})

test('무기를 끼지 않은 캐릭터에 해방 계열을 더하면 해방 수치 100의 해방 아이템이 되고 조율은 0이다', async (t) => {
  const { engine, response } = await addedWeaponSimulation(
    t,
    { variantId: BEAMSWORD_RELEASE },
    { job: VAGABOND }
  )

  assert.equal(response.status, 200)
  const added = bySlot(engine.requests[0]!.input.simulation!.equipment).WEAPON!
  assert.equal(added.itemId, BEAMSWORD_RELEASE)
  assert.deepEqual(added.tune, [{ level: 0 }])
  assert.deepEqual(added.weaponRelease, { value: 100 })
})

test('0.16.0 전 엔진에 무기를 더한 요청을 보내면 두 점수 모두 null이다', async (t) => {
  const { engine, response } = await addedWeaponSimulation(
    t,
    { variantId: GREATSWORD_STAR },
    { package_: WEAPON_ENGINE }
  )

  assert.deepEqual(scoresOf(response), { status: 200, body: { baseline: null, simulated: null } })
  assert.equal(engine.requests.length, 1)
})

test('무기를 끼지 않은 캐릭터에 더한 무기에는 강화, 증폭, 마법부여를 함께 실을 수 있다', async (t) => {
  const { engine, response } = await addedWeaponSimulation(t, {
    variantId: GREATSWORD_STAR,
    reinforce: 10,
    amplified: true,
    enchantId: WEAPON_LAB_ENCHANT
  })

  assert.equal(response.status, 200)
  const added = bySlot(engine.requests.at(-1)!.input.simulation!.equipment).WEAPON!
  assert.deepEqual(
    {
      itemId: added.itemId,
      itemGradeName: added.itemGradeName,
      reinforce: added.reinforce,
      amplificationName: added.amplificationName,
      enchant: added.enchant
    },
    {
      itemId: GREATSWORD_STAR,
      itemGradeName: '최상급',
      reinforce: 10,
      amplificationName: '차원의 힘',
      enchant: { status: [{ name: '모든 속성 강화', value: 15 }] }
    }
  )
})

const invalidAddedWeaponCases: readonly (readonly [string, Item])[] = [
  ['직업이 낄 수 없는 무기 종류의 선택지', { variantId: BEAMSWORD_RELEASE }],
  ['선택지 없는 조율', { tune: 1 }],
  ['선택지 없는 해방 수치', { release: 100 }],
  ['최대 단계를 넘는 조율', { variantId: GREATSWORD_STAR, tune: 4 }],
  ['해방 계열이 아닌 선택지의 해방 수치', { variantId: GREATSWORD_STAR, release: 100 }],
  ['선택지 없는 강화', { reinforce: 10 }],
  ['선택지 없는 마법부여', { enchantId: WEAPON_LAB_ENCHANT }]
]

for (const [name, fields] of invalidAddedWeaponCases) {
  test(`무기를 끼지 않은 캐릭터에 무기를 더하는 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { engine, response } = await addedWeaponSimulation(t, fields)

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

test('비어 있는 장비 부위는 주 세트의 선택지로 최상급 장비를 더하고, 강화, 마법부여를 고르지 않으면 싣지 않는다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).filter(
    ({ slotId }) => slotId !== 'JACKET'
  )
  const engine = scoring(versionedEngine(ADDED_SLOT_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [{ ...bareChange, slotId: 'JACKET', variantId: PURIFICATION_EPIC_JACKET }]
  })

  assert.equal(response.status, 200)
  const added = bySlot(engine.requests[0]!.input.simulation!.equipment).JACKET!
  const detail = equipmentItemDetails[PURIFICATION_EPIC_JACKET]!
  assert.deepEqual(
    {
      slotId: added.slotId,
      itemId: added.itemId,
      itemAvailableLevel: added.itemAvailableLevel,
      itemGradeName: added.itemGradeName,
      setItemId: added.setItemId,
      reinforce: added.reinforce,
      enchant: added.enchant
    },
    {
      slotId: 'JACKET',
      itemId: PURIFICATION_EPIC_JACKET,
      itemAvailableLevel: detail.itemAvailableLevel,
      itemGradeName: '최상급',
      setItemId: detail.setItemId,
      reinforce: undefined,
      enchant: undefined
    }
  )
})

test('0.16.0 전 엔진에 비어 있는 장비 부위를 더한 요청을 보내면 두 점수 모두 null이다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).filter(
    ({ slotId }) => slotId !== 'JACKET'
  )
  const engine = scoring(versionedEngine('dnfscore-native 0.15.0'))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [{ ...bareChange, slotId: 'JACKET', variantId: PURIFICATION_EPIC_JACKET }]
  })

  assert.deepEqual(scoresOf(response), { status: 200, body: { baseline: null, simulated: null } })
})

test('비어 있는 장비 부위에 더한 장비에는 강화, 증폭, 마법부여를 함께 실을 수 있다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).filter(
    ({ slotId }) => slotId !== 'JACKET'
  )
  const engine = scoring(versionedEngine(ADDED_SLOT_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const enchantId = await labEnchantId(origin, 'JACKET', 'dealer')

  const response = await simulate(origin, path, {
    equipment: [
      {
        ...bareChange,
        slotId: 'JACKET',
        reinforce: 10,
        amplified: true,
        enchantId,
        variantId: PURIFICATION_EPIC_JACKET
      }
    ]
  })

  assert.equal(response.status, 200)
  const added = bySlot(engine.requests.at(-1)!.input.simulation!.equipment).JACKET!
  assert.deepEqual(
    {
      itemId: added.itemId,
      itemGradeName: added.itemGradeName,
      reinforce: added.reinforce,
      amplificationName: added.amplificationName,
      enchant: added.enchant
    },
    {
      itemId: PURIFICATION_EPIC_JACKET,
      itemGradeName: '최상급',
      reinforce: 10,
      amplificationName: '차원의 힘',
      enchant: DEALER_JACKET_ENCHANT
    }
  )
})

test('장비를 더하지 않는 빈 부위에 강화나 마법부여만 보내면 엔진을 부르지 않고 거절한다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade', undefined, equipmentItemDetails)
  payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).filter(
    ({ slotId }) => slotId !== 'JACKET'
  )
  const engine = scoring(versionedEngine(ADDED_SLOT_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const enchantId = await labEnchantId(origin, 'JACKET', 'dealer')

  const response = await simulate(origin, path, {
    equipment: [{ ...bareChange, slotId: 'JACKET', reinforce: 10, enchantId }]
  })

  assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
  assert.equal(engine.requests.length, 0)
})

const REAL_WEAPON_ENGINE = realEngineSupports({ weaponTune: true, weaponItem: true })

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 딜러의 에픽 무기를 같은 종류의 태초 무기로 바꾼 요청을 건너뛰지 않고 점수를 올린다', {
  skip: !REAL_WEAPON_ENGINE && '무기 아이템 교체를 반영하는 0.13.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const { details, path, payloads } = fixture('dealer-blade', undefined, weaponItemDetails)
  const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
  const items = payloads.equipment.equipment as unknown[]

  for (const fields of [
    { variantId: GREATSWORD_STAR },
    { variantId: GREATSWORD_PRIMEVAL, tune: 3 },
    { variantId: GREATSWORD_TUNED }
  ]) {
    const response = await simulate(origin, path, {
      equipment: [itemChange(items, 'WEAPON', fields)]
    })

    assert.equal(response.status, 200)
    assert.equal(response.body.baseline.skipped, null, JSON.stringify(fields))
    assert.equal(response.body.simulated.skipped, null, JSON.stringify(fields))
    assert.ok(response.body.simulated.value > response.body.baseline.value, JSON.stringify(fields))
  }
})

test('착용한 서약 세트를 다시 고르면 다른 세트의 본체와 광휘 결정만 그 세트의 같은 등급으로 옮기고 세트 칸은 넣지 않는다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse')
  const section = payloads.oath.oath as Item
  const foxBody = oathItem('15a42c9cfd0709f609b22bb590f0a1e8', '강림한 여우 서약', '태초')
  section.info = { ...(section.info as Item), ...foxBody }
  section.crystal = crystalsOf(payloads).map((crystal) =>
    crystal.slotNo === 2
      ? { ...crystal, ...oathItem(FOX_EPIC_CRYSTAL, '여우 : 완전한 광휘 결정', '에픽') }
      : crystal
  )
  const crystals = crystalsOf(payloads)
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], oathSet: 16201 })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [],
    oath: {
      info: {
        ...(section.info as Item),
        ...oathItem('72adf78e645d9a821b9adcc98ef00044', '태초의 어둠 속 그림자 서약', '태초'),
        setPoint: 655
      },
      crystal: [
        {
          ...crystals[2],
          ...oathItem(SHADOW_EPIC_CRYSTAL, '그림자 : 완전한 광휘 결정', '에픽'),
          tune: { level: 3, setPoint: 195 }
        }
      ]
    }
  })
})

test('세트가 섞인 캐릭터가 주 세트를 고르면 다른 세트를 낀 부위만 주 세트의 같은 등급으로 옮긴다', async (t) => {
  // 원본 상의(칠흑의 정화 레전더리, 조율 2단계)를 그림자 세트 레전더리로 바꿔 세트를 섞는다.
  const { original, details, path } = fixture(
    'dealer-blade',
    (entries) =>
      entries.map((entry) =>
        entry.slotId === 'JACKET'
          ? {
              ...entry,
              ...SHADOW_SET,
              itemId: 'c28adff4d999079e03626b5b04f0a7cc',
              itemName: '어두운 그림자를 입은 죽음 상의'
            }
          : entry
      ),
    equipmentItemDetails
  )
  const engine = scoring(versionedEngine(SET_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipmentSet: PURIFICATION_SET.setItemId,
    equipment: []
  })

  assert.equal(response.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation, {
    equipment: [itemOf(original.equipment.equipment as unknown[], 'JACKET')]
  })
})

const UPGRADE_ENGINE = 'dnfscore-native 0.10.0'
// 버퍼 원본 진의는 1~8단계의 첫 선택지이고, 딜러는 진의가 없다.
const BUFFER_UPGRADE = [
  '강인한 통찰',
  '포용의 권능',
  '심연의 고동',
  '신념의 대가',
  '이어진 걸음',
  '영원의 궤적',
  '만물의 흐름',
  '순례자의 길'
].map((option, index) => ({ step: index + 1, option }))
const NINTH_STEP = { step: 9, option: '진리 도달' }

for (const [name, upgrade] of [
  ['9단계로 올리면', [...BUFFER_UPGRADE, NINTH_STEP]],
  ['3단계로 내리면', BUFFER_UPGRADE.slice(0, 3)],
  ['1단계 선택지만 바꾸면', [{ step: 1, option: '고요한 호흡' }, ...BUFFER_UPGRADE.slice(1)]],
  ['진의를 모두 비우면', []]
] as const) {
  test(`묵언의 진의를 ${name} 바꾼 뒤의 진의 전체를 엔진에 넣는다`, async (t) => {
    const { details, path } = fixture('buffer-muse')
    const engine = scoring(versionedEngine(UPGRADE_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], oathUpgrade: upgrade })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated.value, 1802)
    assert.deepEqual(engine.requests[0]!.input.simulation, {
      equipment: [],
      oath: { upgrade }
    })
  })
}

for (const [name, fixtureName, upgrade] of [
  ['버퍼가 원본과 같은 진의를 보내면', 'buffer-muse', BUFFER_UPGRADE],
  ['진의가 없는 딜러가 빈 진의를 보내면', 'dealer-blade', []]
] as const) {
  test(`묵언의 진의: ${name} 시뮬레이션 입력 없이 원본만 계산한다`, async (t) => {
    const { details, path } = fixture(fixtureName)
    const engine = scoring(versionedEngine(UPGRADE_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], oathUpgrade: upgrade })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated.value, 1741)
    assert.equal(engine.requests.length, 1)
    assert.equal(engine.requests[0]!.input.simulation, undefined)
  })
}

test('묵언의 진의는 서약 세트 전환과 함께 보낼 수 있다', async (t) => {
  const { details, path } = fixture('buffer-muse')
  const engine = scoring(versionedEngine(UPGRADE_ENGINE))
  const origin = await listen(t, { details, ...engine.options })
  const upgrade = BUFFER_UPGRADE.slice(0, 4)

  const response = await simulate(origin, path, {
    equipment: [],
    oathSet: FOX_OATH_SET,
    oathUpgrade: upgrade
  })

  assert.equal(response.status, 200)
  const oath = engine.requests[0]!.input.simulation!.oath!
  assert.deepEqual(oath.set, { setId: FOX_OATH_SET })
  assert.equal(oath.info?.itemName, '강림한 여우 서약')
  assert.deepEqual(oath.upgrade, upgrade)
})

for (const [name, package_, expected] of [
  ['0.10.0 전 엔진에 진의 변경을 보내면 두 점수 모두 null이다', SET_ENGINE, null],
  ['0.10.0 엔진은 진의 변경을 반영한다', UPGRADE_ENGINE, 1802]
] as const) {
  test(`엔진 버전: ${name}`, async (t) => {
    const { details, path } = fixture('buffer-muse')
    const engine = scoring(versionedEngine(package_))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, {
      equipment: [],
      oathUpgrade: BUFFER_UPGRADE.slice(0, 3)
    })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated?.value ?? null, expected)
    assert.equal(engine.requests.length, 1)
  })
}

const tenSteps = [...BUFFER_UPGRADE, NINTH_STEP, { step: 10, option: '진리 도달' }]
const invalidUpgradeCases: readonly (readonly [string, unknown, PayloadEdit])[] = [
  [
    '중간 단계가 빈 진의',
    [
      { step: 1, option: '강인한 통찰' },
      { step: 3, option: '심연의 고동' }
    ],
    keepPayloads
  ],
  ['9단계를 넘는 진의', tenSteps, keepPayloads],
  ['다른 단계의 선택지', [{ step: 1, option: '포용의 권능' }], keepPayloads],
  ['모르는 선택지', [{ step: 1, option: '없는 선택지' }], keepPayloads],
  ['정수가 아닌 단계', [{ step: '1', option: '강인한 통찰' }], keepPayloads],
  ['모르는 칸', [{ step: 1, option: '강인한 통찰', status: [] }], keepPayloads],
  ['배열이 아닌 진의', { step: 1, option: '강인한 통찰' }, keepPayloads],
  [
    '서약이 없는 캐릭터',
    BUFFER_UPGRADE.slice(0, 3),
    (payloads) => {
      payloads.oath = { ...payloads.oath, oath: null }
    }
  ],
  [
    '서약 본체가 없는 캐릭터',
    BUFFER_UPGRADE.slice(0, 3),
    (payloads) => {
      const section = payloads.oath.oath as Item
      payloads.oath = { ...payloads.oath, oath: { ...section, info: null } }
    }
  ]
]

for (const [name, oathUpgrade, edit] of invalidUpgradeCases) {
  test(`묵언의 진의 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture('buffer-muse')
    edit(payloads)
    const engine = scoring(versionedEngine(UPGRADE_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], oathUpgrade })

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

const REAL_UPGRADE_ENGINE = realEngineSupports({ oathUpgrade: true })
// 1~4단계 첫 선택지는 최종 데미지(딜러)와 버프력(버퍼)을 올린다.
const DAMAGE_UPGRADE = BUFFER_UPGRADE.slice(0, 4)

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 묵언의 진의 단계를 올리면 점수를 올리고 내리면 내린다', {
  skip: !REAL_UPGRADE_ENGINE && '묵언의 진의 변경을 반영하는 0.10.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const scoresOf = async (name: FixtureName, oathUpgrade: unknown[]) => {
    const { details, path } = fixture(name)
    const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
    const response = await simulate(origin, path, { equipment: [], oathUpgrade })

    assert.equal(response.status, 200)
    assert.equal(response.body.baseline.skipped, null, name)
    assert.equal(response.body.simulated.skipped, null, name)

    return response.body as { baseline: { value: number }; simulated: { value: number } }
  }

  const dealerRaised = await scoresOf('dealer-blade', DAMAGE_UPGRADE)
  assert.ok(dealerRaised.simulated.value > dealerRaised.baseline.value)

  const bufferRaised = await scoresOf('buffer-muse', [...BUFFER_UPGRADE, NINTH_STEP])
  assert.ok(bufferRaised.simulated.value > bufferRaised.baseline.value)

  const bufferLowered = await scoresOf('buffer-muse', DAMAGE_UPGRADE)
  assert.ok(bufferLowered.simulated.value < bufferLowered.baseline.value)
})

const BUFF_LEVEL_ENGINE = 'dnfscore-native 0.11.0'
const AVATAR_ENGINE = 'dnfscore-native 0.12.0'
const SWITCHING_EQUIPMENT_ENGINE = 'dnfscore-native 0.14.0'
// 엠블렘 Neople 상세 가운데 엔진이 읽는 명성, 스탯 칸만 운영 공개 API 응답에서 옮긴 값이다.
// 딜러 블레이드, 버퍼 뮤즈, 남성 크루세이더 버퍼 두 갈래의 끝 스펙 엠블렘이다.
const emblemDetails = JSON.parse(
  readFileSync(new URL('../../test/fixtures/avatar-emblem-details.json', import.meta.url), 'utf8')
) as Record<string, Item>
// 끝 스펙 표의 값이다. 표를 다시 생성해 값이 바뀌면 함께 고친다.
const BLADE_PLATINUM = '플래티넘 엠블렘[빈티지]'
const BLADE_GREEN = '찬란한 녹색빛 엠블렘[물리크리티컬]'
const BLADE_RED = '찬란한 붉은빛 엠블렘[힘]'
const SPIRIT_RED = {
  itemId: 'cf59f2a61cd81b2cdf2a929f4c4c6e13',
  itemName: '찬란한 붉은빛 엠블렘[정신력]',
  itemRarity: '유니크'
}
const VITALITY_RED = '찬란한 붉은빛 엠블렘[체력]'
const CRUSADER_PLATINUM = '플래티넘 엠블렘[수호의 은총]'
const MALE_CRUSADER_JOB = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6',
  jobName: '프리스트(남)',
  jobGrowName: '眞 크루세이더'
}
const BLUE_SPEED = {
  itemId: '28dc69272fa7ee91bfdc62cf53f2c3d1',
  itemName: '찬란한 푸른빛 엠블렘[이동속도]'
}
const PRESET_PARTS = [
  'HEADGEAR',
  'HAIR',
  'FACE',
  'BREAST',
  'JACKET',
  'PANTS',
  'WAIST',
  'SHOES',
  'WEAPON'
]

function avatarOf(sections: Pick<CharacterPayloads, 'avatar'>): Item[] {
  return sections.avatar.avatar as Item[]
}

function emblemNames(item: Item): unknown[] {
  return (item.emblems as Item[]).map(({ slotNo, slotColor, itemName }) => [
    slotNo,
    slotColor,
    itemName
  ])
}

function skinEmblems(emblem: Item): Item[] {
  return [1, 2].map((slotNo) => ({ slotNo, slotColor: '다색', ...emblem }))
}

// 남성 크루세이더 버퍼 fixture가 없어 뮤즈 fixture의 직업과 증폭만 바꾼 합성 데이터다.
function asMaleCrusaderBuffer(payloads: CharacterPayloads, amplified: string | null): void {
  const amplificationName = amplified === null ? null : `차원의 ${amplified}`

  payloads.basic = { ...payloads.basic, ...MALE_CRUSADER_JOB }
  payloads.equipment.equipment = (payloads.equipment.equipment as Item[]).map((item) => {
    if (item.slotId === 'TITLE') {
      return item
    }

    return { ...item, amplificationName }
  })
}

function buffSkillInfo(payloads: CharacterPayloads): Item {
  return ((payloads.buff_equipment.skill as Item).buff as Item).skillInfo as Item
}

// 딜러 블레이드는 트레이스를 10레벨 배워 버프 강화 레벨이 15이고, 버퍼 뮤즈는 러블리 템포가 32레벨이다.
for (const [name, fixtureName, buffLevel] of [
  ['딜러가 배운 레벨보다 10 높은 레벨을 고르면', 'dealer-blade', 20],
  ['딜러가 배운 레벨을 고르면', 'dealer-blade', 10],
  ['버퍼가 10레벨을 고르면', 'buffer-muse', 10],
  ['버퍼가 33레벨을 고르면', 'buffer-muse', 33]
] as const) {
  test(`버프 강화 스킬 레벨: ${name} 그 절대 레벨을 엔진에 넣는다`, async (t) => {
    const { details, path } = fixture(fixtureName)
    const engine = scoring(versionedEngine(BUFF_LEVEL_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], buffLevel })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated.value, 1802)
    assert.deepEqual(engine.requests[0]!.input.simulation, {
      equipment: [],
      buff: { level: buffLevel }
    })
  })
}

for (const [name, fixtureName, buffLevel, edit] of [
  ['딜러가 지금 레벨을 보내면', 'dealer-blade', 15, keepPayloads],
  [
    '버퍼가 범위 밖인 지금 레벨을 보내면',
    'buffer-muse',
    34,
    (payloads: CharacterPayloads) => {
      const option = buffSkillInfo(payloads).option as Item
      option.level = 34
    }
  ]
] as const) {
  test(`버프 강화 스킬 레벨: ${name} 시뮬레이션 입력 없이 원본만 계산한다`, async (t) => {
    const { payloads, details, path } = fixture(fixtureName)
    edit(payloads)
    const engine = scoring(versionedEngine(BUFF_LEVEL_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], buffLevel })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated.value, 1741)
    assert.equal(engine.requests.length, 1)
    assert.equal(engine.requests[0]!.input.simulation, undefined)
  })
}

const invalidBuffLevelCases: readonly (readonly [string, FixtureName, unknown, PayloadEdit])[] = [
  ['딜러가 배운 레벨보다 낮은 레벨', 'dealer-blade', 9, keepPayloads],
  ['딜러가 배운 레벨보다 11 높은 레벨', 'dealer-blade', 21, keepPayloads],
  ['버퍼의 10레벨 아래', 'buffer-muse', 9, keepPayloads],
  ['버퍼의 33레벨 위이고 지금 레벨이 아닌 레벨', 'buffer-muse', 34, keepPayloads],
  ['정수가 아닌 레벨', 'dealer-blade', 15.5, keepPayloads],
  ['문자열 레벨', 'dealer-blade', '16', keepPayloads],
  [
    '버프 강화에 주 버프가 아닌 스킬을 등록한 버퍼',
    'buffer-muse',
    20,
    (payloads) => {
      buffSkillInfo(payloads).name = '센세이션'
    }
  ],
  [
    '버프 강화 스킬 레벨이 없는 캐릭터',
    'dealer-blade',
    16,
    (payloads) => {
      delete buffSkillInfo(payloads).option
    }
  ],
  [
    '버프 강화 스킬을 배우지 않은 딜러',
    'dealer-blade',
    16,
    (payloads) => {
      buffSkillInfo(payloads).skillId = 'not-learned'
    }
  ]
]

for (const [name, fixtureName, buffLevel, edit] of invalidBuffLevelCases) {
  test(`버프 강화 스킬 레벨 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture(fixtureName)
    edit(payloads)
    const engine = scoring(versionedEngine(BUFF_LEVEL_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], buffLevel })

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

// 딜러 블레이드의 버프 강화 장비는 모두 짙편린이 아니라 지금 등록한 수가 0이다.
for (const [name, body, buff] of [
  ['12부위를 고르면', { switchingEquipment: 12 }, { switchingEquipment: 12 }],
  [
    '버프 강화 레벨과 함께 고르면',
    { buffLevel: 18, switchingEquipment: 3 },
    { level: 18, switchingEquipment: 3 }
  ]
] as const) {
  test(`짙편린 등록 수: 딜러가 ${name} 엔진의 버프 칸에 넣는다`, async (t) => {
    const { details, path } = fixture('dealer-blade')
    const engine = scoring(versionedEngine(SWITCHING_EQUIPMENT_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], ...body })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated.value, 1802)
    assert.deepEqual(engine.requests[0]!.input.simulation, { equipment: [], buff })
  })
}

test('짙편린 등록 수: 딜러가 지금 등록한 수를 보내면 시뮬레이션 입력 없이 원본만 계산한다', async (t) => {
  const { payloads, details, path } = fixture('dealer-blade')
  const registered = (payloads.buff_equipment.skill as Item).buff as Item
  const items = registered.equipment as Item[]
  items[0] = { ...items[0], itemName: '짙은 심연의 편린 블레이드S : 트레이스' }
  items[9] = { ...items[9], itemName: '짙은 뒤틀린 심연의 완장 : 트레이스' }
  const engine = scoring(versionedEngine(SWITCHING_EQUIPMENT_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], switchingEquipment: 2 })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated.value, 1741)
  assert.equal(engine.requests.length, 1)
  assert.equal(engine.requests[0]!.input.simulation, undefined)
})

const invalidSwitchingEquipmentCases: readonly (readonly [
  string,
  FixtureName,
  unknown,
  PayloadEdit
])[] = [
  ['음수', 'dealer-blade', -1, keepPayloads],
  ['12부위보다 많은 수', 'dealer-blade', 13, keepPayloads],
  ['정수가 아닌 수', 'dealer-blade', 1.5, keepPayloads],
  ['문자열 수', 'dealer-blade', '3', keepPayloads],
  ['버퍼', 'buffer-muse', 0, keepPayloads],
  [
    '버프 강화 스킬을 배우지 않은 딜러',
    'dealer-blade',
    3,
    (payloads) => {
      buffSkillInfo(payloads).skillId = 'not-learned'
    }
  ]
]

for (const [name, fixtureName, switchingEquipment, edit] of invalidSwitchingEquipmentCases) {
  test(`짙편린 등록 수 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture(fixtureName)
    edit(payloads)
    const engine = scoring(versionedEngine(SWITCHING_EQUIPMENT_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], switchingEquipment })

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

test('끝 스펙은 커먼 9부위를 레어로 바꿔 소켓을 새로 짜고, 소켓 없는 피부에 엠블렘만 넣으며 나머지 칸은 원본대로 둔다', async (t) => {
  const { original, payloads, details, path } = fixture('dealer-blade', undefined, emblemDetails)
  const before = structuredClone(payloads)
  const engine = scoring(versionedEngine(AVATAR_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], avatarPreset: 'best' })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated.value, 1802)
  const { input } = engine.requests[0]!
  const simulated = bySlot(input.simulation!.avatar!)
  assert.deepEqual(Object.keys(simulated).sort(), [...PRESET_PARTS, 'AURORA', 'SKIN'].sort())
  for (const slotId of PRESET_PARTS) {
    const worn = itemOf(avatarOf(original), slotId)
    const part = simulated[slotId]!
    assert.equal(part.itemRarity, '레어', slotId)
    assert.deepEqual(
      withoutKeys(part, ['itemRarity', 'optionAbility', 'emblems']),
      withoutKeys(worn, ['itemRarity', 'optionAbility', 'emblems']),
      slotId
    )
  }
  assert.equal(simulated.JACKET!.optionAbility, '빈티지 스킬Lv +1')
  assert.deepEqual(emblemNames(simulated.JACKET!), [
    [1, '플래티넘', BLADE_PLATINUM],
    [2, '녹색빛', BLADE_GREEN],
    [3, '녹색빛', BLADE_GREEN]
  ])
  assert.deepEqual(emblemNames(simulated.HEADGEAR!), [
    [1, '붉은빛', BLADE_RED],
    [2, '붉은빛', BLADE_RED]
  ])
  assert.deepEqual(emblemNames(simulated.AURORA!), [
    [1, '다색', BLADE_RED],
    [2, '다색', BLADE_RED]
  ])
  assert.deepEqual(
    withoutKeys(simulated.AURORA!, ['emblems']),
    withoutKeys(itemOf(avatarOf(original), 'AURORA'), ['emblems'])
  )
  // 원본 피부는 emblems가 null인 소켓 없는 커먼 피부다.
  const wornSkin = itemOf(avatarOf(original), 'SKIN')
  const skinEmblemNames = emblemNames(simulated.SKIN!)
  const skinFields = withoutKeys(simulated.SKIN!, ['emblems'])
  const wornSkinFields = withoutKeys(wornSkin, ['emblems'])
  assert.equal(wornSkin.emblems, null)
  assert.deepEqual(skinEmblemNames, [
    [1, '다색', BLADE_RED],
    [2, '다색', BLADE_RED]
  ])
  assert.deepEqual(skinFields, wornSkinFields)
  // 원본은 끝 스펙 엠블렘을 하나도 끼지 않아 넣은 엠블렘의 상세가 모두 새로 받은 값이다.
  const emblems = input.simulation!.avatar!.flatMap((part) => part.emblems as Item[])
  for (const { itemId } of emblems) {
    assert.deepEqual(
      input.items[itemId as string],
      emblemDetails[itemId as string],
      itemId as string
    )
  }
  assert.deepEqual(payloads, before)
})

test('끝 스펙은 이미 찬란한 엠블렘을 낀 피부와 같은 부위를 넣지 않고 다른 엠블렘만 바꾸며 그 엠블렘의 상세를 items에 더한다', async (t) => {
  const { original, details, path } = fixture('buffer-muse', undefined, emblemDetails)
  const engine = scoring(versionedEngine(AVATAR_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], avatarPreset: 'best' })

  assert.equal(response.status, 200)
  const { input } = engine.requests[0]!
  const wornSkin = itemOf(avatarOf(original), 'SKIN')
  const wornSkinEmblems = emblemNames(wornSkin)
  assert.deepEqual(wornSkinEmblems, [
    [1, '다색', SPIRIT_RED.itemName],
    [2, '다색', SPIRIT_RED.itemName]
  ])
  const blue = [
    [1, '푸른빛', BLUE_SPEED.itemName],
    [2, '푸른빛', BLUE_SPEED.itemName]
  ]
  assert.deepEqual(input.simulation!.avatar!.map(({ slotId }) => slotId).sort(), ['SHOES', 'WAIST'])
  for (const part of input.simulation!.avatar!) {
    const worn = itemOf(avatarOf(original), part.slotId as string)
    assert.deepEqual(emblemNames(part), blue)
    assert.deepEqual(withoutKeys(part, ['emblems']), withoutKeys(worn, ['emblems']))
  }
  assert.deepEqual(input.items[BLUE_SPEED.itemId], emblemDetails[BLUE_SPEED.itemId])
})

test('모든 부위가 이미 끝 스펙이면 시뮬레이션 입력 없이 원본만 계산한다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse', undefined, emblemDetails)
  for (const part of avatarOf(payloads)) {
    if (part.slotId === 'SHOES' || part.slotId === 'WAIST') {
      part.emblems = [1, 2].map((slotNo) => ({
        slotNo,
        slotColor: '푸른빛',
        ...BLUE_SPEED,
        itemRarity: '유니크'
      }))
    }
  }
  const engine = scoring(versionedEngine(AVATAR_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], avatarPreset: 'best' })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated.value, 1741)
  assert.equal(engine.requests.length, 1)
  assert.equal(engine.requests[0]!.input.simulation, undefined)
})

test('끼지 않은 무기와 피부는 끝 스펙 항목을 새로 더하고, 바꾼 플래티넘은 원본 플래티넘의 상세도 넣는다', async (t) => {
  const wornPlatinum = {
    itemId: 'f0000000000000000000000000000001',
    itemName: '플래티넘 엠블렘[퍼페티어]'
  }
  const platinumDetail = {
    ...wornPlatinum,
    itemRarity: '레전더리',
    itemStatus: [{ name: '정신력', value: 8 }]
  }
  const { payloads, details, path } = fixture('buffer-muse', undefined, {
    ...emblemDetails,
    [wornPlatinum.itemId]: platinumDetail
  })
  payloads.avatar.avatar = avatarOf(payloads).flatMap((part) => {
    if (part.slotId === 'WEAPON' || part.slotId === 'SKIN') {
      return []
    }

    if (part.slotId !== 'JACKET') {
      return [part]
    }

    const [platinum, ...rest] = part.emblems as Item[]

    return [{ ...part, emblems: [{ ...platinum, ...wornPlatinum }, ...rest] }]
  })
  const engine = scoring(versionedEngine(AVATAR_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], avatarPreset: 'best' })

  assert.equal(response.status, 200)
  const { input } = engine.requests[0]!
  const simulated = bySlot(input.simulation!.avatar!)
  const spiritEmblems = skinEmblems(SPIRIT_RED)
  assert.deepEqual(simulated.WEAPON, {
    slotId: 'WEAPON',
    slotName: '무기 아바타',
    itemName: '레어 무기 클론 아바타[75Lv]',
    itemRarity: '레어',
    optionAbility: '정신력 55 증가',
    emblems: spiritEmblems
  })
  assert.deepEqual(simulated.SKIN, {
    slotId: 'SKIN',
    slotName: '스킨 아바타',
    itemName: '백옥 피부',
    itemRarity: '커먼',
    emblems: spiritEmblems
  })
  assert.equal((simulated.JACKET!.emblems as Item[])[0]!.itemName, '플래티넘 엠블렘[센세이션]')
  assert.deepEqual(input.items[wornPlatinum.itemId], platinumDetail)
  for (const itemId of ['279782ac7c319218fb7d4de89a54f7af', 'cf59f2a61cd81b2cdf2a929f4c4c6e13']) {
    assert.notEqual(input.items[itemId], undefined, itemId)
  }
})

test('끝 스펙과 오라 교체를 함께 보내면 오라 아이템은 교체 칸이, 오라 엠블렘은 끝 스펙이 정한다', async (t) => {
  const { original, details, path } = fixture('dealer-blade', undefined, {
    ...slotItemDetails,
    ...emblemDetails
  })
  const engine = scoring(versionedEngine(AVATAR_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulateSlotItems(origin, path, {
    equipment: [],
    aura: AURA_ID,
    avatarPreset: 'best'
  })

  assert.equal(response.status, 200)
  const aura = bySlot(engine.requests[0]!.input.simulation!.avatar!).AURORA!
  assert.deepEqual(withoutKeys(aura, ['emblems']), {
    ...withoutKeys(itemOf(avatarOf(original), 'AURORA'), ['emblems']),
    ...AURA_ITEM,
    clone: { itemId: null, itemName: null }
  })
  assert.deepEqual(emblemNames(aura), [
    [1, '다색', BLADE_RED],
    [2, '다색', BLADE_RED]
  ])
})

test('버프 강화 스킬 레벨과 끝 스펙은 장비 변경과 함께 보낼 수 있다', async (t) => {
  const { details, path } = fixture('dealer-blade', undefined, emblemDetails)
  const engine = scoring(versionedEngine(AVATAR_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [{ slotId: 'WEAPON', reinforce: 12, amplified: false, enchantId: null }],
    buffLevel: 18,
    avatarPreset: 'best'
  })

  assert.equal(response.status, 200)
  const simulation = engine.requests[0]!.input.simulation!
  assert.deepEqual(simulation.buff, { level: 18 })
  assert.equal(simulation.equipment[0]!.reinforce, 12)
  const slotIds = simulation.avatar!.map(({ slotId }) => slotId)
  assert.deepEqual(slotIds.sort(), [...PRESET_PARTS, 'AURORA', 'SKIN'].sort())
})

test('끝 스펙 엠블렘의 상세를 받지 못하면 엔진을 부르지 않고 두 점수 모두 null이다', async (t) => {
  const { details, path } = fixture('dealer-blade')
  const engine = scoring(versionedEngine(AVATAR_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], avatarPreset: 'best' })

  assert.deepEqual(response, {
    status: 200,
    body: { baseline: null, simulated: null, fame: NO_FAME }
  })
  assert.equal(engine.requests.length, 0)
})

for (const [name, body, edit] of [
  [
    '끝 스펙 표에 없는 전직',
    { avatarPreset: 'best' },
    (payloads: CharacterPayloads) => {
      payloads.basic = { ...payloads.basic, jobGrowId: 'unknown-grow' }
    }
  ],
  ['모르는 아바타 프리셋', { avatarPreset: 'current' }, keepPayloads]
] as const) {
  test(`아바타 프리셋 사례(${name})는 엔진을 부르지 않고 ${INVALID_REQUEST}로 거절한다`, async (t) => {
    const { payloads, details, path } = fixture('dealer-blade', undefined, emblemDetails)
    edit(payloads)
    const engine = scoring(versionedEngine(AVATAR_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], ...body })

    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
    assert.equal(engine.requests.length, 0)
  })
}

for (const [name, package_, body, expected] of [
  [
    '0.11.0 전 엔진에 버프 강화 레벨 변경을 보내면 두 점수 모두 null이다',
    UPGRADE_ENGINE,
    { buffLevel: 18 },
    null
  ],
  [
    '피부 엠블렘을 바꾸지 못하는 0.11.0 엔진에 끝 스펙을 보내면 두 점수 모두 null이다',
    BUFF_LEVEL_ENGINE,
    { avatarPreset: 'best' },
    null
  ],
  ['0.11.0 엔진은 버프 강화 레벨 변경을 반영한다', BUFF_LEVEL_ENGINE, { buffLevel: 18 }, 1802],
  ['0.12.0 엔진은 끝 스펙을 반영한다', AVATAR_ENGINE, { avatarPreset: 'best' }, 1802],
  [
    '0.14.0 전 엔진에 짙편린 등록 수 변경을 보내면 두 점수 모두 null이다',
    WEAPON_ENGINE,
    { switchingEquipment: 12 },
    null
  ],
  [
    '0.14.0 엔진은 짙편린 등록 수 변경을 반영한다',
    SWITCHING_EQUIPMENT_ENGINE,
    { switchingEquipment: 12 },
    1802
  ]
] as const) {
  test(`엔진 버전: ${name}`, async (t) => {
    const { details, path } = fixture('dealer-blade', undefined, emblemDetails)
    const engine = scoring(versionedEngine(package_))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], ...body })

    assert.equal(response.status, 200)
    assert.equal(response.body.simulated?.value ?? null, expected)
    assert.equal(engine.requests.length, 1)
  })
}

const CASTING_SPEED = '캐스팅 속도 14.0% 증가'

for (const [amplified, expected] of [
  ['체력', { headgear: CASTING_SPEED, red: VITALITY_RED }],
  ['정신력', null]
] as const) {
  test(`남성 크루세이더 버퍼는 증폭 스탯이 ${amplified}이면 ${amplified} 갈래의 끝 스펙을 쓴다`, async (t) => {
    const { payloads, details, path } = fixture('buffer-muse', undefined, emblemDetails)
    asMaleCrusaderBuffer(payloads, amplified)
    const engine = scoring(versionedEngine(AVATAR_ENGINE))
    const origin = await listen(t, { details, ...engine.options })

    const response = await simulate(origin, path, { equipment: [], avatarPreset: 'best' })

    assert.equal(response.status, 200)
    assert.equal(engine.requests.length, 1)
    const simulated = bySlot(engine.requests[0]!.input.simulation!.avatar!)
    const [jacketPlatinum] = simulated.JACKET!.emblems as Item[]
    assert.equal(simulated.JACKET!.optionAbility, '아포칼립스 스킬Lv +1')
    assert.equal(jacketPlatinum!.itemName, CRUSADER_PLATINUM)

    if (expected === null) {
      // 뮤즈 원본은 정신력 옵션과 정신력 엠블렘이라 정신력 갈래와 같은 부위는 넣지 않는다.
      assert.equal(simulated.HEADGEAR, undefined)
      assert.equal(simulated.SKIN, undefined)

      return
    }

    const headgearEmblems = emblemNames(simulated.HEADGEAR!)
    const skinEmblemNames = emblemNames(simulated.SKIN!)
    assert.equal(simulated.HEADGEAR!.optionAbility, expected.headgear)
    assert.equal(simulated.HAIR!.optionAbility, expected.headgear)
    assert.deepEqual(headgearEmblems, [
      [1, '붉은빛', expected.red],
      [2, '붉은빛', expected.red]
    ])
    assert.deepEqual(skinEmblemNames, [
      [1, '다색', expected.red],
      [2, '다색', expected.red]
    ])
  })
}

// 주스탯을 모를 때의 기본 갈래가 체력이라, 엔진의 주스탯이 전달되는지 보려고 정신력을 돌려준다.
// 원본 모자 옵션을 캐스팅 속도로 바꿔 두면 정신력 갈래만 그 옵션을 정신력으로 바꾼다.
test('증폭이 없는 남성 크루세이더 버퍼는 원본 계산의 주스탯으로 갈래를 고른다', async (t) => {
  const { payloads, details, path } = fixture('buffer-muse', undefined, emblemDetails)
  asMaleCrusaderBuffer(payloads, null)
  const headgear = itemOf(avatarOf(payloads), 'HEADGEAR')
  headgear.optionAbility = CASTING_SPEED
  const avatarEngine = versionedEngine(AVATAR_ENGINE)
  const spiritEngine: Reply = (request) => {
    const result = avatarEngine(request)!
    const display = { ...result.display, mainStat: '정신력' as const }

    return { ...result, display }
  }
  const engine = scoring(spiritEngine)
  const origin = await listen(t, { details, ...engine.options })

  const response = await simulate(origin, path, { equipment: [], avatarPreset: 'best' })

  assert.equal(response.status, 200)
  assert.equal(engine.requests.length, 2)
  assert.equal(engine.requests[0]!.input.simulation, undefined)
  const simulated = bySlot(engine.requests[1]!.input.simulation!.avatar!)
  const headgearEmblems = emblemNames(simulated.HEADGEAR!)
  assert.equal(simulated.HEADGEAR!.optionAbility, '정신력 55 증가')
  assert.deepEqual(headgearEmblems, [
    [1, '붉은빛', SPIRIT_RED.itemName],
    [2, '붉은빛', SPIRIT_RED.itemName]
  ])
  // 체력 갈래라면 정신력 옵션인 머리와 정신력 엠블렘인 피부도 바꿔 넣는다.
  assert.equal(simulated.HAIR, undefined)
  assert.equal(simulated.SKIN, undefined)
})

const REAL_BUFF_LEVEL_ENGINE = realEngineSupports({ buffLevel: true })
const REAL_AVATAR_ENGINE = realEngineSupports({ buffLevel: true, avatar: true })
const REAL_SWITCHING_EQUIPMENT_ENGINE = realEngineSupports({ switchingEquipment: true })

async function realScoresOf(t: TestContext, name: FixtureName, body: Item) {
  const { details, path } = fixture(name, undefined, emblemDetails)
  const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
  const response = await simulate(origin, path, { equipment: [], ...body })

  assert.equal(response.status, 200)
  assert.equal(response.body.baseline.skipped, null, JSON.stringify(body))
  assert.equal(response.body.simulated.skipped, null, JSON.stringify(body))

  return response.body as { baseline: { value: number }; simulated: { value: number } }
}

// 엔진 버전이 오르면 점수가 바뀌므로 값은 고정하지 않고 원본과의 관계만 확인한다.
test('실제 엔진은 버프 강화 스킬 레벨을 바꾼 요청을 건너뛰지 않고, 딜러는 레벨을 올리면 오르고 버퍼는 내리면 내린다', {
  skip: !REAL_BUFF_LEVEL_ENGINE && '버프 강화 레벨 변경을 반영하는 0.11.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const dealerRaised = await realScoresOf(t, 'dealer-blade', { buffLevel: 20 })
  assert.ok(dealerRaised.simulated.value > dealerRaised.baseline.value)

  const bufferLowered = await realScoresOf(t, 'buffer-muse', { buffLevel: 20 })
  assert.ok(bufferLowered.simulated.value < bufferLowered.baseline.value)
})

// 버퍼 뮤즈는 이미 거의 끝 스펙이라 레벨을 함께 올려 점수가 오르는지 본다.
test('실제 엔진은 끝 스펙을 고른 요청을 건너뛰지 않고, 딜러는 끝 스펙만으로, 버퍼는 레벨 33과 함께 점수가 오른다', {
  skip: !REAL_AVATAR_ENGINE && '피부 엠블렘까지 바꾸는 0.12.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const dealerBest = await realScoresOf(t, 'dealer-blade', { avatarPreset: 'best' })
  assert.ok(dealerBest.simulated.value > dealerBest.baseline.value)

  const bufferBest = await realScoresOf(t, 'buffer-muse', { avatarPreset: 'best', buffLevel: 33 })
  assert.ok(bufferBest.simulated.value > bufferBest.baseline.value)
})

// 딜러 블레이드는 짙편린을 등록하지 않아 12부위로 늘리면 점수가 오른다.
test('실제 엔진은 짙편린 등록 수를 바꾼 딜러의 요청을 건너뛰지 않고 점수를 올린다', {
  skip:
    !REAL_SWITCHING_EQUIPMENT_ENGINE && '짙편린 등록 수 변경을 반영하는 0.14.0 이상 엔진이 없음',
  timeout: 60_000
}, async (t) => {
  const dealerRaised = await realScoresOf(t, 'dealer-blade', { switchingEquipment: 12 })
  assert.ok(dealerRaised.simulated.value > dealerRaised.baseline.value)
})

const auctionSource = {
  content: 'diregie',
  kind: 'hard',
  stage: 'max',
  startsOn: null,
  endsOn: null
}
function orbLab(role: string) {
  const cardName = '합성 상의 카드'
  const specialCard = '합성 특별 카드'
  const row = labRow('JACKET', role, cardName, 'lab-jacket-card')
  const special = labRow('JACKET', role, specialCard, null, [{ name: '힘', value: '55' }])
  const orb = {
    id: 1,
    name: '합성 상의 보주',
    icon: null,
    itemId: null,
    slot: 'JACKET',
    role,
    cardName
  }
  const unknown = { ...auctionSource, kind: 'special', stage: 'unknown' }
  const expired = {
    content: 'michaela',
    kind: 'event',
    stage: 'max',
    startsOn: '2020-01-01',
    endsOn: '2020-02-01'
  }
  const future = { ...expired, startsOn: '2099-01-01', endsOn: '2099-02-01' }
  const sources = [auctionSource, unknown, expired, future]
  const readAuctionOrbs = async () => [
    { ...orb, sources },
    {
      ...orb,
      id: 2,
      name: '합성 미확인 보주',
      cardName: '목록에서 빠진 카드',
      sources: [auctionSource]
    },
    {
      ...orb,
      id: 3,
      name: '합성 특별 보주',
      cardName: specialCard,
      sources: [{ ...auctionSource, kind: 'special' }]
    },
    {
      ...orb,
      id: 4,
      name: '합성 미카엘라 보주',
      sources: [{ ...auctionSource, content: 'michaela' }]
    },
    { ...orb, id: 5, name: '합성 이벤트 보주', sources: [expired, future] }
  ]

  const labItems = labItemsOf([row, special])

  return { ...labItems, readAuctionOrbs }
}

test('경매 보주는 던전의 여러 경매를 합쳐 한 번씩 계산하고 기간 밖 이벤트와 미연결 카드를 제외한다', async (t) => {
  const { details, path, fetches } = fixture('dealer-blade', undefined, {
    'lab-jacket-card': LAB_JACKET_CARD
  })
  const engine = scoring()
  const labItems = orbLab('dealer')
  const origin = await listen(t, { details, labItems, ...engine.options })
  const catalog = await fetch(origin + '/lab/auction-orbs')
  const { orbs } = await catalog.json()
  assert.deepEqual(
    orbs.map(({ id }: { id: number }) => id),
    [1, 2, 3, 4]
  )
  assert.deepEqual(
    orbs[0].sources.map((source: { kind: string }) => source.kind),
    ['hard', 'special']
  )
  assert.equal(orbs[1].effect, null)
  assert.equal('entry' in orbs[0], false)
  assert.equal(orbs[0].sources[1].stage, 'max')
  const url = origin + path + '/auction-orbs?content='
  const combined = await fetch(url + 'diregie')
  assert.equal(combined.status, 200)
  const body = await combined.json()
  assert.deepEqual(
    body.results.map(({ id }: { id: number }) => id),
    [1, 3]
  )
  assert.equal(body.results[0].effectId, orbs[0].effect.id)
  assert.deepEqual(body.results[0].score, { baseline: 1741, simulated: 1802 })
  assert.equal(body.results[0].fame.baseline, WORN_FAME)
  assert.equal(fetches(), 1)

  const michaela = await fetch(url + 'michaela')
  assert.equal(michaela.status, 200)
  const michaelaBody = await michaela.json()
  assert.deepEqual(
    michaelaBody.results.map(({ id }: { id: number }) => id),
    [4]
  )

  const hard = await fetch(url + 'diregie&kind=hard')
  assert.equal(hard.status, 200)
  const hardBody = await hard.json()
  assert.deepEqual(hardBody.results, [body.results[0]])
  const special = await fetch(url + 'diregie&kind=special')
  assert.equal(special.status, 200)
  const specialBody = await special.json()
  assert.deepEqual(specialBody.results, body.results)
})

test('경매 보주는 현재 목걸이 카드의 명성을 이력으로 확정할 수 없을 때만 최대 후보를 쓴다', async (t) => {
  const slot = 'AMULET'
  const cardName = '제6사도 디레지에 카드'
  const status = [
    { name: '모든 속성 강화', value: '35' },
    { name: '최종 데미지 증가', value: '2%' }
  ]
  const labItems = {
    ...labItemsOf([labRow(slot, 'dealer', cardName, null, status)]),
    readAuctionOrbs: async () => [
      {
        id: 1,
        name: '제6사도 디레지에 보주',
        icon: null,
        itemId: null,
        slot,
        role: 'dealer',
        cardName,
        sources: [auctionSource]
      }
    ]
  }
  const enchantCards = [
    ...TEST_ENCHANT_CARDS,
    { name: cardName, slots: [slot], status, skillLevels: [], fame: 221 }
  ]
  const { details, path, payloads } = fixture('dealer-blade', (items) =>
    items.map((item) =>
      item.slotId === slot
        ? { ...item, enchant: { status: [{ name: '모든 속성 강화', value: 26 }] } }
        : item
    )
  )
  const options = { details, labItems, enchantCards, ...scoring().options }
  const origin = await listen(t, options)
  const url = path + '/auction-orbs?content=diregie'
  const single = await fetch(origin + url)
  assert.equal(single.status, 200)
  const { results } = await single.json()
  assert.deepEqual(results[0].fame, { baseline: WORN_FAME, simulated: WORN_FAME + 65 })
  const worn = payloads.equipment
  const bare = (worn.equipment as Item[]).map((item) => {
    if (item.slotId !== slot) {
      return item
    }

    const { enchant: _enchant, ...rest } = item

    return rest
  })
  const before = new Date('2026-11-10T00:00:00Z')
  const after = new Date('2026-11-20T00:00:00Z')
  const history = [
    { section: 'equipment', observedAt: before, data: { ...worn, equipment: bare } },
    {
      section: 'status',
      observedAt: before,
      data: { status: [{ name: '모험가 명성', value: WORN_FAME - 130 }] }
    },
    { section: 'equipment', observedAt: after, data: worn },
    {
      section: 'status',
      observedAt: after,
      data: { status: [{ name: '모험가 명성', value: WORN_FAME }] }
    }
  ]
  const characterHistory = { ...emptyCharacterHistoryRepository, readSections: async () => history }
  const withHistory = await listen(t, { ...options, characterHistory })
  const resolved = await fetch(withHistory + url)
  assert.equal(resolved.status, 200)
  const comparison = await resolved.json()
  assert.deepEqual(comparison.results[0].fame, { baseline: WORN_FAME, simulated: WORN_FAME + 91 })
})

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })

  return { promise, resolve }
}

function orbSnapshot(history: CharacterHistoryInput): StoredCharacterHistorySnapshot {
  const { basic, observedAt, score, sections } = history
  const storedScore = score === null ? null : { ...score, observedAt }

  return {
    basic: { ...basic, observedAt, lastSeenAt: observedAt },
    observedAt,
    score: storedScore,
    sections
  }
}

function savedOrbSnapshot(payloads: CharacterPayloads): StoredCharacterHistorySnapshot {
  const parsed = parseCharacterBasic({
    ...payloads.basic,
    serverId: 'siroco',
    adventureName: '합성모험단'
  })
  assert.ok(parsed)
  const { serverId, characterId, ...basic } = parsed

  return orbSnapshot({
    serverId,
    characterId,
    basic,
    observedAt: new Date('2026-11-13T00:00:00Z'),
    score: null,
    sections: toSectionBodies(payloads)
  })
}

function postOrbBatch(
  origin: string,
  characters: unknown[],
  query = new URLSearchParams({ content: 'diregie' })
) {
  return fetch(new URL(`/characters/auction-orbs?${query}`, origin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(characters)
  })
}

test('한 보주를 지정한 일괄 비교는 부위와 역할이 같은 다른 보주의 명성과 점수를 계산하지 않는다', async (t) => {
  const slot = 'JACKET'
  const current = { status: [{ name: '힘', value: 42 }] }
  const selected = { status: [{ name: '힘', value: 55 }] }
  const { details, path, payloads, fetches } = fixture(
    'dealer-blade',
    (items) => items.map((item) => (item.slotId === slot ? { ...item, enchant: current } : item)),
    { 'lab-jacket-card': LAB_JACKET_CARD }
  )
  const stored = savedOrbSnapshot(payloads)
  const characterId = path.split('/').at(-1)
  const character = { serverId: 'siroco', characterId }
  const engine = scoring()
  let fameHistoryReads = 0
  const labItems = orbLab('dealer')

  const origin = await listen(t, {
    details,
    labItems,
    enchantCards: [
      { name: null, slots: [slot], status: current.status, skillLevels: [], fame: 150 },
      { name: null, slots: [slot], status: current.status, skillLevels: [], fame: 170 },
      {
        name: '합성 특별 카드',
        slots: [slot],
        status: selected.status,
        skillLevels: [],
        fame: 210
      }
    ],
    characterHistory: {
      ...emptyCharacterHistoryRepository,
      readSnapshot: async () => stored,
      readSections: async () => {
        fameHistoryReads++

        return []
      }
    },
    ...engine.options
  })

  const response = await postOrbBatch(
    origin,
    [character],
    new URLSearchParams({ content: 'diregie', orbId: '3' })
  )
  assert.equal(response.status, 200)
  const { comparisons } = await response.json()
  const { results } = comparisons[0].comparison
  assert.deepEqual(
    results.map(({ id }: { id: number }) => id),
    [3]
  )
  assert.deepEqual(results[0].fame, { baseline: WORN_FAME, simulated: WORN_FAME + 40 })
  assert.deepEqual(results[0].score, { baseline: 1741, simulated: 1802 })
  assert.equal(fameHistoryReads, 1)
  assert.equal(engine.requests.length, 1)
  assert.equal(engine.requests[0]?.calculator, 'equipment')
  const worn = itemOf(payloads.equipment.equipment as Item[], slot)
  assert.deepEqual(engine.requests[0]?.input.simulation, {
    equipment: [{ ...worn, enchant: selected }]
  })

  const fallback = await postOrbBatch(origin, [character])
  assert.equal(fallback.status, 200)
  const legacy = await fallback.json()
  assert.deepEqual(
    legacy.comparisons[0].comparison.results.map(({ id }: { id: number }) => id),
    [1, 3]
  )
  assert.equal(engine.requests.length, 3)
  assert.equal(fameHistoryReads, 3)
  assert.equal(fetches(), 0)
})

test('잘못된 보주 ID를 보낸 일괄 비교는 캐릭터 조회, 갱신, 계산 전에 400으로 거절한다', async (t) => {
  const { details, path, payloads, fetches } = fixture('dealer-blade', undefined, {
    'lab-jacket-card': LAB_JACKET_CARD
  })
  const stored = savedOrbSnapshot(payloads)
  const characterId = path.split('/').at(-1)
  const character = { serverId: 'siroco', characterId }
  const engine = scoring()
  let snapshotReads = 0
  let historyWrites = 0
  const labItems = orbLab('dealer')

  const origin = await listen(t, {
    details,
    labItems,
    characterHistory: {
      ...emptyCharacterHistoryRepository,
      readSnapshot: async () => {
        snapshotReads++

        return stored
      }
    },
    recordCharacterBasic: async () => {
      historyWrites++
    },
    recordCharacterHistory: async () => {
      historyWrites++
    },
    ...engine.options
  })

  for (const orbIds of [
    [''],
    ['-1'],
    ['0'],
    ['1.0'],
    ['1e0'],
    ['1\n'],
    ['01'],
    ['9007199254740993'],
    ['1', '1'],
    ['1', '3'],
    ['2'],
    ['4'],
    ['5'],
    ['999']
  ]) {
    for (const refresh of ['false', 'true']) {
      const query = new URLSearchParams({ content: 'diregie', refresh })

      for (const orbId of orbIds) {
        query.append('orbId', orbId)
      }

      const response = await postOrbBatch(origin, [character], query)
      assert.equal(response.status, 400, query.toString())
      assert.deepEqual(await response.json(), { error: { code: INVALID_REQUEST } })
    }
  }

  assert.equal(snapshotReads, 0)
  assert.equal(fetches(), 0)
  assert.equal(historyWrites, 0)
  assert.equal(engine.requests.length, 0)
})

test('경매 보주 단건과 일괄 비교는 정확한 점수와 구분해 교체 전후 근사값과 계산 방식을 보낸다', async (t) => {
  const { details, path, payloads, fetches } = fixture('dealer-blade', undefined, {
    'lab-jacket-card': LAB_JACKET_CARD
  })
  const engine = scoring(({ calculator, input }) => {
    const result = engineResult(calculator, input)
    const skipped = { kind: 'resolution', message: '장비 옵션 미확인' }
    const approximation = {
      score: null,
      skipped,
      approximate_score: 1741,
      approximate_source: 'slot_contributions',
      warning: '근사값'
    }

    return {
      ...result,
      ...approximation,
      simulation: {
        ...approximation,
        approximate_score: 1802,
        approximate_source: 'legacy_fusion_policy_a',
        display: { buff30: null, buff50: null }
      }
    }
  })
  const stored = savedOrbSnapshot(payloads)
  const lastSeenAt = new Date('2026-11-14T00:00:00Z')
  const origin = await listen(t, {
    details,
    labItems: orbLab('dealer'),
    characterHistory: {
      ...emptyCharacterHistoryRepository,
      readSnapshot: async () => ({ ...stored, basic: { ...stored.basic, lastSeenAt } })
    },
    ...engine.options
  })
  const character = { serverId: 'siroco', characterId: path.split('/').at(-1) }
  const batch = await postOrbBatch(origin, [character])
  assert.equal(batch.status, 200)
  const { comparisons } = await batch.json()
  assert.equal(fetches(), 0)
  const single = await fetch(origin + path + '/auction-orbs?content=diregie')
  assert.equal(single.status, 200)
  const comparison = await single.json()
  assert.deepEqual(comparison.results[0].score, {
    baseline: null,
    simulated: null,
    baselineApproximate: { value: 1741, source: 'slot_contributions' },
    simulatedApproximate: { value: 1802, source: 'legacy_fusion_policy_a' }
  })
  assert.deepEqual(comparisons, [
    { ...character, comparison: { ...comparison, fetchedAt: lastSeenAt.toISOString() } }
  ])
})

test('경매 보주는 효과가 같은 카드가 여러 개여도 연결한 카드의 최저가만 돌려준다', async (t) => {
  const cardRows = [
    { ...labRow('JACKET', 'dealer', '합성 상의 카드', 'lab-jacket-card'), unitPrice: 19_300_000 },
    { ...labRow('JACKET', 'dealer', '다른 상의 카드', 'other-jacket-card'), unitPrice: 900_000 },
    labRow('JACKET', 'dealer', '매물 없는 카드', 'unlisted-jacket-card'),
    { ...labRow('JACKET', 'dealer', '상세 없는 카드', 'unknown-jacket-card'), unitPrice: 100_000 }
  ]
  const { details } = fixture('dealer-blade', undefined, {
    'lab-jacket-card': LAB_JACKET_CARD,
    'other-jacket-card': { ...LAB_JACKET_CARD, itemName: '다른 상의 카드' },
    'unlisted-jacket-card': { ...LAB_JACKET_CARD, itemName: '매물 없는 카드' }
  })
  const labItems = {
    ...labItemsOf(cardRows),
    readAuctionOrbs: async () =>
      cardRows.map(({ itemName }, index) => ({
        id: index + 1,
        name: itemName.replace('카드', '보주'),
        icon: null,
        itemId: null,
        slot: 'JACKET',
        role: 'dealer',
        cardName: itemName,
        sources: [auctionSource]
      }))
  }
  const origin = await listen(t, { details, labItems })
  const catalog = await fetch(origin + '/lab/auction-orbs')
  assert.equal(catalog.status, 200)

  const { orbs } = await catalog.json()
  assert.ok(orbs[0].effect)
  assert.deepEqual(orbs[1].effect, orbs[0].effect)
  assert.deepEqual(orbs[2].effect, orbs[0].effect)
  assert.equal(orbs[3].effect, null)
  assert.deepEqual(
    orbs.map(({ unitPrice }: { unitPrice: number | null }) => unitPrice),
    [19_300_000, 900_000, null, 100_000]
  )
})

test('저장 이력 일괄 비교는 역할과 착용 부위가 맞는 캐릭터의 아이템만 묶어 요청한다', async (t) => {
  const weapon = (itemId: string) => (items: Item[]) =>
    items.map((item) => (item.slotId === 'WEAPON' ? { ...item, itemId } : item))

  const dealerId = 'a'.repeat(32)
  const bufferId = 'b'.repeat(32)
  const emptyId = 'c'.repeat(32)
  const dealer = fixture('dealer-blade', weapon(dealerId))
  const buffer = fixture('buffer-muse', weapon(bufferId))
  const empty = fixture('dealer-blade', (items) =>
    weapon(emptyId)(items.filter((item) => item.slotId !== 'JACKET'))
  )

  const snapshots = new Map([
    ['dealer', savedOrbSnapshot(dealer.payloads)],
    ['buffer', savedOrbSnapshot(buffer.payloads)],
    ['empty', savedOrbSnapshot(empty.payloads)]
  ])

  const requested: string[] = []
  const client = createNeopleClientForTest('fixture', {
    fetch: async (request) => {
      const ids = new URL(request.url).searchParams.get('itemIds')?.split(',') ?? []
      requested.push(...ids)
      const rows = ids.map((itemId) => ({ itemId, itemName: '합성 장비' }))

      return Response.json({ rows })
    }
  })

  const catalog = new CatalogService(createNeopleCatalog(client))
  const labItems = orbLab('dealer')
  const engine = scoring()
  const origin = await listen(t, {
    details: { ...dealer.details, catalog },
    characterHistory: {
      ...emptyCharacterHistoryRepository,
      readSnapshot: async ({ characterId }) => snapshots.get(characterId) ?? null
    },
    labItems,
    ...engine.options
  })

  const characters = ['buffer', 'dealer', 'missing', 'empty'].map((characterId) => ({
    serverId: 'siroco',
    characterId
  }))

  const response = await postOrbBatch(
    origin,
    characters,
    new URLSearchParams({ content: 'diregie', orbId: '3' })
  )

  assert.equal(response.status, 200)
  const { comparisons } = await response.json()
  const fetchedAt = '2026-11-13T00:00:00.000Z'
  const { results } = comparisons[1].comparison

  assert.deepEqual(comparisons, [
    { ...characters[0], comparison: { role: 'buffer', fetchedAt, results: [] } },
    { ...characters[1], comparison: { role: 'dealer', fetchedAt, results } },
    { ...characters[2], comparison: null },
    { ...characters[3], comparison: { role: 'dealer', fetchedAt, results: [] } }
  ])
  assert.deepEqual(
    results.map(({ id }: { id: number }) => id),
    [3]
  )
  assert.deepEqual(results[0].score, { baseline: 1741, simulated: 1802 })
  assert.equal(engine.requests.length, 1)
  assert.equal(dealer.fetches(), 0)
  assert.ok(requested.includes(dealerId))
  assert.ok(!requested.includes(bufferId))
  assert.ok(!requested.includes(emptyId))
})

test('경매 보주 일괄 비교는 이력 조회 실패, 누락, 시간 초과가 있어도 나머지 결과를 반환한다', {
  timeout: 5000
}, async (t) => {
  const { details, path, payloads, fetches } = fixture('dealer-blade', undefined, {
    'lab-jacket-card': LAB_JACKET_CARD
  })
  const timeout = AbortSignal.timeout.bind(AbortSignal)
  t.mock.method(AbortSignal, 'timeout', (ms: number) => timeout(ms === 10_000 ? 500 : ms))
  const stored = savedOrbSnapshot(payloads)
  const { avatar: _avatar, ...partialSections } = stored.sections
  const slowSnapshot = deferred<null>()
  t.after(() => slowSnapshot.resolve(null))
  const origin = await listen(t, {
    details,
    characterHistory: {
      ...emptyCharacterHistoryRepository,
      readSnapshot: async ({ characterId }) => {
        switch (characterId) {
          case 'missing':
            return null
          case 'error':
            throw new Error('조회 실패')
          case 'incomplete':
            return { ...stored, sections: partialSections }
          case 'slow':
            return slowSnapshot.promise
          default:
            return stored
        }
      }
    },
    labItems: orbLab('dealer'),
    ...scoring().options
  })
  const character = { serverId: 'siroco', characterId: path.split('/').at(-1) }
  const [missing, incomplete, error, slow] = ['missing', 'incomplete', 'error', 'slow'].map(
    (characterId) => ({ serverId: character.serverId, characterId })
  )
  const oversized = Array.from({ length: 7 }, (_, index) => ({
    ...character,
    characterId: String(index)
  }))
  for (const invalid of [
    [],
    oversized,
    [character, character],
    [character, { ...missing, serverId: 'invalid' }]
  ]) {
    assert.equal((await postOrbBatch(origin, invalid)).status, 400)
  }

  const response = await postOrbBatch(origin, [missing, character, incomplete, error, slow])
  assert.equal(response.status, 200)
  const { comparisons } = await response.json()
  assert.equal(fetches(), 0)
  const single = await fetch(origin + path + '/auction-orbs?content=diregie')
  assert.equal(single.status, 200)
  assert.deepEqual(comparisons, [
    { ...missing, comparison: null },
    {
      ...character,
      comparison: { ...(await single.json()), fetchedAt: stored.observedAt.toISOString() }
    },
    { ...incomplete, comparison: null },
    { ...error, comparison: null },
    { ...slow, comparison: null }
  ])
})

test('경매 보주 새로고침은 원래 착용 상태를 저장한 뒤 비교하고 다음 조회에서 이력을 읽는다', {
  timeout: 5000
}, async (t) => {
  const newEnchant = { status: [{ name: '힘', value: 42 }] }
  const { details, path, payloads, fetches } = fixture(
    'dealer-blade',
    (items) =>
      items.map((item) => (item.slotId === 'JACKET' ? { ...item, enchant: newEnchant } : item)),
    { 'lab-jacket-card': LAB_JACKET_CARD }
  )
  const character = { serverId: 'siroco', characterId: path.split('/').at(-1) }
  const missing = { ...character, characterId: 'missing' }
  const timeline = memoryTimelineRequests()
  const basicWrites: CharacterBasicInput[] = []
  const started = deferred<CharacterHistoryInput>()
  const commit = deferred<void>()
  t.after(() => commit.resolve())
  let stored: StoredCharacterHistorySnapshot | null = null
  const engine = scoring()
  const origin = await listen(t, {
    details: {
      ...details,
      fetchDetails: async (identity, ...args) => {
        if (identity.characterId === missing.characterId) {
          throw new Error('조회 실패')
        }

        const fresh = await details.fetchDetails(identity, ...args)

        return { ...fresh, basic: { ...fresh.basic, ...identity, adventureName: '합성모험단' } }
      }
    },
    characterHistory: {
      ...emptyCharacterHistoryRepository,
      readSnapshot: async (identity) =>
        identity.characterId === character.characterId ? stored : null
    },
    recordCharacterBasic: async (basic) => {
      basicWrites.push(basic)
    },
    recordCharacterHistory: async (history) => {
      started.resolve(history)
      await commit.promise
      stored = orbSnapshot(history)
    },
    timelineRequests: timeline.repository,
    labItems: orbLab('dealer'),
    ...engine.options
  })

  const selected = new URLSearchParams({ content: 'diregie', orbId: '3' })
  const before = await postOrbBatch(origin, [character, missing], selected)
  assert.deepEqual(await before.json(), {
    comparisons: [
      { ...character, comparison: null },
      { ...missing, comparison: null }
    ]
  })
  assert.equal(fetches(), 0)
  assert.equal(engine.requests.length, 0)

  const previous = fixture('buffer-muse')
  stored = savedOrbSnapshot(previous.payloads)
  const fetchedAt = stored.observedAt.toISOString()
  let responded = false
  const refresh = new URLSearchParams(selected)
  refresh.set('refresh', 'true')
  const refreshing = postOrbBatch(origin, [character, missing], refresh).then((response) => {
    responded = true

    return response
  })
  const saved = await started.promise
  assert.deepEqual(
    basicWrites.map(({ serverId, characterId }) => ({ serverId, characterId })),
    [character]
  )
  const whileSaving = await postOrbBatch(origin, [character], selected)
  assert.deepEqual(await whileSaving.json(), {
    comparisons: [
      {
        ...character,
        comparison: { role: 'buffer', fetchedAt, results: [] }
      }
    ]
  })
  assert.equal(responded, false)
  commit.resolve()

  const refreshed = await refreshing
  assert.equal(refreshed.status, 200)
  const { comparisons } = await refreshed.json()
  assert.deepEqual(comparisons[1], { ...missing, comparison: null })
  const { results } = comparisons[0].comparison
  assert.deepEqual(
    results.map(({ id }: { id: number }) => id),
    [3]
  )
  assert.deepEqual(results[0].current, newEnchant)
  assert.deepEqual(results[0].score, { baseline: 1741, simulated: 1802 })
  assert.equal(saved.score?.score, 1741)
  const worn = itemOf(payloads.equipment.equipment as Item[], 'JACKET')
  assert.deepEqual(
    engine.requests.map(({ input }) => input.simulation),
    [undefined, { equipment: [{ ...worn, enchant: { status: [{ name: '힘', value: 55 }] } }] }]
  )
  assert.deepEqual(
    itemOf(saved.sections.equipment?.equipment as Item[], 'JACKET').enchant,
    newEnchant
  )
  assert.deepEqual(timeline.inserted, [])

  const after = await postOrbBatch(origin, [character, missing], selected)
  assert.deepEqual(await after.json(), { comparisons })
  const repeated = await postOrbBatch(
    origin,
    [character],
    new URLSearchParams({ content: 'diregie', refresh: 'true' })
  )
  assert.equal(repeated.status, 200)
  const legacy = await repeated.json()
  assert.deepEqual(
    legacy.comparisons[0].comparison.results.map(({ id }: { id: number }) => id),
    [1, 3]
  )
  assert.deepEqual(legacy.comparisons[0].comparison.results[1], results[0])
  assert.equal(fetches(), 1)
  assert.deepEqual(itemOf(payloads.equipment.equipment as Item[], 'JACKET').enchant, newEnchant)
})

test('버퍼 경매 보주는 원래 장비의 마법부여만 바꿔 버프 점수로 계산한다', async (t) => {
  const { details, path, original } = fixture('buffer-muse', undefined, {
    'lab-jacket-card': LAB_JACKET_CARD
  })
  const engine = scoring()
  const labItems = orbLab('buffer')
  const origin = await listen(t, { details, labItems, ...engine.options })
  const response = await fetch(origin + path + '/auction-orbs?content=diregie&kind=hard')
  assert.equal(response.status, 200)
  const body = await response.json()
  const worn = itemOf(original.equipment.equipment as unknown[], 'JACKET')
  assert.equal(body.role, 'buffer')
  assert.deepEqual(body.results[0].current, worn.enchant ?? null)
  assert.equal(engine.requests[0]?.calculator, 'buff')
  assert.deepEqual(body.results[0].score, { baseline: 1741, simulated: 1802 })
  assert.deepEqual(engine.requests[0]?.input.simulation?.equipment, [
    {
      ...worn,
      enchant: {
        status: [
          { name: '힘', value: 25 },
          { name: '최종 데미지 증가', value: '1%' }
        ]
      }
    }
  ])
})

for (const [role, character, calculator, label] of [
  ['dealer', 'dealer-blade', 'equipment', '장비 점수'],
  ['buffer', 'buffer-muse', 'buff', '버프 점수']
] as const) {
  test(`경매 보주 ${label}는 같은 카드를 고른 실제 시뮬레이터의 전후 점수와 일치한다`, {
    skip: !REAL_ENGINE_PACKAGE,
    timeout: 60000
  }, async (t) => {
    const { details, path, original } = fixture(character, undefined, {
      'lab-jacket-card': LAB_JACKET_CARD
    })
    const labItems = orbLab(role)
    const origin = await listen(t, { details, labItems, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
    const enchantId = await labEnchantId(origin, 'JACKET', role)
    const equipment = [
      itemChange(original.equipment.equipment as unknown[], 'JACKET', { enchantId })
    ]
    const { body } = await simulate(origin, path, { equipment })
    assert.equal(body.baseline.calculator, calculator)
    assert.equal(body.simulated.calculator, calculator)
    assert.equal(typeof body.baseline.value, 'number')
    assert.equal(typeof body.simulated.value, 'number')
    const comparison = await fetch(origin + path + '/auction-orbs?content=diregie&kind=hard')
    const { results } = await comparison.json()
    assert.deepEqual(results[0].score, {
      baseline: body.baseline.value,
      simulated: body.simulated.value
    })
    assert.deepEqual(results[0].fame, body.fame)
  })
}

test('공유 예산에서 공대 12명 상세와 마부 6명 갱신이 모두 완료되고 실제 장비 이력을 저장한다', {
  timeout: 15_000
}, async (t) => {
  const { original, payloads } = fixture('dealer-blade')
  const sections = new Map(
    Object.entries(NEOPLE_CHARACTER_SECTIONS).map(([key, section]) => [
      String(section.path),
      payloads[key as keyof CharacterPayloads]
    ])
  )
  const items: Record<string, Item> = { ...original.items, 'lab-jacket-card': LAB_JACKET_CARD }
  const active = new Set<string>()
  let grants = 0
  let waits = 0
  let next = 0
  const budget = testNeopleBudget({
    async acquire() {
      if (active.size >= 3 || performance.now() < next) {
        waits++

        return { decision: 'wait', waitMs: 5 }
      }

      const token = String(++grants)
      active.add(token)

      return { decision: 'granted', token }
    },
    async record(token, event) {
      if (event === 'dispatched') {
        next = performance.now() + 5
      }

      if (event === 'release') {
        return active.delete(token)
      }

      return active.has(token)
    }
  })
  const configuration = await readRuntimeConfiguration({
    PORT: '3000',
    NEOPLE_API_KEY: 'synthetic'
  })
  const runtime = createApiRuntimeOptions(configuration, budget)
  const saved: CharacterHistoryInput[] = []
  const origin = await listen(t, {
    ...runtime,
    labItems: orbLab('dealer'),
    enchantCards: TEST_ENCHANT_CARDS,
    recordCharacterBasic: async () => undefined,
    recordCharacterHistory: async (history) => {
      saved.push(history)
    },
    ...scoring().options
  })
  const localFetch = globalThis.fetch
  const ids = new Map<string, number>()
  let lookups = 0

  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (input instanceof URL && input.origin === origin) {
      return localFetch(input, init)
    }

    assert(input instanceof Request)
    const url = new URL(input.url)
    assert.equal(url.hostname, 'api.neople.co.kr')

    if (url.pathname === '/df/multi/items') {
      lookups++
      const itemIds = url.searchParams.get('itemIds')!.split(',')
      const rows = itemIds.flatMap((itemId) =>
        items[itemId] ? [{ ...items[itemId], itemId }] : []
      )

      return NativeResponse.json({ rows })
    }

    const prefix = '/df/servers/siroco/characters/'
    assert(url.pathname.startsWith(prefix))
    const characterId = url.pathname.slice(prefix.length).split('/')[0]
    const section = sections.get(url.pathname.slice(prefix.length + characterId.length))
    assert(section)
    ids.set(characterId, (ids.get(characterId) ?? 0) + 1)

    return NativeResponse.json({
      ...section,
      serverId: 'siroco',
      characterId,
      adventureName: '합성모험단'
    })
  })

  const raid = Array.from({ length: 12 }, (_, index) => 'raid-' + index)
  await Promise.all(
    raid.map(async (id) => {
      const response = await localFetch(origin + '/characters/siroco/' + id)
      assert.equal(response.status, 200)
      assert.equal((await response.json()).character.characterId, id)
    })
  )

  const characters = Array.from({ length: 6 }, (_, index) => ({
    serverId: 'siroco',
    characterId: 'refresh-' + index
  }))
  const refresh = new URLSearchParams({ content: 'diregie', orbId: '3', refresh: 'true' })
  const response = await postOrbBatch(origin, characters, refresh)
  assert.equal(response.status, 200)
  const { comparisons } = await response.json()
  assert.equal(comparisons.length, 6)

  for (const [index, character] of characters.entries()) {
    assert.equal(comparisons[index].characterId, character.characterId)
    assert.equal(comparisons[index].comparison.results[0].id, 3)
    const history = saved.find((entry) => entry.characterId === character.characterId)
    assert.deepEqual(history?.sections.equipment?.equipment, payloads.equipment.equipment)
  }

  assert(waits > 0)
  assert(lookups > 0)
  assert.equal(grants, 18 * 11 + lookups)
  assert.equal(active.size, 0)

  for (const id of [...raid, ...characters.map((character) => character.characterId)]) {
    assert.equal(ids.get(id), 11)
  }
})

const CATALOG_ENGINE = 'dnfscore-native 0.24.0'

function managedCatalog(...entries: SimulatorCatalogItemInput[]) {
  return {
    ...labItemsOf([]),
    readSimulatorCatalogItems: async () => entries
  }
}

test('기본 레어 아티팩트를 숨겨도 같은 색으로 저장한 변경은 계산하고 다시 표시하면 목록에 한 번만 나온다', async (t) => {
  const entry = simulatorArtifactDefaults().find(({ itemName }) => itemName === '가고일의 눈')
  assert.ok(entry?.itemId)
  const { id, itemId, itemName, itemRarity, status } = entry
  const option = { id, itemId, itemName, itemRarity, status }
  const item = { itemId, itemName, itemRarity }
  const { details, path, original } = fixture('dealer-blade', undefined, {
    [itemId]: { ...item, fame: 40 }
  })
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const saved = { ...entry, enabled: false }
  const origin = await listen(t, { details, labItems: managedCatalog(saved), ...engine.options })
  async function readCatalog() {
    const response = await fetch(new URL('/lab/enchant-options?includeRareArtifacts=true', origin))
    assert.equal(response.headers.get('cache-control'), 'no-store')

    return (await response.json()).simulatorCatalog
  }

  const hidden = await readCatalog()
  assert.ok(!hidden.artifacts.RED.some((item: Item) => item.id === id))
  assert.deepEqual(hidden.hiddenArtifacts, { RED: [option], BLUE: [], GREEN: [] })
  const result = await simulate(origin, path, { equipment: [], artifacts: { RED: id } })
  assert.equal(result.status, 200)
  assert.equal(result.body.simulated.value, 1802)
  const worn = original.creature.creature as Item
  assert.deepEqual(engine.requests[0]!.input.simulation?.creature, {
    ...worn,
    artifact: [{ slotColor: 'RED', ...item }, ...(worn.artifact as Item[]).slice(1)]
  })
  const wrong = await simulate(origin, path, { equipment: [], artifacts: { GREEN: id } })
  assert.equal(wrong.status, 400)

  saved.enabled = true
  const shown = await readCatalog()
  assert.deepEqual(
    shown.artifacts.RED.filter((item: Item) => item.id === id),
    [option]
  )
  assert.deepEqual(shown.hiddenArtifacts.RED, [])
})

test('카탈로그의 아티팩트로 바꾸고 다른 색을 해제하면 전체 배열, 아이템 상세와 명성이 함께 바뀐다', async (t) => {
  const item = { itemId: 'b'.repeat(32), itemName: '합성 붉은 아티팩트', itemRarity: '레전더리' }
  const entry = simulatorCatalogItemSchema.parse({
    id: 'red',
    kind: 'artifact',
    ...item,
    enabled: true,
    status: 'ready',
    scopes: [{ slotColor: 'RED' }]
  })
  const detail = { ...item, fame: 110 }
  const { original, details, path } = fixture('dealer-blade', undefined, { [item.itemId]: detail })
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const origin = await listen(t, { details, labItems: managedCatalog(entry), ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    artifacts: { RED: 'red', BLUE: null }
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated.value, 1802)
  assert.deepEqual(response.body.fame, {
    baseline: WORN_FAME,
    simulated: WORN_FAME + 110 - 65 - 65
  })
  const { input } = engine.requests[0]!
  const [red, blue, green] = (original.creature.creature as Item).artifact as Item[]
  assert.deepEqual(input.simulation?.creature, {
    ...(original.creature.creature as Item),
    artifact: [{ slotColor: 'RED', ...item }, green]
  })
  assert.deepEqual(input.items[item.itemId], detail)
  for (const old of [red, blue]) {
    const id = String(old?.itemId)
    assert.deepEqual(input.items[id], original.items[id])
  }

  const wrongColor = await simulate(origin, path, { equipment: [], artifacts: { BLUE: 'red' } })
  assert.deepEqual(wrongColor, { status: 400, body: { error: { code: INVALID_REQUEST } } })
})

test('수치 미정 아티팩트를 선택하면 점수 엔진에 원본만 보내고 예상 점수와 명성을 비운다', async (t) => {
  const pending = simulatorCatalogItemSchema.parse({
    id: 'pending-green',
    kind: 'artifact',
    itemId: null,
    itemName: null,
    itemRarity: '레전더리',
    enabled: true,
    status: 'pending',
    scopes: [{ slotColor: 'GREEN' }]
  })
  const { details, path } = fixture('dealer-blade')
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const origin = await listen(t, { details, labItems: managedCatalog(pending), ...engine.options })
  const response = await simulate(origin, path, {
    equipment: [],
    artifacts: { GREEN: pending.id, RED: null },
    legendarySwitching: 3
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.baseline.value, 1741)
  assert.equal(response.body.simulated, null)
  assert.deepEqual(response.body.fame, { baseline: WORN_FAME, simulated: null })
  assert.deepEqual(response.body.meta, {
    pendingArtifacts: ['GREEN'],
    legendarySwitching: { count: 3, status: 'pending' }
  })
  assert.equal(engine.requests[0]!.input.simulation, undefined)
})

test('아티팩트만 운영 목록에 저장했을 때도 기본 엠블렘과 플래티넘을 조회하고 기본 엠블렘을 계산한다', async (t) => {
  const artifact = simulatorCatalogItemSchema.parse({
    id: 'pending-green',
    kind: 'artifact',
    itemId: null,
    itemName: null,
    itemRarity: '레전더리',
    enabled: true,
    status: 'pending',
    scopes: [{ slotColor: 'GREEN' }]
  })
  const entry = simulatorCatalogSeed().find(
    ({ kind, scopes }) =>
      kind === 'emblem' && scopes.some(({ slotColor }) => slotColor === '붉은빛')
  )
  assert.ok(entry?.itemId && entry.itemName)
  const { id, itemId, itemName, itemRarity } = entry
  const item = { itemId, itemName, itemRarity }
  const { details, path, payloads } = fixture('dealer-blade', undefined, { [itemId]: item })
  const headgear = itemOf(avatarOf(payloads), 'HEADGEAR')
  headgear.emblems = []
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const origin = await listen(t, { details, labItems: managedCatalog(artifact), ...engine.options })

  const options = await fetch(new URL('/lab/enchant-options', origin))
  assert.equal(options.status, 200)
  const { simulatorCatalog } = await options.json()
  assert.ok(simulatorCatalog.emblems.붉은빛.some((option: Item) => option.id === id))
  assert.ok(simulatorCatalog.platinum.normal.length > 0)
  assert.ok(simulatorCatalog.platinum.buff.length > 0)
  assert.equal(simulatorCatalog.artifacts.GREEN[0]?.id, artifact.id)

  const response = await simulate(origin, path, {
    equipment: [],
    avatarEmblems: [{ slotId: 'HEADGEAR', slotNo: 1, optionId: id }]
  })
  assert.equal(response.status, 200)
  assert.equal(response.body.simulated?.value, 1802)
  assert.deepEqual(engine.requests[0]!.input.simulation?.avatar, [
    { ...headgear, emblems: [{ slotNo: 1, slotColor: '붉은빛', ...item }] }
  ])
})

test('유니크와 레전더리 스위칭 합계가 12 이하면 유니크 변경만 계산하고 초과하면 거절한다', async (t) => {
  const { details, path, payloads } = fixture('dealer-blade')
  const registered = (payloads.buff_equipment.skill as Item).buff as Item
  const [equipment] = registered.equipment as Item[]
  registered.equipment = [{ ...equipment, slotId: 'WEAPON', itemName: '짙은 심연의 편린 무기' }]
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const origin = await listen(t, { details, ...engine.options })

  const worn = await simulate(origin, path, { equipment: [], legendarySwitching: 11 })
  assert.equal(worn.status, 200)
  assert.equal(worn.body.simulated.value, worn.body.baseline.value)
  assert.deepEqual(worn.body.meta, { legendarySwitching: { count: 11, status: 'pending' } })
  assert.equal(engine.requests[0]!.input.simulation, undefined)

  const changed = await simulate(origin, path, {
    equipment: [],
    switchingEquipment: 2,
    legendarySwitching: 10
  })
  assert.equal(changed.status, 200)
  assert.deepEqual(engine.requests[1]!.input.simulation, {
    equipment: [],
    buff: { switchingEquipment: 2 }
  })

  for (const request of [
    { legendarySwitching: 12 },
    { switchingEquipment: 3, legendarySwitching: 10 }
  ]) {
    const response = await simulate(origin, path, { equipment: [], ...request })
    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
  }
  assert.equal(engine.requests.length, 2)
})

test('버퍼와 버프 강화 스킬을 배우지 않은 딜러는 레전더리 스위칭 수를 바꿀 수 없다', async (t) => {
  const buffer = fixture('buffer-muse')
  const dealer = fixture('dealer-blade')
  buffSkillInfo(dealer.payloads).skillId = 'not-learned'
  const engine = scoring(versionedEngine(CATALOG_ENGINE))

  for (const { details, path } of [buffer, dealer]) {
    const origin = await listen(t, { details, ...engine.options })
    const response = await simulate(origin, path, { equipment: [], legendarySwitching: 0 })
    assert.deepEqual(response, { status: 400, body: { error: { code: INVALID_REQUEST } } })
  }
  assert.equal(engine.requests.length, 0)
})

test('주스탯 제한 엠블렘의 주스탯을 모르면 점수를 비우고 레전더리 스위칭 상태를 유지한다', async (t) => {
  const entry = simulatorCatalogItemSchema.parse({
    id: 'emblem-red',
    kind: 'emblem',
    itemId: 'b'.repeat(32),
    itemName: '합성 붉은빛 엠블렘',
    itemRarity: '유니크',
    enabled: true,
    status: 'ready',
    scopes: [{ slotColor: '붉은빛', mainStat: '힘' }]
  })
  const { details, path, payloads } = fixture('dealer-blade')
  for (const part of payloads.equipment.equipment as Item[]) {
    part.amplificationName = null
  }
  const engine = scoring(() => null)
  const origin = await listen(t, { details, labItems: managedCatalog(entry), ...engine.options })
  const avatarEmblems = [{ slotId: 'HEADGEAR', slotNo: 1, optionId: entry.id }]

  const response = await simulate(origin, path, {
    equipment: [],
    avatarEmblems,
    legendarySwitching: 1
  })

  assert.deepEqual(response, {
    status: 200,
    body: {
      baseline: null,
      simulated: null,
      fame: NO_FAME,
      meta: { legendarySwitching: { count: 1, status: 'pending' } }
    }
  })
  assert.equal(engine.requests.length, 1)
  assert.equal(engine.requests[0]!.input.simulation, undefined)
})

test('다색에만 주스탯 제한이 있는 엠블렘을 붉은빛 소켓에 넣으면 주스탯 조회 없이 계산한다', async (t) => {
  const emblem = { itemId: 'b'.repeat(32), itemName: '합성 엠블렘', itemRarity: '유니크' }
  const entry = simulatorCatalogItemSchema.parse({
    id: 'red-or-multicolor',
    kind: 'emblem',
    ...emblem,
    enabled: true,
    status: 'ready',
    scopes: [{ slotColor: '붉은빛' }, { slotColor: '다색', mainStat: '힘' }]
  })
  const { details, path, payloads } = fixture('dealer-blade', undefined, {
    [emblem.itemId]: emblem
  })
  for (const part of payloads.equipment.equipment as Item[]) {
    part.amplificationName = null
  }
  const reply = versionedEngine(CATALOG_ENGINE)
  const engine = scoring((request) =>
    request.input.simulation === undefined ? null : reply(request)
  )
  const origin = await listen(t, { details, labItems: managedCatalog(entry), ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    avatarEmblems: [{ slotId: 'HEADGEAR', slotNo: 1, optionId: entry.id }]
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated?.value, 1802)
  assert.equal(engine.requests.length, 1)
  const [headgear] = engine.requests[0]!.input.simulation!.avatar!
  assert.deepEqual(
    (headgear!.emblems as Item[]).find(({ slotNo }) => slotNo === 1),
    {
      slotNo: 1,
      slotColor: '붉은빛',
      ...emblem
    }
  )
})

test('카탈로그에서 고른 아이템 상세가 없어도 레전더리 스위칭 상태를 유지한다', async (t) => {
  const entry = simulatorCatalogItemSchema.parse({
    id: 'red',
    kind: 'artifact',
    itemId: 'b'.repeat(32),
    itemName: '합성 붉은 아티팩트',
    itemRarity: '유니크',
    enabled: true,
    status: 'ready',
    scopes: [{ slotColor: 'RED' }]
  })
  const { details, path } = fixture('dealer-blade')
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const origin = await listen(t, { details, labItems: managedCatalog(entry), ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    artifacts: { RED: entry.id },
    legendarySwitching: 0
  })

  assert.deepEqual(response, {
    status: 200,
    body: {
      baseline: null,
      simulated: null,
      fame: NO_FAME,
      meta: { legendarySwitching: { count: 0, status: 'pending' } }
    }
  })
  assert.equal(engine.requests.length, 0)
})

test('끝 스펙 적용 후 일반 소켓을 해제하고 일반 플래티넘과 버프 강화 플래티넘을 따로 바꾼다', async (t) => {
  const item = {
    itemId: 'b'.repeat(32),
    itemName: '합성 플래티넘 엠블렘',
    itemRarity: '유니크'
  }
  const { payloads, details, path } = fixture('buffer-muse', undefined, {
    ...emblemDetails,
    [item.itemId]: item
  })
  const buff = (payloads.buff_avatar.skill as Item).buff as Item
  const registered = itemOf(buff.avatar as Item[], 'JACKET')
  const originalEmblems = registered.emblems as Item[]
  const wornPants = itemOf(avatarOf(payloads), 'PANTS')
  const [, ...spiritEmblems] = wornPants.emblems as Item[]
  assert.equal(spiritEmblems.length, 2)
  buff.avatar = [registered]
  const { jobId, jobGrowId } = payloads.basic
  const scope = { jobId, jobGrowId, role: 'buffer' }
  const catalogItem = simulatorCatalogItemSchema.parse({
    id: 'muse',
    kind: 'platinum',
    ...item,
    enabled: true,
    status: 'ready',
    scopes: [
      { ...scope, usage: 'normal' },
      { ...scope, usage: 'buff' }
    ]
  })
  const otherJob = simulatorCatalogItemSchema.parse({
    ...catalogItem,
    id: 'other',
    scopes: [{ ...scope, jobGrowId: 'c'.repeat(32), usage: 'buff' }]
  })
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const origin = await listen(t, {
    details,
    labItems: managedCatalog(catalogItem, otherJob),
    ...engine.options
  })
  const response = await simulate(origin, path, {
    equipment: [],
    avatarPreset: 'best',
    avatarEmblems: [
      { slotId: 'HEADGEAR', slotNo: 1, optionId: null },
      { slotId: 'JACKET', slotNo: 1, optionId: catalogItem.id }
    ],
    buffPlatinum: { JACKET: null, PANTS: catalogItem.id }
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated?.value, 1802)
  const { input } = engine.requests[0]!
  const wornAvatar = bySlot(input.simulation!.avatar!)
  assert.equal(
    (wornAvatar.HEADGEAR!.emblems as Item[]).some(({ slotNo }) => slotNo === 1),
    false
  )
  const platinum = { slotNo: 1, slotColor: '플래티넘', ...item }
  assert.deepEqual(
    (wornAvatar.JACKET!.emblems as Item[]).find(({ slotNo }) => slotNo === 1),
    platinum
  )
  const buffAvatar = bySlot(input.simulation!.buff!.avatar!)
  assert.deepEqual(buffAvatar.JACKET, { ...registered, emblems: originalEmblems.slice(1) })
  assert.deepEqual(buffAvatar.PANTS, { ...wornPants, emblems: [platinum, ...spiritEmblems] })
  assert.deepEqual(input.items[item.itemId], item)
  assert.ok(Object.hasOwn(input.items, String(originalEmblems[0]?.itemId)))

  const foreign = await simulate(origin, path, {
    equipment: [],
    buffPlatinum: { JACKET: otherJob.id }
  })
  assert.deepEqual(foreign, { status: 400, body: { error: { code: INVALID_REQUEST } } })
})

test('버프 강화에 하의를 처음 등록하면 착용 하의에서 해제한 2번 엠블렘은 되살아나지 않는다', async (t) => {
  const item = {
    itemId: 'b'.repeat(32),
    itemName: '합성 버프 강화 플래티넘 엠블렘',
    itemRarity: '유니크'
  }
  const entry = simulatorCatalogItemSchema.parse({
    id: 'buff-platinum',
    kind: 'platinum',
    ...item,
    enabled: true,
    status: 'ready',
    scopes: [{ usage: 'buff' }]
  })
  const { payloads, details, path } = fixture('buffer-muse', undefined, { [item.itemId]: item })
  const buff = (payloads.buff_avatar.skill as Item).buff as Item
  buff.avatar = (buff.avatar as Item[]).filter(({ slotId }) => slotId !== 'PANTS')
  const pants = itemOf(avatarOf(payloads), 'PANTS')
  const emblems = pants.emblems as Item[]
  assert.ok(emblems.some(({ slotNo, itemId }) => slotNo === 2 && itemId != null))
  const third = emblems.find(({ slotNo }) => slotNo === 3)
  assert.ok(third)
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const origin = await listen(t, { details, labItems: managedCatalog(entry), ...engine.options })

  const response = await simulate(origin, path, {
    equipment: [],
    avatarEmblems: [{ slotId: 'PANTS', slotNo: 2, optionId: null }],
    buffPlatinum: { PANTS: entry.id }
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated?.value, 1802)
  const { avatar, buff: simulatedBuff } = engine.requests[0]!.input.simulation!
  assert.deepEqual(
    bySlot(avatar!).PANTS?.emblems,
    emblems.filter(({ slotNo }) => slotNo !== 2)
  )
  assert.deepEqual(bySlot(simulatedBuff!.avatar!).PANTS, {
    ...pants,
    emblems: [{ slotNo: 1, slotColor: '플래티넘', ...item }, third]
  })
})

test('카탈로그 엠블렘을 같은 색의 빈 소켓에 넣고 다른 색이나 비활성 항목은 거절한다', async (t) => {
  const emblem = { itemId: 'b'.repeat(32), itemName: '합성 붉은빛 엠블렘', itemRarity: '유니크' }
  const item = simulatorCatalogItemSchema.parse({
    id: 'emblem-red',
    kind: 'emblem',
    ...emblem,
    enabled: true,
    status: 'ready',
    scopes: [{ slotColor: '붉은빛' }]
  })
  const hidden = { ...item, id: 'hidden', enabled: false }
  const { details, path, payloads } = fixture('dealer-blade', undefined, {
    [emblem.itemId]: emblem
  })
  const headgear = itemOf(payloads.avatar.avatar as Item[], 'HEADGEAR')
  headgear.emblems = []
  const engine = scoring(versionedEngine(CATALOG_ENGINE))
  const origin = await listen(t, {
    details,
    labItems: managedCatalog(item, hidden),
    ...engine.options
  })
  const avatarEmblems = [{ slotId: 'HEADGEAR', slotNo: 1, optionId: item.id }]
  const valid = await simulate(origin, path, { equipment: [], avatarEmblems })

  assert.equal(valid.status, 200)
  assert.deepEqual(engine.requests[0]!.input.simulation?.avatar, [
    { ...headgear, emblems: [{ slotNo: 1, slotColor: '붉은빛', ...emblem }] }
  ])
  for (const change of [
    { ...avatarEmblems[0], slotId: 'FACE' },
    { ...avatarEmblems[0], slotId: 'UNKNOWN' },
    { ...avatarEmblems[0], slotNo: 3 },
    { ...avatarEmblems[0], optionId: hidden.id }
  ]) {
    const invalid = await simulate(origin, path, { equipment: [], avatarEmblems: [change] })
    assert.equal(invalid.status, 400)
  }
  assert.equal(engine.requests.length, 1)
})

test('0.24.0 이전 엔진의 아티팩트와 버프 강화 아바타 계산 결과를 사용하지 않는다', async (t) => {
  const { details, path } = fixture('buffer-muse')
  const engine = scoring(versionedEngine('dnfscore-native 0.23.0'))
  const origin = await listen(t, { details, ...engine.options })

  for (const change of [{ artifacts: { RED: null } }, { buffPlatinum: { JACKET: null } }]) {
    const response = await simulate(origin, path, { equipment: [], ...change })
    assert.deepEqual(scoresOf(response), { status: 200, body: { baseline: null, simulated: null } })
  }
})

test('실제 0.24.0 엔진에서 크리쳐 아티팩트와 버프 강화 플래티넘을 해제하면 점수가 내려간다', {
  skip: !realEngineSupports({ artifacts: true, buffAvatar: true }),
  timeout: 60_000
}, async (t) => {
  const { details, path } = fixture('buffer-muse')
  const origin = await listen(t, { details, scoreLibraryPath: REAL_SCORE_LIBRARY_PATH })
  for (const change of [{ artifacts: { RED: null } }, { buffPlatinum: { JACKET: null } }]) {
    const response = await simulate(origin, path, { equipment: [], ...change })
    assert.equal(response.status, 200)
    assert.ok(response.body.simulated?.value > 0)
    assert.ok(response.body.simulated.value < response.body.baseline.value)
  }
})

test('해방 무기 개방률의 양 끝과 태초 레거시 완료 무기를 엔진 입력에 반영한다', async (t) => {
  for (const release of [0, 100]) {
    const { engine, response } = await weaponSimulation(t, wornPendingRelease, { release })
    assert.equal(response.status, 200)
    const weapon = bySlot(engine.requests[0]!.input.simulation!.equipment).WEAPON
    assert.deepEqual(weapon?.weaponRelease, { value: release })
    assert.equal(weapon?.itemId, release === 0 ? BEAMSWORD_PENDING : BEAMSWORD_RELEASE)
  }

  const { engine, response } = await weaponSimulation(t, wornWeapon({}), {
    variantId: GREATSWORD_TUNED,
    tune: null,
    release: null
  })
  assert.equal(response.status, 200)
  const completed = bySlot(engine.requests[0]!.input.simulation!.equipment).WEAPON
  assert.equal(completed?.itemId, GREATSWORD_TUNED)
  assert.equal(completed?.itemName, '검은 질병의 특형 - 호위무신의 운검')
  assert.deepEqual(completed?.tune, [{ level: 0 }])
  assert.equal(completed?.weaponRelease, undefined)
})

test('카탈로그 응답에 공개한 항목만 보이고 운영 목록의 모든 항목을 숨겨도 기본값으로 되돌아가지 않는다', async (t) => {
  const ready = simulatorCatalogItemSchema.parse({
    id: 'red',
    kind: 'artifact',
    itemId: 'a'.repeat(32),
    itemName: '합성 붉은 아티팩트',
    itemRarity: '유니크',
    status: 'ready',
    enabled: true,
    scopes: [{ slotColor: 'RED' }]
  })
  const pending = simulatorCatalogItemSchema.parse({
    ...ready,
    id: 'pending',
    itemId: null,
    itemName: null,
    itemRarity: '레전더리',
    status: 'pending',
    scopes: [{ slotColor: 'BLUE' }]
  })
  const disabled = { ...ready, id: 'disabled', enabled: false }
  const unique = simulatorArtifactDefaults().filter(({ itemRarity }) => itemRarity === '유니크')
  const hiddenSeed = [...simulatorCatalogSeed(), ...unique].map((entry) => ({
    ...entry,
    enabled: false
  }))
  const entries = [ready, pending, disabled, ...hiddenSeed]
  const origin = await listen(t, { labItems: managedCatalog(...entries) })
  const options = await fetch(new URL('/lab/enchant-options', origin))
  assert.equal(options.status, 200)
  const { slots, slotItems, simulatorCatalog } = await options.json()

  assert.deepEqual(slots, [])
  assert.deepEqual(slotItems, [])
  assert.deepEqual(simulatorCatalog.artifacts, {
    RED: [
      {
        id: ready.id,
        itemId: ready.itemId,
        itemName: ready.itemName,
        itemRarity: ready.itemRarity,
        status: 'ready'
      }
    ],
    BLUE: [
      { id: pending.id, itemId: null, itemName: null, itemRarity: '레전더리', status: 'pending' }
    ],
    GREEN: []
  })
  assert.deepEqual(simulatorCatalog.platinum, { normal: [], buff: [] })
  assert.ok(
    Object.values(simulatorCatalog.emblems).every(
      (items) => Array.isArray(items) && items.length === 0
    )
  )

  const hiddenOrigin = await listen(t, { labItems: managedCatalog(disabled, ...hiddenSeed) })
  const hidden = await fetch(new URL('/lab/enchant-options', hiddenOrigin))
  const body = await hidden.json()
  assert.deepEqual(body.simulatorCatalog.artifacts, { RED: [], BLUE: [], GREEN: [] })
  assert.equal('hiddenArtifacts' in body.simulatorCatalog, false)
  assert.deepEqual(body.simulatorCatalog.platinum, { normal: [], buff: [] })
  assert.ok(
    Object.values(body.simulatorCatalog.emblems).every(
      (items) => Array.isArray(items) && items.length === 0
    )
  )
})

test('같은 색상에 주스탯 제한 없는 범위가 함께 있으면 주스탯 조회 없이 엠블렘을 적용한다', async (t) => {
  const emblem = {
    itemId: 'e'.repeat(32),
    itemName: '찬란한 붉은빛 엠블렘[공용]',
    itemRarity: '유니크'
  }
  const item = simulatorCatalogItemSchema.parse({
    id: 'emblem-red-mixed',
    kind: 'emblem',
    ...emblem,
    status: 'ready',
    enabled: true,
    scopes: [{ slotColor: '붉은빛' }, { slotColor: '붉은빛', mainStat: '힘' }]
  })
  const { details, path, payloads } = fixture('dealer-blade', undefined, {
    [emblem.itemId]: emblem
  })
  const headgear = itemOf(payloads.avatar.avatar as Item[], 'HEADGEAR')
  headgear.emblems = []
  const baseEngine = versionedEngine(CATALOG_ENGINE)
  const engine = scoring((request) => {
    if (request.input.simulation === undefined) {
      return null
    }

    return baseEngine(request)
  })
  const origin = await listen(t, {
    details,
    labItems: managedCatalog(item),
    ...engine.options
  })

  const response = await simulate(origin, path, {
    equipment: [],
    avatarEmblems: [{ slotId: 'HEADGEAR', slotNo: 1, optionId: item.id }]
  })

  assert.equal(response.status, 200)
  assert.equal(response.body.simulated?.value, 1802)
  assert.deepEqual(engine.requests[0]!.input.simulation?.avatar, [
    { ...headgear, emblems: [{ slotNo: 1, slotColor: '붉은빛', ...emblem }] }
  ])
})
