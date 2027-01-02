import { simulatorCatalogItemSchema } from '@dfragon/lib/simulator-catalog'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { createNeopleClientForTest } from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import type {
  ScoreEngineResult,
  ScoreExplanation
} from '@dfragon/server-core/domain/score/index.js'
import type {
  ScoreWorker,
  ScoreWorkerRequest
} from '@dfragon/server-core/infrastructure/score/index.js'
import {
  payloadsFromEngineInput,
  readEngineInput
} from '@dfragon/server-core/test/score-fixtures.js'
import type { SkillRatesInput, SkillRatesModule } from '../src/application/skill-rates/ports.js'
import type { SkillRates, SkillRatesJob } from '../src/domain/skill-rates/index.js'
import { createNeopleSkillDetail } from '../src/infrastructure/neople/index.js'
import { type ApiHttpAppOptions, createApiHttpApp } from '../src/runtime/api-app.js'

// Hono app handle을 만들면 global Response가 바뀐다. 가짜 Neople 응답은 실제 fetch가 돌려주는 원래 class로 만든다.
const NativeResponse = globalThis.Response

const SKILL_DETAIL_PATH = /^\/df\/skills\/([^/]+)\/([^/]+)$/

// 합성 스킬 ID와 표다. 실제 스킬 계산 모듈을 열지 않고, 가짜 모듈이 이 값으로 답한다.
const FIRST_SKILL = '0f1a2b3c4d5e6f708192a3b4c5d6e7f8'
const SECOND_SKILL = '1f2e3d4c5b6a79880716253443526170'
const RATES: SkillRates = {
  version: '0.2.0',
  weapon: '광검',
  rows: [
    {
      skillId: FIRST_SKILL,
      name: '스킬1',
      requiredLevel: 15,
      learnedLevel: 46,
      level: 48,
      coefficient: 120000,
      cooldown: 8,
      perCooldown: 13800,
      breakdown: {
        attacks: [
          { coefficient: 10000, hits: 2, repeatSeconds: 10 },
          { coefficient: 30000, hits: 1 }
        ],
        multipliers: [
          { kind: 'skill', name: '스킬 강화', rate: 1.6 },
          { kind: 'passive', name: '패시브1', rate: 1.5 }
        ],
        cooldown: {
          baseName: '기본 쿨타임',
          base: 10,
          steps: [{ name: '정보창 쿨타임 감소', change: -0.2, seconds: 8 }],
          seconds: 8,
          divisor: 8
        }
      }
    },
    {
      skillId: SECOND_SKILL,
      name: '스킬2',
      requiredLevel: 20,
      learnedLevel: 1,
      level: 1,
      coefficient: 3000,
      cooldown: null,
      perCooldown: null,
      breakdown: null
    }
  ]
}

function dealer() {
  const original = readEngineInput('dealer-blade')
  const payloads: CharacterPayloads = payloadsFromEngineInput(original)
  const job = payloads.basic as unknown as SkillRatesJob
  const details: ApiHttpAppOptions['details'] = {
    fetchDetails: async () => payloads,
    catalog: new CatalogService(async (itemIds) => {
      const found = itemIds.flatMap((itemId) => {
        const data = original.items[itemId]

        if (data === undefined) {
          return []
        }

        return [[itemId, data] as const]
      })

      return new Map(found)
    })
  }

  return { original, details, jobId: job.jobId, jobGrowId: job.jobGrowId }
}

/** Neople 스킬 상세 경로만 흉내 내고, 받은 요청의 skillId를 남긴다. */
function neopleSkills(
  failing: ReadonlySet<string> = new Set(),
  fields: Readonly<Record<string, Record<string, unknown>>> = {}
) {
  const requested: string[] = []
  const transport = async (request: Request) => {
    const match = SKILL_DETAIL_PATH.exec(new URL(request.url).pathname)
    assert.notEqual(match, null, request.url)
    const [, jobId, skillId] = match!
    requested.push(skillId!)

    if (failing.has(skillId!)) {
      return NativeResponse.json({ error: { status: 500, code: 'DNF999' } }, { status: 500 })
    }

    return NativeResponse.json({ jobId, skillId, name: `스킬 ${skillId}`, ...fields[skillId!] })
  }
  const fetchSkillDetail = createNeopleSkillDetail(
    createNeopleClientForTest('fixture', { fetch: transport })
  )

  return { requested, fetchSkillDetail }
}

function skillModule(skillIds: readonly string[] | null, rates: SkillRates | null = RATES) {
  const jobs: SkillRatesJob[] = []
  const inputs: SkillRatesInput[] = []
  const module: SkillRatesModule = {
    requirements: async (job) => {
      jobs.push(job)

      if (skillIds === null) {
        return null
      }

      return { jobId: job.jobId, skillIds }
    },
    calculate: async (input) => {
      inputs.push(input)

      return rates
    }
  }

  return { jobs, inputs, module }
}

async function listen(t: TestContext, options: Partial<ApiHttpAppOptions>) {
  const { app } = await createApiHttpApp({
    search: { searchCharacters: async () => assert.fail('검색을 부르면 안 된다') },
    details: {
      fetchDetails: async () => assert.fail('상세 조회를 부르면 안 된다'),
      catalog: new CatalogService(async () => new Map())
    },
    todayGrade: { fetchShopGrade: async () => assert.fail('오늘의 등급을 부르면 안 된다') },
    writeAccessLog: () => undefined,
    ...options
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')

  return await app.getUrl()
}

const NO_CHANGES = { equipment: [] }

async function skillRates(origin: string, characterId: string, body: unknown = NO_CHANGES) {
  const response = await fetch(new URL(`/characters/siroco/${characterId}/skill-rates`, origin), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })

  const responseBody = await response.json()

  return { status: response.status, body: responseBody }
}

/** 가짜 Neople 응답의 스킬 이름으로 만든 응답의 스킬 목록이다. */
function jobSkills(skillIds: readonly string[]) {
  return skillIds.map((skillId) => ({ skillId, name: `스킬 ${skillId}` }))
}

const UNCHANGED = {
  baseline: RATES,
  simulated: RATES,
  skills: jobSkills([FIRST_SKILL, SECOND_SKILL])
}

test('바꾼 것이 없으면 Neople 스킬 상세를 받아 캐릭터 원문으로 한 번 계산하고, 그 표를 지금과 바꾼 뒤 표로 응답한다', async (t) => {
  const { original, details, jobId, jobGrowId } = dealer()
  const neople = neopleSkills()
  const calculator = skillModule([FIRST_SKILL, SECOND_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await skillRates(origin, 'first')

  assert.deepEqual(response, { status: 200, body: { skillRates: UNCHANGED } })
  assert.deepEqual(neople.requested.toSorted(), [FIRST_SKILL, SECOND_SKILL].toSorted())
  assert.deepEqual(calculator.jobs, [{ jobId, jobGrowId }])
  assert.equal(calculator.inputs.length, 1)
  assert.deepEqual(calculator.inputs[0], {
    character: original,
    skills: {
      [FIRST_SKILL]: { jobId, skillId: FIRST_SKILL, name: `스킬 ${FIRST_SKILL}` },
      [SECOND_SKILL]: { jobId, skillId: SECOND_SKILL, name: `스킬 ${SECOND_SKILL}` }
    }
  })
})

test('같은 전직의 다른 캐릭터를 요청하면 보관한 스킬 상세를 써 Neople 스킬 요청을 다시 보내지 않는다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const calculator = skillModule([FIRST_SKILL, SECOND_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  await skillRates(origin, 'first')
  const response = await skillRates(origin, 'second')

  assert.deepEqual(response, { status: 200, body: { skillRates: UNCHANGED } })
  assert.equal(neople.requested.length, 2)
  assert.deepEqual(calculator.inputs[1]?.skills, calculator.inputs[0]?.skills)
})

test('모듈이 전직을 지원하지 않으면 스킬 상세를 받지 않고 skillRates가 null이다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const calculator = skillModule(null)
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await skillRates(origin, 'first')

  assert.deepEqual(response, { status: 200, body: { skillRates: null } })
  assert.deepEqual(neople.requested, [])
  assert.deepEqual(calculator.inputs, [])
})

test('스킬 상세 요청이 하나라도 실패하면 skillRates가 null이고, 다음 요청은 실패한 상세만 다시 받는다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills(new Set([SECOND_SKILL]))
  const calculator = skillModule([FIRST_SKILL, SECOND_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const first = await skillRates(origin, 'first')
  const second = await skillRates(origin, 'first')

  assert.deepEqual(first, { status: 200, body: { skillRates: null } })
  assert.deepEqual(second, { status: 200, body: { skillRates: null } })
  assert.deepEqual(calculator.inputs, [])
  assert.deepEqual(
    neople.requested.toSorted(),
    [FIRST_SKILL, SECOND_SKILL, SECOND_SKILL].toSorted()
  )
})

test('모듈이 계산을 건너뛰면 skillRates가 null이다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const calculator = skillModule([FIRST_SKILL], null)
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await skillRates(origin, 'first')

  assert.deepEqual(response, { status: 200, body: { skillRates: null } })
  assert.equal(calculator.inputs.length, 1)
})

test('모듈을 넘기지 않으면 Neople 스킬 요청 없이 skillRates가 null이다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail }
  })

  const response = await skillRates(origin, 'first')

  assert.deepEqual(response, { status: 200, body: { skillRates: null } })
  assert.deepEqual(neople.requested, [])
})

