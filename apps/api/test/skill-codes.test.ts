import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { inspect } from 'node:util'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { SkillCodeFailure, SkillCodeService } from '../src/application/skill-codes/index.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'

const SENTINEL = 'SyntheticCodeDoNotLog7291'
const UNAVAILABLE = 'SKILL_CODE_DECODER_UNAVAILABLE'
const FAILED = 'SKILL_CODE_DECODE_FAILED'
const decoded = {
  version: 6,
  jobCode: 17,
  jobId: 'example_job',
  growtype: 2,
  awakening: 3,
  level: 115,
  totalSp: 12500,
  hasMasterContract: true,
  isArena: false,
  skills: [{ id: 42, level: 7 }],
  evolutions: [{ skillId: 42, type: 2 }],
  enhancements: [],
  quickSlots: [null, 42, null, null, null, null, null, null, null, null, null, null, null, 42],
  chains: [
    { slots: [null, null, null, null], resetTimeMs: 0 },
    { slots: [42, null, 42, null], resetTimeMs: 1500 }
  ]
}

const v1WithEvolutions = { version: 1, evolutions: [], enhancements: null, chains: null }
const v6WithoutChains = { version: 6, chains: null }

function decoderReturning(value: unknown) {
  return `export const decodeSkillCode = () => ({ ok: true, value: ${JSON.stringify(value)} })`
}

async function moduleWith(t: TestContext, source: string) {
  const directory = await mkdtemp(join(tmpdir(), 'skill-code-module-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(
    join(directory, 'build-info.json'),
    JSON.stringify({ version: '0.1.0', commit: 'test', profiles: [] })
  )
  await writeFile(
    join(directory, 'index.js'),
    `
export const version = '0.1.0'
export const calculate = () => null
export const requirements = () => null
${source}
`
  )

  return directory
}

async function listen(t: TestContext, moduleDirectory: string | null) {
  const lines: string[] = []
  const statuses: number[] = []
  const unused = t.mock.fn(async (): Promise<never> => assert.fail('Neople 요청이 없어야 한다'))
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    skillRates: { moduleDirectory, fetchSkillDetail: unused },
    writeAccessLog: (line) => lines.push(line)
  })
  t.after(async () => {
    await app.close()
    assert.equal(unused.mock.callCount(), 0)
    assert.equal(lines.join('\n').includes(SENTINEL), false)
    const access = lines
      .map((line) => JSON.parse(line))
      .filter((entry) => entry.route === '/skill-codes/decode')
    assert.deepEqual(
      access.map((entry) => entry.status),
      statuses
    )
    for (const entry of access) {
      if (entry.status === 503) {
        assert.equal(entry.code, UNAVAILABLE)
        assert.deepEqual(
          entry.errorChain.map((error: { name: string }) => error.name),
          ['SkillCodeFailure']
        )
      }
    }
  })
  await app.listen(0, '127.0.0.1')
  const url = new URL('/skill-codes/decode', await app.getUrl())

  async function post(body: string, transfer: 'Content-Length' | 'chunked' = 'Content-Length') {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      ...(transfer === 'chunked'
        ? { body: new Blob([body]).stream(), duplex: 'half' as const }
        : { body })
    })
    const text = await response.text()
    statuses.push(response.status)
    assert.equal(text.includes(SENTINEL), false)
    assert.equal(JSON.stringify([...response.headers]).includes(SENTINEL), false)

    return { status: response.status, body: JSON.parse(text) }
  }

  return { post, lines }
}

test('스킬 코드에서 빈 목록, 빈 체인과 반복 스킬의 칸 위치를 유지하고 구버전의 없는 항목은 null로 응답한다', async (t) => {
  const old = {
    ...decoded,
    version: 1,
    jobCode: 0,
    awakening: 0,
    evolutions: null,
    enhancements: null,
    chains: null
  }
  const directory = await moduleWith(
    t,
    `
    export function decodeSkillCode(code) {
      const value = code.length === 800 ? ${JSON.stringify(decoded)} : ${JSON.stringify(old)}
      return { ok: true, value }
    }
  `
  )
  const { post } = await listen(t, directory)

  assert.deepEqual(await post(JSON.stringify({ code: SENTINEL.padEnd(800, 'x') })), {
    status: 200,
    body: decoded
  })
  assert.deepEqual(await post(JSON.stringify({ code: SENTINEL })), { status: 200, body: old })
})

test('손상된 JSON, 잘못된 code와 추가 속성, 크기 초과는 디코더가 없어도 먼저 거부한다', async (t) => {
  const { post, lines } = await listen(t, null)
  for (const body of [
    `{"code":"${SENTINEL}"`,
    'null',
    '[]',
    '{}',
    '{"code":null}',
    '{"code":1}',
    '{"code":""}',
    JSON.stringify({ code: SENTINEL, extra: true })
  ]) {
    assert.deepEqual(
      await post(body),
      { status: 400, body: { error: { code: 'SKILL_CODE_INVALID_REQUEST' } } },
      body
    )
  }

  assert.deepEqual(await post(JSON.stringify({ code: SENTINEL.padEnd(801, 'x') })), {
    status: 400,
    body: { error: { code: 'SKILL_CODE_TOO_LARGE' } }
  })
  assert.ok(lines.every((line) => JSON.parse(line).status === 400))
})

for (const transfer of ['Content-Length', 'chunked'] as const) {
  test(`${transfer} 요청에서 code가 짧아도 JSON 본문이 8KiB를 넘으면 거부한다`, async (t) => {
    const directory = await moduleWith(t, decoderReturning(decoded))
    const { post } = await listen(t, directory)
    const body = JSON.stringify({ code: SENTINEL }).padEnd(8 * 1024, ' ')

    assert.deepEqual(await post(body, transfer), { status: 200, body: decoded })
    assert.deepEqual(await post(`${body} `, transfer), {
      status: 400,
      body: { error: { code: 'SKILL_CODE_TOO_LARGE' } }
    })
  })
}

