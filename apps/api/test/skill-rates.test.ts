import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { createNeopleClientForTest } from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { CharacterPayloads } from '@dfragon/server-core/domain/character-detail/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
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
      perCooldown: 15000
    },
    {
      skillId: SECOND_SKILL,
      name: '스킬2',
      requiredLevel: 20,
      learnedLevel: 1,
      level: 1,
      coefficient: 3000,
      cooldown: null,
      perCooldown: null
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
function neopleSkills(failing: ReadonlySet<string> = new Set()) {
  const requested: string[] = []
  const transport = async (request: Request) => {
    const match = SKILL_DETAIL_PATH.exec(new URL(request.url).pathname)
    assert.notEqual(match, null, request.url)
    const [, jobId, skillId] = match!
    requested.push(skillId!)

    if (failing.has(skillId!)) {
      return NativeResponse.json({ error: { status: 500, code: 'DNF999' } }, { status: 500 })
    }

    return NativeResponse.json({ jobId, skillId, name: `스킬 ${skillId}` })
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

async function skillRates(origin: string, characterId: string) {
  const response = await fetch(new URL(`/characters/siroco/${characterId}/skill-rates`, origin))
  const body = await response.json()

  return { status: response.status, body }
}

test('모듈이 스킬 둘을 요구하면 Neople 스킬 상세를 둘 받아 캐릭터 원문과 함께 넘기고, 모듈의 표를 그대로 응답한다', async (t) => {
  const { original, details, jobId, jobGrowId } = dealer()
  const neople = neopleSkills()
  const calculator = skillModule([FIRST_SKILL, SECOND_SKILL])
  const origin = await listen(t, {
    details,
    skillRates: { fetchSkillDetail: neople.fetchSkillDetail, module: calculator.module }
  })

  const response = await skillRates(origin, 'first')

  assert.deepEqual(response, { status: 200, body: { skillRates: RATES } })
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

  assert.deepEqual(response, { status: 200, body: { skillRates: RATES } })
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

  assert.deepEqual(response, {
    status: 200,
    body: { skillRates: { version: '0.2.0', weapon: '광검', rows: RATES.rows.slice(0, 1) } }
  })
  assert.deepEqual(neople.requested, [FIRST_SKILL])
  const { items, ...payloads } = original
  assert.deepEqual((globalThis as Record<symbol, unknown>)[MODULE_INPUT], {
    payloads,
    items,
    skills: { [FIRST_SKILL]: { jobId, skillId: FIRST_SKILL, name: `스킬 ${FIRST_SKILL}` } }
  })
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