test('캐릭터를 찾지 못하면 상세 조회와 같은 실패 응답이다', async (t) => {
  const neople = neopleSkills()
  const calculator = skillModule([FIRST_SKILL])
  const origin = await listen(t, {
    details: {
      fetchDetails: async () => {
        throw new CharacterDetailFailure('notFound')
      },
      catalog: new CatalogService(async () => new Map())
    },
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await skillRates(origin, 'missing')

  assert.equal(response.status, 404)
  assert.equal(response.body.error.code, 'CHARACTER_NOT_FOUND')
  assert.deepEqual(neople.requested, [])
  assert.deepEqual(calculator.jobs, [])
})

// 서약 결정 여덟 개를 조율 3단계로 올리면 결정마다 30점씩 서약 세트 포인트가 늘어 865점(레어 Ⅱ)이 1105점(레어 Ⅴ)이 된다.
// 장비 세트는 그대로 1945점에 서약에서 605점을 끌어와 태초다.
const TUNED_CRYSTALS = {
  equipment: [],
  oath: [0, 1, 2, 3, 4, 5, 6, 7].map((slotNo) => ({ slotNo, tune: 3 }))
}

function oathOf(character: SkillRatesInput['character']) {
  return (
    character.oath as { oath: { crystal: { slotNo: number; tune: unknown }[]; setInfo: unknown } }
  ).oath
}

test('장비를 바꾸면 바꾼 캐릭터를 실제 착용 캐릭터와 함께 한 번 더 계산해 바꾼 뒤 표로 응답한다', async (t) => {
  const { original, details } = dealer()
  const neople = neopleSkills()
  const simulatedRates: SkillRates = { ...RATES, rows: RATES.rows.slice(1) }
  const inputs: SkillRatesInput[] = []
  const module: SkillRatesModule = {
    requirements: async (job) => ({ jobId: job.jobId, skillIds: [FIRST_SKILL] }),
    calculate: async (input) => {
      inputs.push(input)

      if (input.worn === undefined) {
        return RATES
      }

      return simulatedRates
    }
  }
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module }
  })

  const response = await skillRates(origin, 'first', TUNED_CRYSTALS)

  assert.deepEqual(response, {
    status: 200,
    body: {
      skillRates: { baseline: RATES, simulated: simulatedRates, skills: jobSkills([FIRST_SKILL]) }
    }
  })
  assert.equal(inputs.length, 2)
  const simulated = inputs.find((input) => input.worn !== undefined)
  assert.ok(simulated)
  assert.deepEqual(simulated.worn, original)
  const oath = oathOf(simulated.character)
  assert.deepEqual(
    oath.crystal.filter(({ slotNo }) => slotNo < 8).map(({ tune }) => tune),
    Array.from({ length: 8 }, () => ({ level: 3, setPoint: 115 }))
  )
  assert.equal((oath.setInfo as { setRarityName: string }).setRarityName, '레어 Ⅴ')
  const equipment = simulated.character.equipment as {
    setItemInfo: { setItemRarityName: string }[]
  }
  assert.deepEqual(
    equipment.setItemInfo.map(({ setItemRarityName }) => setItemRarityName),
    ['태초']
  )
})

test('착용 무기가 없어 지금 표가 없어도 바꾼 장비로 계산해 바꾼 뒤 표만 응답한다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const module: SkillRatesModule = {
    requirements: async (job) => ({ jobId: job.jobId, skillIds: [FIRST_SKILL] }),
    calculate: async (input) => {
      if (input.worn === undefined) {
        return null
      }

      return RATES
    }
  }
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module }
  })

  const response = await skillRates(origin, 'first', TUNED_CRYSTALS)

  assert.deepEqual(response, {
    status: 200,
    body: { skillRates: { baseline: null, simulated: RATES, skills: jobSkills([FIRST_SKILL]) } }
  })
})

test('GET은 바꾼 값 없이 지금 표만 skillRates로 응답한다', async (t) => {
  const { original, details } = dealer()
  const neople = neopleSkills()
  const calculator = skillModule([FIRST_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await fetch(new URL('/characters/siroco/first/skill-rates', origin))

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { skillRates: RATES })
  assert.deepEqual(
    calculator.inputs.map(({ character }) => character),
    [original]
  )
})

test('바꾼 캐릭터를 계산하지 못하면 지금 표만 응답한다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const module: SkillRatesModule = {
    requirements: async (job) => ({ jobId: job.jobId, skillIds: [FIRST_SKILL] }),
    calculate: async (input) => {
      if (input.worn === undefined) {
        return RATES
      }

      return null
    }
  }
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module }
  })

  const response = await skillRates(origin, 'first', TUNED_CRYSTALS)

  assert.deepEqual(response, {
    status: 200,
    body: { skillRates: { baseline: RATES, simulated: null, skills: jobSkills([FIRST_SKILL]) } }
  })
})

test('장비 시뮬레이터가 받지 않는 본문은 400 INVALID_SIMULATION_REQUEST다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const calculator = skillModule([FIRST_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await skillRates(origin, 'first', {
    equipment: [],
    oath: [{ slotNo: 0, tune: 9 }]
  })

  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'INVALID_SIMULATION_REQUEST')
})

const MODULE_INPUT = Symbol.for('dfragon.test.skillRatesModuleInput')

// 합성 모듈이다. 받은 입력을 globalThis에 남기고, version은 build-info.json과 다른 값으로 돌려준다.
const SYNTHETIC_MODULE = `
export const version = 'index-version'

export function requirements({ jobId }) {
  return { jobId, skillIds: ['${FIRST_SKILL}'] }
}

export function calculate(input) {
  globalThis[Symbol.for('dfragon.test.skillRatesModuleInput')] = input

  return { version: 'calculated-version', weapon: '광검', rows: ${JSON.stringify(RATES.rows.slice(0, 1))} }
}
`

const SYNTHETIC_BUILD_INFO = { version: '0.2.0', commit: 'synthetic-commit', profiles: [] }

async function moduleDirectory(t: TestContext, files: Readonly<Record<string, string>>) {
  const directory = await mkdtemp(join(tmpdir(), 'skill-rates-module-'))
  t.after(() => rm(directory, { recursive: true, force: true }))

  for (const [name, text] of Object.entries(files)) {
    await writeFile(join(directory, name), text)
  }

  return directory
}

const WORN_BOSS_STATS: ScoreExplanation = {
  factors: [{ key: 'example', label: '예시 항목', value: 15, entries: [{ value: 15 }] }],
  steps: [{ key: 'example', label: '예시 단계', value: 30 }]
}
const CHANGED_BOSS_STATS: ScoreExplanation = {
  factors: [{ key: 'example', label: '예시 항목', value: 20, entries: [{ value: 20 }] }],
  steps: [{ key: 'example', label: '예시 단계', value: 40 }]
}

const BOSS_ROW = {
  skillId: FIRST_SKILL,
  kind: 'cast',
  seconds: null,
  coefficient: 2_000,
  perCooldown: 200,
  damage: 125_000_000_000_000
}

const BOSS_DAMAGE = {
  version: '1',
  name: '예시 보스',
  maxHp: 1_000_000_000_000_000,
  estimated: true,
  incompleteEquipment: true,
  rows: [
    BOSS_ROW,
    {
      ...BOSS_ROW,
      kind: 'automatic',
      seconds: 5,
      coefficient: 250,
      perCooldown: 50,
      damage: 1
    }
  ]
}

const BOSS_MODULE_INPUT = Symbol.for('dfragon.test.bossModuleInput')