for (const [errorCode, code] of [
  ['CODE_TOO_LARGE', 'SKILL_CODE_TOO_LARGE'],
  ['UNSUPPORTED_VERSION', 'SKILL_CODE_UNSUPPORTED_VERSION'],
  ['INVALID_FORMAT', 'SKILL_CODE_INVALID_FORMAT']
]) {
  test(`디코더의 ${errorCode}는 400과 ${code}로 응답한다`, async (t) => {
    const directory = await moduleWith(
      t,
      `export const decodeSkillCode = () => ({ ok: false, errorCode: '${errorCode}' })`
    )
    const { post } = await listen(t, directory)
    assert.deepEqual(await post(JSON.stringify({ code: SENTINEL })), {
      status: 400,
      body: { error: { code } }
    })
  })
}

for (const [name, source, diagnostic] of [
  ['모듈 미설정', null, UNAVAILABLE],
  ['모듈 로드 실패', 'throw new Error("load failed")', UNAVAILABLE],
  ['구버전 모듈', '', UNAVAILABLE],
  ['잘못된 export', 'export const decodeSkillCode = 1', UNAVAILABLE],
  ['v1에 evolutions가 포함된 응답', decoderReturning({ ...decoded, ...v1WithEvolutions }), FAILED],
  ['v6에서 chains가 null인 응답', decoderReturning({ ...decoded, ...v6WithoutChains }), FAILED],
  [
    '잘못된 반환값',
    'export const decodeSkillCode = code => ({ ok: false, errorCode: code })',
    FAILED
  ],
  [
    '디코더 예외',
    `
    export function decodeSkillCode(code) {
      const cause = Object.assign(new Error(code), { code })
      throw Object.assign(new Error(code, { cause }), { name: code, code })
    }
  `,
    FAILED
  ]
] as const) {
  test(`${name}일 때 503과 진단 코드를 남기고 접근 로그의 오류 체인에 원인을 싣지 않는다`, async (t) => {
    const directory = source === null ? null : await moduleWith(t, source)
    const { post, lines } = await listen(t, directory)
    const response = await post(JSON.stringify({ code: SENTINEL }))

    assert.deepEqual(response, { status: 503, body: { error: { code: UNAVAILABLE } } })
    const records = lines.map((line) => JSON.parse(line))
    assert.ok(records.some((entry) => entry.status === undefined && entry.code === diagnostic))
  })
}

test('버전별로 지원하는 항목은 빈 배열로, 지원하지 않는 항목은 null로 받을 수 있다', async () => {
  for (const fields of [
    { version: 2, evolutions: null, enhancements: null, chains: null },
    { version: 3, evolutions: [], enhancements: [], chains: null },
    { version: 4, evolutions: [], enhancements: [], chains: null },
    { version: 5, evolutions: [], enhancements: [], chains: [] }
  ]) {
    const value = { ...decoded, ...fields }
    const service = new SkillCodeService(() => ({ ok: true, value }), assert.fail)

    assert.deepEqual(await service.decode(SENTINEL), value)
  }
})

test('디코더 성공 응답의 필드, 범위, 슬롯 수가 틀리거나 공개 대상 밖의 값이 섞이면 거부한다', async () => {
  for (const fields of [
    { version: 0 },
    { version: 7 },
    v1WithEvolutions,
    { version: 2, evolutions: null, enhancements: [], chains: null },
    { version: 3, evolutions: null, chains: null },
    { version: 3, enhancements: null, chains: null },
    { version: 4, chains: [] },
    v6WithoutChains,
    { jobCode: -1 },
    { jobCode: 18 },
    { awakening: 4 },
    { jobId: SENTINEL },
    { totalSp: '1' },
    { isArena: undefined },
    { hasMasterContract: 1 },
    { skills: [{ id: 42, level: 7, name: SENTINEL }] },
    { evolutions: [{ skillId: 42, type: 0 }] },
    { enhancements: [{ skillId: 42, type: 3 }] },
    { quickSlots: decoded.quickSlots.slice(1) },
    { quickSlots: [...decoded.quickSlots, null] },
    { chains: [{ slots: [null, null, null], resetTimeMs: 0 }] },
    { name: SENTINEL }
  ]) {
    const reports: string[] = []
    const service = new SkillCodeService(
      () => ({ ok: true, value: { ...decoded, ...fields } }),
      (code) => reports.push(code)
    )
    await assert.rejects(
      service.decode(SENTINEL),
      { name: 'SkillCodeFailure', kind: 'DECODER_UNAVAILABLE' },
      JSON.stringify(fields)
    )
    assert.deepEqual(reports, [FAILED])
  }
})

test('디코더가 던진 오류의 메시지, 코드와 원인을 서비스 오류 객체에 보관하지 않는다', async () => {
  const reports: string[] = []
  const service = new SkillCodeService(
    (code) => {
      throw Object.assign(new Error(code, { cause: new Error(code) }), { code })
    },
    (code) => reports.push(code)
  )
  await assert.rejects(service.decode(SENTINEL), (error) => {
    assert.ok(error instanceof SkillCodeFailure)
    assert.equal(error.kind, 'DECODER_UNAVAILABLE')
    assert.equal(error.cause, undefined)
    assert.equal(inspect(error, { showHidden: true, depth: null }).includes(SENTINEL), false)

    return true
  })
  assert.deepEqual(reports, [FAILED])
})