async function bossModuleDirectory(
  t: TestContext,
  bossDamage: unknown = BOSS_DAMAGE,
  version = '1'
) {
  return moduleDirectory(t, {
    'build-info.json': JSON.stringify(SYNTHETIC_BUILD_INFO),
    'index.js': `
export const version = 'index-version'
export const bossDamageVersion = ${JSON.stringify(version)}
export function requirements({ jobId }) {
  return { jobId, skillIds: ['${FIRST_SKILL}'] }
}
export function calculate(input) {
  const key = Symbol.for('dfragon.test.bossModuleInput')
  globalThis[key].push(input)
  const bossDamage = ${JSON.stringify(bossDamage)}
  if (input.bossStats && bossDamage === 'error') {
    throw new Error('보스 계산 실패')
  }
  return {
    weapon: '광검',
    rows: ${JSON.stringify(RATES.rows)},
    bossDamage,
    explanation: input.bossStats
  }
}
`
  })
}

function bossScoring(
  reply: (request: ScoreWorkerRequest) => unknown = ({ input }) => ({
    ...BOSS_SCORE,
    ...(input.simulation === undefined
      ? {}
      : { simulation: { ...BOSS_SCORE, explanation: CHANGED_BOSS_STATS } })
  })
) {
  const requests: ScoreWorkerRequest[] = []
  const spawnScoreWorker = (): ScoreWorker => {
    const events = new EventEmitter()

    return {
      postMessage: (request) => {
        assert.ok(request.calculator !== 'main_stat')
        requests.push(request)
        const result = reply(request)
        const resultText = result === null ? null : JSON.stringify(result)
        queueMicrotask(() =>
          events.emit('message', { kind: 'result', id: request.id, text: resultText })
        )
      },
      on: events.on.bind(events),
      terminate: async () => undefined
    }
  }

  return { requests, options: { scoreLibraryPath: '/example/score-library', spawnScoreWorker } }
}

const BOSS_SCORE: ScoreEngineResult = {
  calculator: 'equipment',
  versions: { package: 'score 0.21.0', rules_rev: 'example', bundle_id: 'example' },
  score: 150,
  skipped: null,
  approximate_score: null,
  approximate_source: null,
  warning: null,
  display: { role: 'dealer', switchingLevel: null, buff30: null, buff50: null },
  explanation: WORN_BOSS_STATS
}

async function bossOrigin(
  t: TestContext,
  scoring: ReturnType<typeof bossScoring>,
  data: unknown = BOSS_DAMAGE,
  version = '1',
  labItems?: ApiHttpAppOptions['labItems']
) {
  const { original, details } = dealer()
  const neople = neopleSkills(new Set(), { [FIRST_SKILL]: { type: 'active', requiredLevel: 15 } })
  const directory = await bossModuleDirectory(t, data, version)
  const moduleInputs: Array<{ bossStats?: ScoreExplanation }> = []
  Object.defineProperty(globalThis, BOSS_MODULE_INPUT, { value: moduleInputs, configurable: true })
  t.after(() => Reflect.deleteProperty(globalThis, BOSS_MODULE_INPUT))
  const origin = await listen(t, {
    ...scoring.options,
    details,
    labItems,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, moduleDirectory: directory }
  })

  return { origin, original, moduleInputs, neople }
}

test('장비와 스킬을 함께 바꾸면 점수를 한 번 계산하고 스킬 계산에 착용 상태와 변경 상태의 설명을 각각 전달한다', async (t) => {
  const scoring = bossScoring()
  const { origin, original, moduleInputs, neople } = await bossOrigin(t, scoring)
  const response = await skillRates(origin, 'first', {
    ...TUNED_CRYSTALS,
    skillLevels: [{ skillId: FIRST_SKILL, level: 5 }]
  })
  const grid = { ...RATES, bossDamage: BOSS_DAMAGE }

  assert.deepEqual(response, {
    status: 200,
    body: {
      skillRates: { baseline: grid, simulated: grid, skills: jobSkills([FIRST_SKILL]) }
    }
  })
  assert.equal(scoring.requests.length, 1)
  const [{ input, calculator }] = scoring.requests
  const { explain, simulation, ...wornInput } = input
  assert.equal(calculator, 'equipment')
  assert.equal(explain, true)
  assert.deepEqual(wornInput, original)
  assert.partialDeepStrictEqual(simulation?.oath?.crystal?.[0], { tune: { level: 3 } })
  assert.deepEqual(
    moduleInputs.map(({ bossStats }) => bossStats),
    [WORN_BOSS_STATS, CHANGED_BOSS_STATS]
  )
  assert.deepEqual(neople.requested, [FIRST_SKILL])
})

test('스킬만 바꾸면 착용 상태의 설명을 재사용하고 초기화하면 스킬 계산도 한 번만 한다', async (t) => {
  const scoring = bossScoring()
  const { origin, moduleInputs } = await bossOrigin(t, scoring)
  const changed = await skillRates(origin, 'first', {
    ...NO_CHANGES,
    skillLevels: [{ skillId: FIRST_SKILL, level: 5 }]
  })
  const grid = { ...RATES, bossDamage: BOSS_DAMAGE }
  const expected = { baseline: grid, simulated: grid, skills: jobSkills([FIRST_SKILL]) }
  assert.deepEqual(changed.body.skillRates, expected)
  assert.equal(scoring.requests.length, 1)
  assert.equal(scoring.requests[0]?.input.simulation, undefined)
  assert.deepEqual(
    moduleInputs.map(({ bossStats }) => bossStats),
    [WORN_BOSS_STATS, WORN_BOSS_STATS]
  )

  const cleared = await skillRates(origin, 'first')

  assert.deepEqual(cleared.body.skillRates, expected)
  assert.equal(moduleInputs.length, 3)
})

test('변경한 장비의 정확한 점수나 계산 내역이 없으면 착용 상태의 보스 데미지만 응답한다', async (t) => {
  for (const [name, simulation] of [
    [
      '근사 점수',
      {
        ...BOSS_SCORE,
        score: null,
        skipped: { kind: 'unresolved', message: '예시' },
        approximate_score: 100,
        approximate_source: 'example',
        warning: '예시'
      }
    ],
    ['잘못된 계산 내역', { ...BOSS_SCORE, explanation: { factors: [], steps: null } }]
  ] as const) {
    await t.test(name, async (subtest) => {
      const scoring = bossScoring(() => ({ ...BOSS_SCORE, simulation }))
      const { origin, moduleInputs } = await bossOrigin(subtest, scoring)
      const response = await skillRates(origin, 'first', TUNED_CRYSTALS)

      assert.deepEqual(response.body.skillRates, {
        baseline: { ...RATES, bossDamage: BOSS_DAMAGE },
        simulated: { ...RATES, bossDamage: null },
        skills: jobSkills([FIRST_SKILL])
      })
      assert.deepEqual(
        moduleInputs.map(({ bossStats }) => bossStats),
        [WORN_BOSS_STATS, undefined]
      )
    })
  }
})

test('점수 계산에 실패하거나 보스 계산 결과가 잘못되어도 퍼쿨 표를 유지한다', async (t) => {
  const cases = [
    { name: '점수 계산 실패', scoring: bossScoring(() => null), data: BOSS_DAMAGE },
    { name: '최대 HP가 0', scoring: bossScoring(), data: { ...BOSS_DAMAGE, maxHp: 0 } },
    {
      name: '데미지가 음수',
      scoring: bossScoring(),
      data: {
        ...BOSS_DAMAGE,
        rows: [{ ...BOSS_ROW, damage: -1 }]
      }
    },
    {
      name: '공격 종류가 같은 스킬 중복',
      scoring: bossScoring(),
      data: {
        ...BOSS_DAMAGE,
        rows: [BOSS_ROW, BOSS_ROW]
      }
    },
    {
      name: '퍼쿨 표에 없는 스킬',
      scoring: bossScoring(),
      data: {
        ...BOSS_DAMAGE,
        rows: [{ ...BOSS_ROW, skillId: 'unknown' }]
      }
    }
  ]
  for (const { name, scoring, data } of cases) {
    await t.test(name, async (subtest) => {
      const { origin } = await bossOrigin(subtest, scoring, data)
      const response = await skillRates(origin, 'first')
      const grid = { ...RATES, bossDamage: null }

      assert.deepEqual(response, {
        status: 200,
        body: { skillRates: { baseline: grid, simulated: grid, skills: jobSkills([FIRST_SKILL]) } }
      })
    })
  }
})

test('보스 계산에서 예외가 나면 보스 설명 없이 퍼쿨 표를 다시 계산한다', async (t) => {
  const scoring = bossScoring()
  const { origin, moduleInputs } = await bossOrigin(t, scoring, 'error')
  const response = await skillRates(origin, 'first')
  const grid = { ...RATES, bossDamage: null }

  assert.deepEqual(response.body.skillRates, {
    baseline: grid,
    simulated: grid,
    skills: jobSkills([FIRST_SKILL])
  })
  assert.equal(scoring.requests.length, 1)
  assert.deepEqual(
    moduleInputs.map(({ bossStats }) => bossStats),
    [WORN_BOSS_STATS, undefined]
  )
})

test('지원하는 보스 데미지 모듈 버전이 없으면 점수 계산을 추가하지 않고 기존 응답을 보낸다', async (t) => {
  const scoring = bossScoring()
  const { origin, moduleInputs } = await bossOrigin(t, scoring, BOSS_DAMAGE, '2')
  const response = await skillRates(origin, 'first')

  assert.deepEqual(response.body.skillRates, {
    baseline: RATES,
    simulated: RATES,
    skills: jobSkills([FIRST_SKILL])
  })
  assert.equal(scoring.requests.length, 0)
  assert.equal(moduleInputs[0]?.bossStats, undefined)
})

test('모듈 디렉터리를 가리키면 그 모듈의 표를 응답하고, version은 build-info.json의 값이다', async (t) => {
  const { original, details, jobId } = dealer()
  const neople = neopleSkills()
  const directory = await moduleDirectory(t, {
    'index.js': SYNTHETIC_MODULE,
    'build-info.json': JSON.stringify(SYNTHETIC_BUILD_INFO)
  })
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, moduleDirectory: directory }
  })

  const response = await skillRates(origin, 'first')

  const rates = { version: '0.2.0', weapon: '광검', rows: RATES.rows.slice(0, 1) }
  assert.deepEqual(response, {
    status: 200,
    body: { skillRates: { baseline: rates, simulated: rates, skills: jobSkills([FIRST_SKILL]) } }
  })
  assert.deepEqual(neople.requested, [FIRST_SKILL])
  const { items, ...payloads } = original
  assert.deepEqual((globalThis as Record<symbol, unknown>)[MODULE_INPUT], {
    payloads,
    items,
    skills: { [FIRST_SKILL]: { jobId, skillId: FIRST_SKILL, name: `스킬 ${FIRST_SKILL}` } }
  })
})

test('행에 계산 내역이 없는 이전 모듈의 표도 내역만 null로 응답한다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const [{ breakdown: _breakdown, ...row }] = RATES.rows
  const calculated = { version: 'calculated-version', weapon: '광검', rows: [row] }
  const directory = await moduleDirectory(t, {
    'index.js': `
export const version = 'index-version'
export const requirements = ({ jobId }) => ({ jobId, skillIds: ['${FIRST_SKILL}'] })
export const calculate = () => (${JSON.stringify(calculated)})
`,
    'build-info.json': JSON.stringify(SYNTHETIC_BUILD_INFO)
  })
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, moduleDirectory: directory }
  })

  const response = await skillRates(origin, 'first')

  const rates = { version: '0.2.0', weapon: '광검', rows: [{ ...row, breakdown: null }] }
  assert.deepEqual(response, {
    status: 200,
    body: { skillRates: { baseline: rates, simulated: rates, skills: jobSkills([FIRST_SKILL]) } }
  })
})

test('장비를 바꾸면 모듈에 바꾼 캐릭터와 실제 착용 캐릭터를 payloads, items로 나눠 넘긴다', async (t) => {
  const { original, details } = dealer()
  const neople = neopleSkills()
  const directory = await moduleDirectory(t, {
    'index.js': SYNTHETIC_MODULE,
    'build-info.json': JSON.stringify(SYNTHETIC_BUILD_INFO)
  })
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, moduleDirectory: directory }
  })

  const response = await skillRates(origin, 'first', TUNED_CRYSTALS)

  assert.equal(response.status, 200)
  const input = (globalThis as Record<symbol, unknown>)[MODULE_INPUT] as {
    payloads: SkillRatesInput['character']
    worn: unknown
  }
  const { items, ...payloads } = original
  assert.deepEqual(input.worn, { payloads, items })
  assert.equal('simulation' in input.payloads, false)
  assert.notDeepEqual(input.payloads.oath, payloads.oath)
})

test('모듈 디렉터리에 index.js가 없으면 진단 code를 남기고 Neople 스킬 요청 없이 skillRates가 null이다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const lines: string[] = []
  const directory = await moduleDirectory(t, {
    'build-info.json': JSON.stringify(SYNTHETIC_BUILD_INFO)
  })
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, moduleDirectory: directory },
    writeAccessLog: (line) => lines.push(line)
  })

  const response = await skillRates(origin, 'first')

  assert.deepEqual(response, { status: 200, body: { skillRates: null } })
  assert.deepEqual(neople.requested, [])
  assert.ok(lines.some((line) => JSON.parse(line).code === 'SKILL_RATES_MODULE_UNAVAILABLE'))
})

test('모듈이 계산 중 오류를 던지면 진단 code를 남기고 skillRates가 null이다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const lines: string[] = []
  const directory = await moduleDirectory(t, {
    'index.js': `
export const version = 'index-version'

export function requirements({ jobId }) {
  return { jobId, skillIds: ['${FIRST_SKILL}'] }
}

export function calculate() {
  throw new Error('계산할 수 없는 입력')
}
`,
    'build-info.json': JSON.stringify(SYNTHETIC_BUILD_INFO)
  })
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, moduleDirectory: directory },
    writeAccessLog: (line) => lines.push(line)
  })

  const response = await skillRates(origin, 'first')

  assert.deepEqual(response, { status: 200, body: { skillRates: null } })
  assert.ok(lines.some((line) => JSON.parse(line).code === 'SKILL_RATES_CALCULATION_FAILED'))
})

type StyleEntry = { skillId: string; name: string; level: number; requiredLevel: number }
type UpgradeEntry = { skillId: string; type: number }
type SkillStyle = {
  skill: {
    style: {
      active: StyleEntry[]
      passive: StyleEntry[]
      evolution: UpgradeEntry[]
      enhancement: UpgradeEntry[]
    }
  }
}

// 표본 dealer-blade가 배운 공격 스킬(블랙아웃 51, 섀터드 글래스 46)과 패시브(라이선스 25)다.
const BLACKOUT = 'f1fdc6c2482ecc510a2a9f04201ba125'
const SHATTERED_GLASS = '38805520deffc10fac2e8f881ab7682b'
const LICENSE = '89a4529234904fcbb3abe289e281f2fd'
// 합성 스킬 ID다. 표본이 배우지 않은 공격 스킬과 패시브로 쓴다.
const UNLEARNED_ACTIVE = '2a3b4c5d6e7f80910a1b2c3d4e5f6071'
const UNLEARNED_PASSIVE = '3b4c5d6e7f80910a1b2c3d4e5f607182'
const LEVELED_SKILLS = [BLACKOUT, SHATTERED_GLASS, LICENSE, UNLEARNED_ACTIVE, UNLEARNED_PASSIVE]
const UNLEARNED_FIELDS = {
  [UNLEARNED_ACTIVE]: { type: 'active', requiredLevel: 40 },
  [UNLEARNED_PASSIVE]: { type: 'passive', requiredLevel: 15 }
}
const LEVELED_UNCHANGED = { ...UNCHANGED, skills: jobSkills(LEVELED_SKILLS) }

function styleOf(character: SkillRatesInput['character']) {
  return (character.skill_style as unknown as SkillStyle).skill.style
}

function entryOf(entries: readonly StyleEntry[], skillId: string) {
  return entries.find((entry) => entry.skillId === skillId)
}

/** 캐릭터 원문의 skill style이면 RATES, 고친 skill style이면 simulatedRates로 답하고 받은 입력을 남긴다. */
function leveledModule(simulatedRates: SkillRates = { ...RATES, rows: RATES.rows.slice(1) }) {
  const inputs: SkillRatesInput[] = []
  const module: SkillRatesModule = {
    requirements: async (job) => ({ jobId: job.jobId, skillIds: LEVELED_SKILLS }),
    calculate: async (input) => {
      inputs.push(input)

      if (input.character.skill_style === inputs[0]?.character.skill_style) {
        return RATES
      }

      return simulatedRates
    }
  }

  return { inputs, module, simulatedRates }
}

async function leveledOrigin(t: TestContext, module: SkillRatesModule) {
  const { original, details } = dealer()
  const neople = neopleSkills(new Set(), UNLEARNED_FIELDS)
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module }
  })

  return { original, origin, neople }
}

test('응답의 skills는 배우지 않은 스킬까지 모듈이 다루는 스킬의 skill id와 이름이고, 이 목록을 위해 Neople 스킬 요청을 더 보내지 않는다', async (t) => {
  const calculator = leveledModule()
  const { original, origin, neople } = await leveledOrigin(t, calculator.module)
  const learned = new Set(
    [...styleOf(original).active, ...styleOf(original).passive].map(({ skillId }) => skillId)
  )

  const response = await skillRates(origin, 'first')

  assert.deepEqual(response.body.skillRates.skills, jobSkills(LEVELED_SKILLS))
  assert.equal(learned.has(UNLEARNED_ACTIVE), false)
  assert.deepEqual(neople.requested.toSorted(), LEVELED_SKILLS.toSorted())
})

test('배운 스킬의 레벨을 바꾸면 skill style의 그 레벨만 바꾼 캐릭터로 한 번 더 계산해 바꾼 뒤 표로 응답한다', async (t) => {
  const calculator = leveledModule()
  const { original, origin } = await leveledOrigin(t, calculator.module)
  const before = structuredClone(styleOf(original))

  const response = await skillRates(origin, 'first', {
    equipment: [],
    skillLevels: [
      { skillId: BLACKOUT, level: 60 },
      { skillId: LICENSE, level: 30 }
    ]
  })

  assert.deepEqual(response, {
    status: 200,
    body: { skillRates: { ...LEVELED_UNCHANGED, simulated: calculator.simulatedRates } }
  })
  assert.equal(calculator.inputs.length, 2)
  const simulated = calculator.inputs[1]!
  assert.equal(simulated.worn, undefined)
  const style = styleOf(simulated.character)
  assert.deepEqual(entryOf(style.active, BLACKOUT), {
    ...entryOf(before.active, BLACKOUT),
    level: 60
  })
  assert.deepEqual(entryOf(style.passive, LICENSE), {
    ...entryOf(before.passive, LICENSE),
    level: 30
  })
  assert.equal(style.active.length, before.active.length)
  assert.equal(style.passive.length, before.passive.length)
  const { skill_style: _changed, ...rest } = simulated.character
  const { skill_style: _original, ...originalRest } = original
  assert.deepEqual(rest, originalRest)
  assert.deepEqual(styleOf(original), before)
})

test('배우지 않은 스킬은 스킬 상세의 종류에 맞는 목록에 더하고, 레벨 0인 스킬은 skill style에서 뺀다', async (t) => {
  const { original } = dealer()
  const calculator = leveledModule()
  const { origin } = await leveledOrigin(t, calculator.module)

  const response = await skillRates(origin, 'first', {
    equipment: [],
    skillLevels: [
      { skillId: UNLEARNED_ACTIVE, level: 5 },
      { skillId: UNLEARNED_PASSIVE, level: 3 },
      { skillId: SHATTERED_GLASS, level: 0 }
    ]
  })

  assert.equal(response.status, 200)
  const style = styleOf(calculator.inputs[1]!.character)
  const before = styleOf(original)
  assert.deepEqual(entryOf(style.active, UNLEARNED_ACTIVE), {
    skillId: UNLEARNED_ACTIVE,
    name: `스킬 ${UNLEARNED_ACTIVE}`,
    level: 5,
    requiredLevel: 40
  })
  assert.deepEqual(entryOf(style.passive, UNLEARNED_PASSIVE), {
    skillId: UNLEARNED_PASSIVE,
    name: `스킬 ${UNLEARNED_PASSIVE}`,
    level: 3,
    requiredLevel: 15
  })
  assert.equal(entryOf(style.active, SHATTERED_GLASS), undefined)
  assert.equal(entryOf(style.passive, UNLEARNED_ACTIVE), undefined)
  assert.equal(entryOf(style.active, UNLEARNED_PASSIVE), undefined)
  assert.deepEqual(
    style.active.filter(({ skillId }) => skillId !== UNLEARNED_ACTIVE),
    before.active.filter(({ skillId }) => skillId !== SHATTERED_GLASS)
  )
})

test('배우지 않은 스킬을 레벨 0으로 보내면 skill style에 더하지 않는다', async (t) => {
  const { original } = dealer()
  const calculator = leveledModule()
  const { origin } = await leveledOrigin(t, calculator.module)

  await skillRates(origin, 'first', {
    equipment: [],
    skillLevels: [{ skillId: UNLEARNED_ACTIVE, level: 0 }]
  })

  assert.deepEqual(styleOf(calculator.inputs[1]!.character), styleOf(original))
})

test('장비와 스킬 레벨을 함께 바꾸면 두 변경을 모두 적용한 캐릭터를 착용 캐릭터와 함께 계산한다', async (t) => {
  const { original } = dealer()
  const calculator = leveledModule()
  const { origin } = await leveledOrigin(t, calculator.module)

  const response = await skillRates(origin, 'first', {
    ...TUNED_CRYSTALS,
    skillLevels: [{ skillId: BLACKOUT, level: 60 }]
  })

  assert.equal(response.status, 200)
  const simulated = calculator.inputs[1]!
  assert.deepEqual(simulated.worn, original)
  assert.equal(entryOf(styleOf(simulated.character).active, BLACKOUT)?.level, 60)
  assert.notDeepEqual(oathOf(simulated.character), oathOf(original))
})

test('스킬 레벨 변경이 빈 목록인 요청은 키가 없는 요청과 같은 응답이고 다시 계산하지 않는다', async (t) => {
  const calculator = leveledModule()
  const { origin } = await leveledOrigin(t, calculator.module)

  const plain = await skillRates(origin, 'first', NO_CHANGES)
  const empty = await skillRates(origin, 'first', { equipment: [], skillLevels: [] })

  assert.deepEqual(empty, plain)
  assert.deepEqual(plain, { status: 200, body: { skillRates: LEVELED_UNCHANGED } })
  assert.equal(calculator.inputs.length, 2)
})

test('스킬 레벨을 바꾼 요청은 캐릭터 조회와 Neople 스킬 상세 요청을 늘리지 않는다', async (t) => {
  const { details: base } = dealer()
  let fetches = 0
  const details: ApiHttpAppOptions['details'] = {
    ...base,
    fetchDetails: async (...args) => {
      fetches++

      return await base.fetchDetails(...args)
    }
  }
  const neople = neopleSkills(new Set(), UNLEARNED_FIELDS)
  const calculator = leveledModule()
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  await skillRates(origin, 'first', NO_CHANGES)
  const plain = { fetches, skills: neople.requested.length }
  await skillRates(origin, 'second', {
    equipment: [],
    skillLevels: [
      { skillId: UNLEARNED_ACTIVE, level: 5 },
      { skillId: BLACKOUT, level: 60 }
    ]
  })

  assert.deepEqual(plain, { fetches: 1, skills: LEVELED_SKILLS.length })
  assert.deepEqual(
    { fetches, skills: neople.requested.length },
    { fetches: 2, skills: plain.skills }
  )
})

test('모듈이 받는 스킬 목록에 없는 스킬의 레벨 변경은 400 없이 버리고 나머지 변경으로 계산한다', async (t) => {
  const calculator = leveledModule()
  const { original, origin } = await leveledOrigin(t, calculator.module)
  const unknownSkill = '4c5d6e7f80910a1b2c3d4e5f60718293'

  const onlyUnknown = await skillRates(origin, 'first', {
    equipment: [],
    skillLevels: [{ skillId: unknownSkill, level: 5 }]
  })
  const withKnown = await skillRates(origin, 'first', {
    equipment: [],
    skillLevels: [
      { skillId: unknownSkill, level: 5 },
      { skillId: BLACKOUT, level: 60 }
    ]
  })

  assert.deepEqual(onlyUnknown, { status: 200, body: { skillRates: LEVELED_UNCHANGED } })
  assert.deepEqual(withKnown, {
    status: 200,
    body: { skillRates: { ...LEVELED_UNCHANGED, simulated: calculator.simulatedRates } }
  })
  const style = styleOf(calculator.inputs.at(-1)!.character)
  assert.equal(entryOf(style.active, BLACKOUT)?.level, 60)
  assert.equal(entryOf([...style.active, ...style.passive], unknownSkill), undefined)
  assert.equal(style.active.length, styleOf(original).active.length)
})

const INVALID_SKILL_LEVELS = [
  ['음수 레벨', [{ skillId: BLACKOUT, level: -1 }]],
  ['정수가 아닌 레벨', [{ skillId: BLACKOUT, level: 1.5 }]],
  [
    '같은 스킬을 두 번',
    [
      { skillId: BLACKOUT, level: 1 },
      { skillId: BLACKOUT, level: 2 }
    ]
  ],
  ['모르는 칸', [{ skillId: BLACKOUT, level: 1, sp: 10 }]]
] as const

for (const [name, skillLevels] of INVALID_SKILL_LEVELS) {
  test(`스킬 레벨 변경에 ${name}이 있으면 400 INVALID_SIMULATION_REQUEST이고 바꾼 캐릭터를 계산하지 않는다`, async (t) => {
    const calculator = leveledModule()
    const { origin } = await leveledOrigin(t, calculator.module)

    const response = await skillRates(origin, 'first', { equipment: [], skillLevels })

    assert.equal(response.status, 400)
    assert.equal(response.body.error.code, 'INVALID_SIMULATION_REQUEST')
    assert.deepEqual(calculator.inputs, [])
  })
}

test('더할 스킬의 상세에서 종류를 읽지 못하면 바꾼 뒤 표만 null이다', async (t) => {
  const { details } = dealer()
  const neople = neopleSkills()
  const calculator = leveledModule()
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await skillRates(origin, 'first', {
    equipment: [],
    skillLevels: [{ skillId: UNLEARNED_ACTIVE, level: 5 }]
  })

  assert.deepEqual(response, {
    status: 200,
    body: { skillRates: { ...LEVELED_UNCHANGED, simulated: null } }
  })
  assert.equal(calculator.inputs.length, 1)
})

function upgradeTypeOf(entries: readonly UpgradeEntry[], skillId: string) {
  return entries.filter((entry) => entry.skillId === skillId).map(({ type }) => type)
}

test('개화와 강화를 바꾸면 그 스킬만 고르거나 바꾸거나 지운 캐릭터로 계산하고, 스킬 레벨과 다른 스킬의 선택은 그대로다', async (t) => {
  const calculator = leveledModule()
  const { original, origin } = await leveledOrigin(t, calculator.module)
  const style = styleOf(original)
  style.evolution = [
    { skillId: BLACKOUT, type: 1 },
    { skillId: SHATTERED_GLASS, type: 2 }
  ]
  style.enhancement = [
    { skillId: BLACKOUT, type: 1 },
    { skillId: SHATTERED_GLASS, type: 2 }
  ]
  const before = structuredClone(style)

  const response = await skillRates(origin, 'first', {
    equipment: [],
    skillEvolutions: [
      { skillId: BLACKOUT, type: 2 },
      { skillId: UNLEARNED_ACTIVE, type: 1 }
    ],
    skillEnhancements: [{ skillId: BLACKOUT, type: null }]
  })

  assert.deepEqual(response, {
    status: 200,
    body: { skillRates: { ...LEVELED_UNCHANGED, simulated: calculator.simulatedRates } }
  })
  const simulated = calculator.inputs[1]!
  const changed = styleOf(simulated.character)
  assert.equal(simulated.worn, undefined)
  assert.deepEqual(upgradeTypeOf(changed.evolution, BLACKOUT), [2])
  assert.deepEqual(upgradeTypeOf(changed.evolution, SHATTERED_GLASS), [2])
  assert.deepEqual(upgradeTypeOf(changed.evolution, UNLEARNED_ACTIVE), [1])
  assert.deepEqual(changed.enhancement, [{ skillId: SHATTERED_GLASS, type: 2 }])
  assert.deepEqual(changed.active, before.active)
  assert.deepEqual(changed.passive, before.passive)
  assert.deepEqual(styleOf(original), before)
})

test('스킬 레벨과 개화를 함께 바꾸면 두 변경을 모두 적용한 캐릭터로 계산한다', async (t) => {
  const calculator = leveledModule()
  const { origin } = await leveledOrigin(t, calculator.module)

  await skillRates(origin, 'first', {
    equipment: [],
    skillLevels: [{ skillId: UNLEARNED_ACTIVE, level: 5 }],
    skillEvolutions: [{ skillId: UNLEARNED_ACTIVE, type: 1 }]
  })

  const style = styleOf(calculator.inputs[1]!.character)
  assert.equal(entryOf(style.active, UNLEARNED_ACTIVE)?.level, 5)
  assert.deepEqual(upgradeTypeOf(style.evolution, UNLEARNED_ACTIVE), [1])
})

test('모듈이 받는 스킬 목록에 없는 스킬의 개화와 강화는 버리고 다시 계산하지 않는다', async (t) => {
  const calculator = leveledModule()
  const { origin } = await leveledOrigin(t, calculator.module)
  const unknown = [{ skillId: '4c5d6e7f80910a1b2c3d4e5f60718293', type: 1 }]

  const response = await skillRates(origin, 'first', {
    equipment: [],
    skillEvolutions: unknown,
    skillEnhancements: unknown
  })

  assert.deepEqual(response, { status: 200, body: { skillRates: LEVELED_UNCHANGED } })
  assert.equal(calculator.inputs.length, 1)
})

const INVALID_SKILL_UPGRADES = [
  ['없는 갈래를', [{ skillId: BLACKOUT, type: 3 }]],
  [
    '같은 스킬을 두 번',
    [
      { skillId: BLACKOUT, type: 1 },
      { skillId: BLACKOUT, type: 2 }
    ]
  ]
] as const

for (const field of ['skillEvolutions', 'skillEnhancements']) {
  for (const [name, upgrades] of INVALID_SKILL_UPGRADES) {
    test(`${field}에 ${name} 보내면 400 INVALID_SIMULATION_REQUEST이고 바꾼 캐릭터를 계산하지 않는다`, async (t) => {
      const calculator = leveledModule()
      const { origin } = await leveledOrigin(t, calculator.module)

      const response = await skillRates(origin, 'first', { equipment: [], [field]: upgrades })

      assert.equal(response.status, 400)
      assert.equal(response.body.error.code, 'INVALID_SIMULATION_REQUEST')
      assert.deepEqual(calculator.inputs, [])
    })
  }
}

const PURIFY_OATH_SET = 16205

test('서약 세트를 장비 세트와 같은 세트로 바꾸고 선택지를 고르면 그 선택지를 쓴 캐릭터로 계산한다', async (t) => {
  const calculator = leveledModule()
  const { original, origin } = await leveledOrigin(t, calculator.module)

  const response = await skillRates(origin, 'first', {
    equipment: [],
    oathSet: PURIFY_OATH_SET,
    oathSetOption: '정화 : 혼돈'
  })

  assert.equal(response.status, 200)
  assert.notEqual(response.body.skillRates.simulated, null)
  const simulated = calculator.inputs[1]!
  assert.deepEqual(simulated.worn, original)
  const setInfo = oathOf(simulated.character).setInfo as Record<string, unknown>
  assert.equal(setInfo.setId, PURIFY_OATH_SET)
  assert.equal(setInfo.setOptionName, '정화 : 혼돈')
})

// 표본의 서약은 발키리 세트라, 장비 세트도 발키리로 바꿔 두 세트가 같은 착용 캐릭터로 둔다.
test('두 세트가 같은 캐릭터가 선택지만 골라도 그 선택지로 바꿔 착용 캐릭터와 함께 한 번 더 계산한다', async (t) => {
  const { details: base } = dealer()
  const valkyrieSet = { setItemId: '854dc8c01b1bc231e132dae5df3c52bc', setItemRarityName: '태초' }
  const details: ApiHttpAppOptions['details'] = {
    ...base,
    fetchDetails: async (...args) => {
      const payloads = await base.fetchDetails(...args)
      const equipment = { ...payloads.equipment, setItemInfo: [valkyrieSet] }

      return { ...payloads, equipment }
    }
  }
  const calculator = leveledModule()
  const origin = await listen(t, {
    details,
    skillRates: {
      fetchSkillDetail: neopleSkills(new Set(), UNLEARNED_FIELDS).fetchSkillDetail,
      module: calculator.module
    }
  })

  const response = await skillRates(origin, 'first', {
    equipment: [],
    oathSetOption: '발키리 : 종말의 날'
  })

  assert.equal(response.status, 200)
  assert.equal(calculator.inputs.length, 2)
  const [baseline, simulated] = calculator.inputs
  assert.deepEqual(simulated!.worn, baseline!.character)
  assert.deepEqual(oathOf(simulated!.character).setInfo, {
    ...(oathOf(baseline!.character).setInfo as Record<string, unknown>),
    setOptionName: '발키리 : 종말의 날'
  })
})

test('모르는 서약 세트 선택지를 보내면 400 INVALID_SIMULATION_REQUEST다', async (t) => {
  const calculator = leveledModule()
  const { origin } = await leveledOrigin(t, calculator.module)

  const response = await skillRates(origin, 'first', { equipment: [], oathSetOption: '정화' })

  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'INVALID_SIMULATION_REQUEST')
  assert.deepEqual(calculator.inputs, [])
})

const PLATINUM_TITLE_40 = '3ebee628ce2299601362ce7825680fc9'
const PLATINUM_TITLE_75 = '4596884bd125e1a49cfc68c35f4ae794'
const PLATINUM_CREATURE_80 = '6a775cf60603b66698441b72aca2bbac'
const BLADE_WEAPON_AVATAR_45 = '96817800491b577108acd2ad470188f7'
const BLADE_WEAPON_AVATAR_75 = '251ba0b529ffd20116a43da273884758'

type WornItem = Record<string, unknown>

function platinumItemsIn({ equipment, creature, avatar }: SkillRatesInput['character']) {
  const inSlot = (slots: unknown, slotId: string) =>
    (slots as WornItem[]).find((slot) => slot.slotId === slotId)

  return {
    title: inSlot(equipment.equipment, 'TITLE')!,
    creature: creature.creature as WornItem,
    weaponAvatar: inSlot(avatar.avatar, 'WEAPON')!
  }
}

// 표본은 플래티넘 칭호, 크리쳐와 레어 무기 아바타를 끼지 않아, 세 아이템의 이름과 등급만 바꾼다.
async function platinumOrigin(t: TestContext, missing: readonly string[] = []) {
  const { original, details: base } = dealer()
  const worn = structuredClone(original)
  const { title, creature, weaponAvatar } = platinumItemsIn(worn)

  Object.assign(title, { itemName: '군자의 사계 플래티넘[40Lv]' })
  Object.assign(creature, { itemName: '순백의 옵타티오[75Lv]' })
  Object.assign(weaponAvatar, { itemName: '레어 무기 클론 아바타[75Lv]', itemRarity: '레어' })

  const details: ApiHttpAppOptions['details'] = {
    fetchDetails: async () => payloadsFromEngineInput(worn),
    catalog: new CatalogService(async (itemIds) => {
      const found = itemIds.filter((itemId) => !missing.includes(itemId))

      return new Map(
        found.map((itemId) => [itemId, original.items[itemId] ?? { itemId, itemName: '새 상세' }])
      )
    })
  }

  const neople = neopleSkills(new Set(), UNLEARNED_FIELDS)
  const calculator = leveledModule()
  const origin = await listen(t, {
    details: { ...base, ...details },
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  return { origin, calculator }
}

test('칭호, 크리쳐, 무기 아바타의 플래티넘 레벨을 바꾸면 그 레벨의 아이템과 상세로 바꿔 착용 캐릭터와 함께 한 번 더 계산한다', async (t) => {
  const { origin, calculator } = await platinumOrigin(t)

  const response = await skillRates(origin, 'first', {
    equipment: [],
    platinumLevels: { title: 75, creature: 80, weaponAvatar: 45 }
  })

  assert.equal(response.status, 200)
  assert.equal(calculator.inputs.length, 2)
  const [baseline, simulated] = calculator.inputs
  const before = platinumItemsIn(baseline!.character)
  assert.deepEqual(simulated!.worn, baseline!.character)
  assert.deepEqual(platinumItemsIn(simulated!.character), {
    title: {
      ...before.title,
      itemId: PLATINUM_TITLE_75,
      itemName: '군자의 사계 플래티넘[75Lv]'
    },
    creature: {
      ...before.creature,
      itemId: PLATINUM_CREATURE_80,
      itemName: '순백의 옵타티오[80Lv]'
    },
    weaponAvatar: {
      ...before.weaponAvatar,
      itemId: BLADE_WEAPON_AVATAR_45,
      itemName: '레어 무기 클론 아바타[45Lv]'
    }
  })

  for (const itemId of [PLATINUM_TITLE_75, PLATINUM_CREATURE_80, BLADE_WEAPON_AVATAR_45]) {
    assert.deepEqual(simulated!.character.items[itemId], { itemId, itemName: '새 상세' })
  }
})

test('목록과 itemId만 다른 같은 칭호는 지금 표와 바꾼 뒤 표 모두 목록의 itemId로 계산한다', async (t) => {
  const { origin, calculator } = await platinumOrigin(t)

  await skillRates(origin, 'first', { equipment: [], platinumLevels: { creature: 80 } })

  const titles = calculator.inputs.map(({ character }) => platinumItemsIn(character).title)
  assert.deepEqual(
    titles.map(({ itemId, itemName }) => ({ itemId, itemName })),
    [
      { itemId: PLATINUM_TITLE_40, itemName: '군자의 사계 플래티넘[40Lv]' },
      { itemId: PLATINUM_TITLE_40, itemName: '군자의 사계 플래티넘[40Lv]' }
    ]
  )

  const { original } = dealer()
  const wornDetail = original.items[String(platinumItemsIn(original).title.itemId)]
  assert.ok(wornDetail)

  for (const { character } of calculator.inputs) {
    assert.deepEqual(character.items[PLATINUM_TITLE_40], wornDetail)
  }
})

test('플래티넘 레벨을 하나만 보내면 나머지 아이템은 착용한 그대로다', async (t) => {
  const { origin, calculator } = await platinumOrigin(t)

  await skillRates(origin, 'first', { equipment: [], platinumLevels: { title: 75 } })

  const [baseline, simulated] = calculator.inputs
  const before = platinumItemsIn(baseline!.character)
  const after = platinumItemsIn(simulated!.character)
  assert.equal(after.title.itemId, PLATINUM_TITLE_75)
  assert.deepEqual(after.creature, before.creature)
  assert.deepEqual(after.weaponAvatar, before.weaponAvatar)
})

test('바꿀 레벨의 아이템 상세를 받지 못하면 지금 표만 응답하고 simulated는 null이다', async (t) => {
  const { origin, calculator } = await platinumOrigin(t, [PLATINUM_TITLE_75])

  const response = await skillRates(origin, 'first', {
    equipment: [],
    platinumLevels: { title: 75 }
  })

  assert.equal(response.status, 200)
  assert.deepEqual(response.body.skillRates.baseline, RATES)
  assert.equal(response.body.skillRates.simulated, null)
  assert.equal(calculator.inputs.length, 1)
})

for (const [name, wearsWeaponAvatar] of [
  ['커먼 무기 아바타를 낀', true],
  ['무기 아바타를 끼지 않은', false]
] as const) {
  test(`${name} 캐릭터도 종결 아바타로 바꾸면 고른 레벨의 무기 아바타로 계산한다`, async (t) => {
    const neople = neopleSkills(new Set(), UNLEARNED_FIELDS)
    const calculator = leveledModule()
    const { original, details: base } = dealer()
    const worn = structuredClone(original)
    const avatars = worn.avatar.avatar as WornItem[]
    const avatar = wearsWeaponAvatar ? avatars : avatars.filter(({ slotId }) => slotId !== 'WEAPON')
    const payloads = payloadsFromEngineInput({ ...worn, avatar: { ...worn.avatar, avatar } })
    const details: ApiHttpAppOptions['details'] = {
      ...base,
      fetchDetails: async () => payloads,
      catalog: new CatalogService(
        async (itemIds) =>
          new Map(itemIds.map((itemId) => [itemId, original.items[itemId] ?? { itemId }]))
      )
    }

    const origin = await listen(t, {
      details,
      skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
    })

    const response = await skillRates(origin, 'first', {
      equipment: [],
      avatarPreset: 'best',
      platinumLevels: { weaponAvatar: 75 }
    })

    assert.equal(response.status, 200)
    const { weaponAvatar } = platinumItemsIn(calculator.inputs[1]!.character)
    assert.equal(weaponAvatar.itemId, BLADE_WEAPON_AVATAR_75)
    assert.equal(weaponAvatar.itemName, '레어 무기 클론 아바타[75Lv]')
  })
}

for (const [name, platinumLevels] of [
  ['그 칭호에 없는 레벨을', { title: 41 }],
  ['그 크리쳐에 없는 레벨을', { creature: 95 }],
  ['무기 아바타에 없는 레벨을', { weaponAvatar: 50 }],
  ['모르는 아이템의 레벨을', { aura: 75 }]
] as const) {
  test(`플래티넘 레벨로 ${name} 보내면 400 INVALID_SIMULATION_REQUEST다`, async (t) => {
    const { origin } = await platinumOrigin(t)

    const response = await skillRates(origin, 'first', { equipment: [], platinumLevels })

    assert.equal(response.status, 400)
    assert.equal(response.body.error.code, 'INVALID_SIMULATION_REQUEST')
  })
}

for (const category of ['title', 'creature', 'weaponAvatar']) {
  test(`레벨이 없는 아이템을 낀 캐릭터가 ${category} 레벨을 바꾸면 400 INVALID_SIMULATION_REQUEST다`, async (t) => {
    const { origin } = await leveledOrigin(t, leveledModule().module)

    const response = await skillRates(origin, 'first', {
      equipment: [],
      platinumLevels: { [category]: 75 }
    })

    assert.equal(response.status, 400)
    assert.equal(response.body.error.code, 'INVALID_SIMULATION_REQUEST')
  })
}

test('스킬 설명은 모듈의 전직 스킬과 배운 스킬의 설명, 레벨별 수치를 응답하고, 상세를 받지 못했거나 설명 형식이 아닌 스킬은 뺀다', async (t) => {
  const { original, details } = dealer()
  const learned = [...styleOf(original).active, ...styleOf(original).passive]
  const learnedIds = learned.map(({ skillId }) => skillId)
  const [described, failed] = learnedIds
  const neople = neopleSkills(new Set([failed!]), {
    [FIRST_SKILL]: {
      type: 'active',
      desc: '설명 첫 줄\n설명 둘째 줄',
      levelInfo: {
        optionDesc: '공격력 : {value1}%',
        rows: [{ level: 1, coolTime: 20, consumeMp: 170, optionValue: { value1: 168 } }]
      }
    },
    [described!]: {
      type: 'passive',
      levelInfo: {
        optionDesc: null,
        rows: [{ level: 1, coolTime: null, consumeMp: null, optionValue: null }]
      }
    }
  })
  const calculator = skillModule([FIRST_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await fetch(new URL('/characters/siroco/first/skill-descriptions', origin))

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    skills: [
      {
        name: `스킬 ${FIRST_SKILL}`,
        kind: 'active',
        description: '설명 첫 줄\n설명 둘째 줄',
        effect: '공격력 : {value1}%',
        levels: [{ level: 1, cooldown: 20, mp: 170, values: { value1: 168 } }]
      },
      {
        name: `스킬 ${described}`,
        kind: 'passive',
        description: null,
        effect: null,
        levels: [{ level: 1, cooldown: null, mp: null, values: {} }]
      }
    ]
  })
  assert.deepEqual(
    neople.requested.toSorted(),
    [...new Set([FIRST_SKILL, ...learnedIds])].toSorted()
  )
  assert.deepEqual(calculator.inputs, [])
})

test('스킬 ID로 설명을 받을 때 고른 스킬만 조회하고 같은 직업의 동시 요청은 스킬 상세를 공유한다', async (t) => {
  const { original, details } = dealer()
  const learned = styleOf(original).active[0]!.skillId
  const levelInfo = { optionDesc: null, rows: [{ level: 1 }] }
  const neople = neopleSkills(new Set(), {
    [FIRST_SKILL]: { type: 'active', levelInfo },
    [learned]: { type: 'active', levelInfo }
  })
  const calculator = skillModule([FIRST_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })
  const description = (characterId: string, skillId: string) =>
    fetch(new URL(`/characters/siroco/${characterId}/skill-descriptions/${skillId}`, origin))

  const responses = await Promise.all([
    description('first', learned),
    description('second', learned)
  ])
  for (const response of responses) {
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), {
      skills: [
        {
          name: `스킬 ${learned}`,
          kind: 'active',
          description: null,
          effect: null,
          levels: [{ level: 1, cooldown: null, mp: null, values: {} }]
        }
      ]
    })
  }
  assert.deepEqual(neople.requested, [learned])

  const unlearned = await description('first', FIRST_SKILL)
  assert.equal(unlearned.status, 200)
  assert.equal((await unlearned.json()).skills[0].name, `스킬 ${FIRST_SKILL}`)

  const unknown = await description('first', SECOND_SKILL)
  assert.equal(unknown.status, 200)
  assert.deepEqual(await unknown.json(), { skills: [] })
  assert.deepEqual(neople.requested, [learned, FIRST_SKILL])
  assert.deepEqual(calculator.inputs, [])
})

test('스킬 퍼쿨에서도 수치 미정 아티팩트 선택 시 기준 표와 미정 항목만 반환한다', async (t) => {
  const item = simulatorCatalogItemSchema.parse({
    id: 'pending-blue',
    kind: 'artifact',
    itemId: null,
    itemName: null,
    itemRarity: '레전더리',
    status: 'pending',
    enabled: true,
    scopes: [{ slotColor: 'BLUE' }]
  })
  const scoring = bossScoring()
  const { origin, moduleInputs } = await bossOrigin(t, scoring, BOSS_DAMAGE, '1', {
    readSimulatorCatalogItems: async () => [item],
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => [],
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  })

  const response = await skillRates(origin, 'first', {
    equipment: [],
    artifacts: { BLUE: item.id },
    legendarySwitching: 4
  })

  assert.deepEqual(response, {
    status: 200,
    body: {
      skillRates: {
        baseline: { ...RATES, bossDamage: BOSS_DAMAGE },
        simulated: null,
        skills: jobSkills([FIRST_SKILL])
      },
      meta: { pendingArtifacts: ['BLUE'], legendarySwitching: { count: 4, status: 'pending' } }
    }
  })
  assert.deepEqual(
    moduleInputs.map(({ bossStats }) => bossStats),
    [WORN_BOSS_STATS]
  )
  assert.equal(scoring.requests[0]?.input.simulation, undefined)
})

test('스킬 퍼쿨에서 아티팩트 상세를 받지 못해도 레전더리 스위칭 상태를 유지한다', async (t) => {
  const item = simulatorCatalogItemSchema.parse({
    id: 'red-artifact',
    kind: 'artifact',
    itemId: 'b'.repeat(32),
    itemName: '합성 붉은 아티팩트',
    itemRarity: '레전더리',
    status: 'ready',
    enabled: true,
    scopes: [{ slotColor: 'RED' }]
  })
  const scoring = bossScoring()
  const { origin, moduleInputs } = await bossOrigin(t, scoring, BOSS_DAMAGE, '1', {
    readSimulatorCatalogItems: async () => [item],
    readAuctionOrbs: async () => [],
    readLabItemPrices: async () => [],
    readCurrencyIcon: async () => null,
    readItemIcon: async () => null,
    readMostWornItemIds: async () => []
  })

  const response = await skillRates(origin, 'first', {
    equipment: [],
    artifacts: { RED: item.id },
    legendarySwitching: 4
  })

  assert.deepEqual(response, {
    status: 200,
    body: {
      skillRates: {
        baseline: { ...RATES, bossDamage: BOSS_DAMAGE },
        simulated: null,
        skills: jobSkills([FIRST_SKILL])
      },
      meta: { legendarySwitching: { count: 4, status: 'pending' } }
    }
  })
  assert.equal(moduleInputs.length, 1)
  assert.equal(scoring.requests[0]?.input.simulation, undefined)
})

test('스킬 퍼쿨에서 스킬 상세 조회가 실패해도 레전더리 스위칭 상태를 유지한다', async (t) => {
  const { details } = dealer()
  const calculator = skillModule([FIRST_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: {
      fetchSkillDetail: async () => {
        throw new Error('skill detail unavailable')
      },
      module: calculator.module
    }
  })

  const response = await skillRates(origin, 'first', {
    equipment: [],
    legendarySwitching: 4
  })

  assert.deepEqual(response, {
    status: 200,
    body: {
      skillRates: {
        baseline: null,
        simulated: null,
        skills: []
      },
      meta: { legendarySwitching: { count: 4, status: 'pending' } }
    }
  })
  assert.equal(calculator.inputs.length, 0)
})
