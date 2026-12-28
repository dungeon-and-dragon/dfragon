import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'
import type { TestContext } from 'node:test'
import {
  createNeopleClientForTest,
  neopleCharacterImageUrl,
  type NeopleTestDependencies
} from '@dfragon/neople'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import { createNeopleCharacterSearch } from '../src/infrastructure/neople/character-search.js'
import type { CharacterCandidateCacheStore } from '../src/application/character-search/repository.js'
import {
  CharacterSearchService,
  emptyCharacterSearchRepository
} from '../src/application/character-search/service.js'
import { NeopleSearchFailure } from '@dfragon/server-core/domain/character-search/index.js'
import {
  parseCharacterCandidatesQuery,
  parseCharacterSearchQuery
} from '../src/domain/character-search/query.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import type {
  CharacterSearchRow,
  NeopleCharacterSearchInput,
  NeopleCharacterSearchResult
} from '../src/domain/character-search/types.js'

// Hono app handle을 만들면 global Response가 바뀐다. 가짜 Neople 응답은 실제 fetch가 돌려주는 원래 class로 만든다.
const NativeResponse = globalThis.Response

const characterName = '후보이름'
const candidatePath = `/characters/candidates?characterName=${encodeURIComponent(characterName)}`
const queryError = {
  error: { code: 'INVALID_SEARCH_QUERY', message: '검색 조건을 확인해 주세요.' }
}
const providerError = {
  error: { code: 'NEOPLE_API_ERROR', message: '캐릭터 검색 중 오류가 발생했습니다.' }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new NativeResponse(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

async function startApp(t: TestContext, dependencies: NeopleTestDependencies): Promise<string> {
  const searchCharacters = createNeopleCharacterSearch(
    createNeopleClientForTest('synthetic-candidates-key', dependencies)
  )
  const unusedProvider = async (): Promise<never> => {
    throw new Error('candidate search must not call detail providers')
  }
  const { app } = await createApiHttpApp({
    search: { searchCharacters },
    details: { fetchDetails: unusedProvider, catalog: new CatalogService(unusedProvider) },
    todayGrade: { fetchShopGrade: unusedProvider }
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')

  return app.getUrl()
}

test('후보는 명성 내림차순, 동률과 null의 공급자 순서로 정렬하고 이미지 URL을 제공한다', async (t) => {
  const origin = await startApp(t, {
    fetch: async () =>
      jsonResponse({
        rows: [
          { characterId: 'null-first', characterName, serverId: 'siroco', fame: null },
          { characterId: 'zero', characterName, serverId: 'cain', fame: 0 },
          {
            characterId: 'tie-first',
            characterName,
            serverId: 'anton',
            fame: 50000,
            jobName: 7,
            jobGrowName: '  '
          },
          { characterId: 'omitted', characterName, serverId: 'bakal' },
          {
            characterId: 'top_A-1',
            characterName,
            serverId: 'hilder',
            serverName: '잘못된 공급자 서버명',
            fame: 60000,
            jobName: '귀검사(남)',
            jobGrowName: '眞 웨펀마스터',
            imageUrl: 'https://untrusted.invalid/image',
            extra: '제외할 값'
          },
          { characterId: 'tie-second', characterName, serverId: 'prey', fame: 50000 }
        ]
      })
  })

  const response = await fetch(`${origin}${candidatePath}`)

  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), {
    rows: [
      {
        characterId: 'top_A-1',
        characterName,
        serverId: 'hilder',
        serverName: '힐더',
        fame: 60000,
        jobName: '귀검사(남)',
        jobGrowName: '眞 웨펀마스터',
        imageUrl: 'https://img-api.neople.co.kr/df/servers/hilder/characters/top_A-1?zoom=1',
        adventureName: null
      },
      {
        characterId: 'tie-first',
        characterName,
        serverId: 'anton',
        serverName: '안톤',
        fame: 50000,
        jobName: null,
        jobGrowName: null,
        imageUrl: 'https://img-api.neople.co.kr/df/servers/anton/characters/tie-first?zoom=1',
        adventureName: null
      },
      {
        characterId: 'tie-second',
        characterName,
        serverId: 'prey',
        serverName: '프레이',
        fame: 50000,
        jobName: null,
        jobGrowName: null,
        imageUrl: 'https://img-api.neople.co.kr/df/servers/prey/characters/tie-second?zoom=1',
        adventureName: null
      },
      {
        characterId: 'zero',
        characterName,
        serverId: 'cain',
        serverName: '카인',
        fame: 0,
        jobName: null,
        jobGrowName: null,
        imageUrl: 'https://img-api.neople.co.kr/df/servers/cain/characters/zero?zoom=1',
        adventureName: null
      },
      {
        characterId: 'null-first',
        characterName,
        serverId: 'siroco',
        serverName: '시로코',
        fame: null,
        jobName: null,
        jobGrowName: null,
        imageUrl: 'https://img-api.neople.co.kr/df/servers/siroco/characters/null-first?zoom=1',
        adventureName: null
      },
      {
        characterId: 'omitted',
        characterName,
        serverId: 'bakal',
        serverName: '바칼',
        fame: null,
        jobName: null,
        jobGrowName: null,
        imageUrl: 'https://img-api.neople.co.kr/df/servers/bakal/characters/omitted?zoom=1',
        adventureName: null
      }
    ]
  })
})

test('후보가 8개를 넘어도 자르지 않고 빈 검색 결과도 성공으로 구분한다', async (t) => {
  const rows = Array.from({ length: 9 }, (_, index) => {
    const characterId = `candidate-${index}`

    return { characterId, characterName, serverId: 'cain', fame: null }
  })
  let calls = 0
  const origin = await startApp(t, {
    fetch: async () => {
      calls += 1
      if (calls === 1) {
        return jsonResponse({ rows })
      }

      return jsonResponse({ rows: [] })
    }
  })

  const populated = await fetch(`${origin}${candidatePath}`)
  assert.equal(populated.status, 200)
  const body = (await populated.json()) as { rows: Array<{ characterId: string }> }
  assert.deepEqual(
    body.rows.map((row) => row.characterId),
    [
      'candidate-0',
      'candidate-1',
      'candidate-2',
      'candidate-3',
      'candidate-4',
      'candidate-5',
      'candidate-6',
      'candidate-7',
      'candidate-8'
    ]
  )

  const empty = await fetch(`${origin}/characters/candidates?characterName=없는이름`)
  assert.equal(empty.status, 200)
  assert.deepEqual(await empty.json(), { rows: [] })
  assert.equal(calls, 2)
})

test('후보 검색 HEAD는 GET처럼 공급자를 불러 200으로 답한다', async (t) => {
  let calls = 0
  const origin = await startApp(t, {
    fetch: async () => {
      calls++

      return jsonResponse({ rows: [] })
    }
  })

  const head = await fetch(origin + candidatePath, { method: 'HEAD' })

  assert.equal(head.status, 200)
  assert.equal(calls, 1)
})

test('실제 HTTP에서 후보 검색은 all과 match를 고정하고 일반 검색은 full, 한 글자면 match로 찾는다', async (t) => {
  const requests: Array<{ url: URL; apiKey: string | string[] | undefined }> = []
  const provider = createServer((request, response) => {
    assert(request.url)
    const url = new URL(request.url, 'http://127.0.0.1')
    const apiKey = request.headers.apikey
    requests.push({ url, apiKey })
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify({ rows: [] }))
  })
  t.after(async () => {
    provider.closeAllConnections()
    await new Promise<void>((resolve, reject) => {
      provider.close((error) => {
        if (error) {
          reject(error)

          return
        }
        resolve()
      })
    })
  })
  await new Promise<void>((resolve, reject) => {
    provider.once('error', reject)
    provider.listen(0, '127.0.0.1', resolve)
  })
  const address = provider.address()
  assert(address && typeof address === 'object')
  const origin = await startApp(t, { fetch, origin: `http://127.0.0.1:${address.port}` })

  for (const name of ['가', '😀', '😀'.repeat(12), '가', '가 나+&/?', '%25=']) {
    const response = await fetch(
      `${origin}/characters/candidates?characterName=${encodeURIComponent(name)}`
    )
    assert.equal(response.status, 200, name)
    assert.deepEqual(await response.json(), { rows: [] })
    const request = requests.at(-1)!
    assert.equal(request.url.pathname, '/df/servers/all/characters')
    assert.deepEqual(Object.fromEntries(request.url.searchParams), {
      characterName: name,
      limit: '200',
      wordType: 'match'
    })
    assert.equal(request.url.searchParams.size, 3)
    assert.equal(request.apiKey, 'synthetic-candidates-key')
  }

  const full = await fetch(`${origin}/characters?characterName=normal&serverId=cain&limit=1`)
  assert.equal(full.status, 200)
  assert.deepEqual(await full.json(), { rows: [] })
  assert.equal(requests.at(-1)!.url.pathname, '/df/servers/cain/characters')
  assert.deepEqual(Object.fromEntries(requests.at(-1)!.url.searchParams), {
    characterName: 'normal',
    limit: '1',
    wordType: 'full'
  })
  assert.equal(requests.at(-1)!.url.searchParams.size, 3)

  const singleCharacter = await fetch(`${origin}/characters?characterName=A`)
  assert.equal(singleCharacter.status, 200)
  assert.deepEqual(Object.fromEntries(requests.at(-1)!.url.searchParams), {
    characterName: 'A',
    limit: '10',
    wordType: 'match'
  })
  assert.equal(requests.length, 8)
})

test('잘못된 후보 query는 정제된 400으로 거절하고 공급자를 호출하지 않는다', async (t) => {
  let calls = 0
  const origin = await startApp(t, {
    fetch: async () => {
      calls += 1

      return jsonResponse({ rows: [] })
    }
  })
  const cases: Array<[string, string]> = [
    ['query 없음', '/characters/candidates'],
    ['빈 이름', '/characters/candidates?characterName='],
    ['13 code point 이름', `/characters/candidates?characterName=${'a'.repeat(13)}`],
    ['앞 공백', '/characters/candidates?characterName=+AB'],
    ['뒤 공백', '/characters/candidates?characterName=AB%20'],
    ['서버 지정', `${candidatePath}&serverId=all`],
    ['limit 지정', `${candidatePath}&limit=200`],
    ['wordType 지정', `${candidatePath}&wordType=match`],
    ['중복 이름', `${candidatePath}&characterName=other`],
    ['인코딩된 중복 이름', `${candidatePath}&character%4Eame=other`],
    ['배열 key', '/characters/candidates?characterName[]=AB'],
    ['인코딩된 객체 key', '/characters/candidates?characterName%5Bx%5D=AB'],
    ['빈 query component', `${candidatePath}&`],
    ['깨진 percent escape', '/characters/candidates?characterName=%'],
    ['잘못된 UTF-8', '/characters/candidates?characterName=%FF'],
    ['잘린 UTF-8', '/characters/candidates?characterName=%E3%81'],
    ['surrogate 인코딩', '/characters/candidates?characterName=%ED%A0%80'],
    ['미지원 key', `${candidatePath}&unknown=value`]
  ]
  for (const [name, path] of cases) {
    await t.test(name, async () => {
      const response = await fetch(`${origin}${path}`)
      assert.equal(response.status, 400)
      assert.deepEqual(await response.json(), queryError)
      assert.equal(calls, 0)
    })
  }
})

test('대소문자만 다른 이름은 오류 없이 후보에서 빼고 이름이 같은 캐릭터만 반환한다', async (t) => {
  const latinName = 'exe'
  const origin = await startApp(t, {
    fetch: async () =>
      jsonResponse({
        rows: [
          { characterId: 'upper', characterName: 'EXE', serverId: 'cain', fame: 300 },
          { characterId: 'exact', characterName: latinName, serverId: 'siroco', fame: 200 },
          { characterId: 'mixed', characterName: 'Exe', serverId: 'bakal', fame: 100 }
        ]
      })
  })

  const response = await fetch(`${origin}/characters/candidates?characterName=${latinName}`)
  assert.equal(response.status, 200)
  const body = (await response.json()) as { rows: Array<{ characterId: string }> }
  assert.deepEqual(
    body.rows.map((row) => row.characterId),
    ['exact']
  )
})

test('잘못된 후보 이름, 서버와 이미지 경로 값은 부분 결과 없이 전체 502로 거절한다', async (t) => {
  const valid = { characterId: 'safe-id', characterName, serverId: 'cain', fame: 1 }
  const cases: Array<[string, Record<string, unknown>]> = [
    ['검색어와 다른 이름', { characterName: '다른이름' }],
    ['all 서버', { serverId: 'all' }],
    ['미등록 서버', { serverId: 'future-server' }],
    ['prototype key 서버', { serverId: '__proto__' }],
    ['현재 경로 ID', { characterId: '.' }],
    ['상위 경로 ID', { characterId: '..' }],
    ['경로를 포함한 ID', { characterId: 'id/other' }],
    ['query를 포함한 ID', { characterId: 'id?zoom=2' }],
    ['percent 인코딩을 포함한 ID', { characterId: 'id%2Fother' }],
    ['앞뒤 공백 ID', { characterId: ' id ' }],
    ['후행 개행 ID', { characterId: 'safe-id\n' }],
    ['257자 ID', { characterId: 'a'.repeat(257) }],
    ['문자열 명성', { fame: '1' }]
  ]
  for (const [name, change] of cases) {
    await t.test(name, async (context) => {
      const origin = await startApp(context, {
        fetch: async () => jsonResponse({ rows: [valid, { ...valid, ...change }] })
      })
      const response = await fetch(`${origin}${candidatePath}`)
      assert.equal(response.status, 502)
      assert.deepEqual(await response.json(), providerError)
    })
  }
})

test('후보의 ID 검증은 256자 안전 문자를 허용한다', async (t) => {
  const safeId = 'A0_-'.repeat(64)
  const origin = await startApp(t, {
    fetch: async () =>
      jsonResponse({
        rows: [{ characterId: safeId, characterName, serverId: 'cain', fame: null }]
      })
  })

  const candidate = await fetch(`${origin}${candidatePath}`)
  assert.equal(candidate.status, 200)
  assert.deepEqual(await candidate.json(), {
    rows: [
      {
        characterId: safeId,
        characterName,
        serverId: 'cain',
        serverName: '카인',
        fame: null,
        jobName: null,
        jobGrowName: null,
        imageUrl: `https://img-api.neople.co.kr/df/servers/cain/characters/${safeId}?zoom=1`,
        adventureName: null
      }
    ]
  })
})

test('일반 검색은 이름이 검색어로 시작하는 캐릭터만 후보와 같은 모양으로 명성과 관계없이 이름순으로 반환한다', async (t) => {
  const origin = await startApp(t, {
    fetch: async () =>
      jsonResponse({
        rows: [
          { characterId: 'low', characterName: '홍길동', serverId: 'cain', fame: 100 },
          { characterId: 'middle', characterName: '김홍길', serverId: 'cain', fame: 900 },
          { characterId: 'exact', characterName: '홍길', serverId: 'anton', fame: null },
          {
            characterId: 'high',
            characterName: '홍길순',
            serverId: 'bakal',
            fame: 500,
            jobName: '귀검사(남)',
            jobGrowName: '眞 웨펀마스터'
          }
        ]
      })
  })

  const response = await fetch(`${origin}/characters?characterName=${encodeURIComponent('홍길')}`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    rows: [
      {
        characterId: 'exact',
        characterName: '홍길',
        serverId: 'anton',
        serverName: '안톤',
        fame: null,
        jobName: null,
        jobGrowName: null,
        imageUrl: 'https://img-api.neople.co.kr/df/servers/anton/characters/exact?zoom=1',
        score: null
      },
      {
        characterId: 'low',
        characterName: '홍길동',
        serverId: 'cain',
        serverName: '카인',
        fame: 100,
        jobName: null,
        jobGrowName: null,
        imageUrl: 'https://img-api.neople.co.kr/df/servers/cain/characters/low?zoom=1',
        score: null
      },
      {
        characterId: 'high',
        characterName: '홍길순',
        serverId: 'bakal',
        serverName: '바칼',
        fame: 500,
        jobName: '귀검사(남)',
        jobGrowName: '眞 웨펀마스터',
        imageUrl: 'https://img-api.neople.co.kr/df/servers/bakal/characters/high?zoom=1',
        score: null
      }
    ]
  })
})

test('일반 검색도 미등록 서버나 경로를 포함한 ID는 부분 결과 없이 전체 502로 거절한다', async (t) => {
  const valid = { characterId: 'valid', characterName: '홍길동', serverId: 'cain', fame: 1 }
  for (const [name, change] of [
    ['미등록 서버', { serverId: 'future-server' }],
    ['경로를 포함한 ID', { characterId: 'id/other' }]
  ] as const) {
    await t.test(name, async (context) => {
      const origin = await startApp(context, {
        fetch: async () => jsonResponse({ rows: [valid, { ...valid, ...change }] })
      })
      const response = await fetch(
        `${origin}/characters?characterName=${encodeURIComponent('홍길')}`
      )
      assert.equal(response.status, 502)
      assert.deepEqual(await response.json(), providerError)
    })
  }
})

test('공급자 실패는 빈 후보로 숨기지 않으며 같은 IP의 공대 12명 이상 검색도 IP별 한도로 거절하지 않는다', async (t) => {
  let calls = 0
  const origin = await startApp(t, {
    fetch: async () => {
      calls += 1
      if (calls === 1) {
        return jsonResponse({ error: { code: 'API901' }, rows: [] }, 503)
      }

      return jsonResponse({ rows: [] })
    }
  })
  const failed = await fetch(`${origin}${candidatePath}`)
  assert.equal(failed.status, 502)
  assert.deepEqual(await failed.json(), providerError)

  const fullPath = '/characters?characterName=normal'
  for (let index = 1; index <= 12; index += 1) {
    const path = index % 2 === 0 ? `/characters/candidates?characterName=fixture${index}` : fullPath
    const response = await fetch(`${origin}${path}`)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { rows: [] })
  }
  assert.equal(calls, 13)
})

const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

function candidateRow(name: string, characterId: string): CharacterSearchRow {
  return {
    characterId,
    characterName: name,
    serverId: 'cain',
    serverName: '카인',
    fame: 100,
    jobName: null,
    jobGrowName: null
  }
}

function candidateInput(name: string): NeopleCharacterSearchInput {
  return parseCharacterCandidatesQuery(
    `/characters/candidates?characterName=${encodeURIComponent(name)}`
  )
}

function createCountingSearch(
  search: (
    input: NeopleCharacterSearchInput,
    signal?: AbortSignal
  ) => Promise<NeopleCharacterSearchResult>,
  candidateStore?: CharacterCandidateCacheStore
) {
  const names: string[] = []
  const service = new CharacterSearchService(
    emptyCharacterSearchRepository,
    async (input, signal) => {
      names.push(input.characterName)

      return search(input, signal)
    },
    neopleCharacterImageUrl,
    candidateStore
  )

  return { service, names }
}

test('24시간 안에 같은 이름을 다시 검색하면 Neople을 부르지 않고 24시간이 지나면 다시 부른다', async (t) => {
  // lru-cache는 performance.now로 유효 기간을 재므로 가짜 Date 시계를 따르게 한다.
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-10-31T00:00:00Z') })
  t.mock.method(performance, 'now', () => Date.now())
  const { service, names } = createCountingSearch(async (input) => ({
    rows: [candidateRow(input.characterName, `id-${names.length}`)]
  }))

  const first = await service.candidates(candidateInput(characterName))
  t.mock.timers.tick(23 * HOUR_MS)
  const withinDay = await service.candidates(candidateInput(characterName))
  t.mock.timers.tick(2 * HOUR_MS)
  const nextDay = await service.candidates(candidateInput(characterName))

  assert.equal(names.length, 2)
  assert.equal(first.source, 'neople')
  assert.equal(withinDay.source, 'cache')
  assert.deepEqual(withinDay.result, first.result)
  assert.equal(nextDay.source, 'neople')
  assert.notDeepEqual(nextDay.result, first.result)
})

test('실패한 후보 검색은 저장하지 않고 빈 결과는 5분 동안 저장한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-10-31T00:00:00Z') })
  t.mock.method(performance, 'now', () => Date.now())
  const outcomes: Array<() => NeopleCharacterSearchResult> = [
    () => {
      throw new NeopleSearchFailure('api')
    },
    () => ({ rows: [] }),
    () => ({ rows: [candidateRow(characterName, 'created-later')] })
  ]
  const write = t.mock.fn<CharacterCandidateCacheStore['write']>(async () => true)
  const { service, names } = createCountingSearch(async () => outcomes[names.length - 1]!(), {
    read: async () => null,
    write
  })
  t.after(() => service.close())

  await assert.rejects(service.candidates(candidateInput(characterName)), NeopleSearchFailure)
  const empty = await service.candidates(candidateInput(characterName))
  t.mock.timers.tick(5 * MINUTE_MS - 1)
  const cachedEmpty = await service.candidates(candidateInput(characterName))
  t.mock.timers.tick(1)
  const created = await service.candidates(candidateInput(characterName))
  const cached = await service.candidates(candidateInput(characterName))

  assert.deepEqual(empty.result, { rows: [] })
  assert.deepEqual(cachedEmpty, { source: 'cache', result: { rows: [] } })
  assert.deepEqual(
    created.result.rows.map((row) => row.characterId),
    ['created-later']
  )
  assert.equal(cached.source, 'cache')
  assert.equal(names.length, 3)
  assert.deepEqual(
    write.mock.calls.map(({ arguments: [, entry] }) => entry.candidates),
    [[], [candidateRow(characterName, 'created-later')]]
  )
})

test('동시 DB hit는 저장한 후보를 공유하고 남은 TTL까지만 메모리에서 응답한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-10-31T00:00:00Z') })
  t.mock.method(performance, 'now', () => Date.now())
  const stored = {
    candidates: [candidateRow(characterName, 'persisted')],
    expiresAt: new Date(Date.now() + MINUTE_MS)
  }
  const read = t.mock.fn(async () => stored)
  const { service, names } = createCountingSearch(
    async () => ({ rows: [candidateRow(characterName, 'refreshed')] }),
    { read, write: async () => true }
  )
  const input = candidateInput(characterName)
  const [first, joined] = await Promise.all([service.candidates(input), service.candidates(input)])
  t.mock.timers.tick(MINUTE_MS - 1)
  const cached = await service.candidates(input)

  assert.equal(first.source, 'cache')
  assert.equal(first.result.rows[0]?.characterId, 'persisted')
  assert.deepEqual(joined, first)
  assert.deepEqual(cached, first)
  assert.equal(read.mock.callCount(), 1)
  assert.deepEqual(names, [])

  t.mock.timers.tick(1)
  const refreshed = await service.candidates(input)
  assert.equal(refreshed.source, 'neople')
  assert.equal(refreshed.result.rows[0]?.characterId, 'refreshed')
  assert.equal(read.mock.callCount(), 2)
  assert.deepEqual(names, [characterName])
})

test('DB 캐시 읽기와 쓰기가 실패해도 Neople 결과는 메모리에 남긴다', async () => {
  const unavailable = async (): Promise<never> => {
    throw new Error('candidate cache is unavailable')
  }
  const { service, names } = createCountingSearch(
    async () => ({ rows: [candidateRow(characterName, 'from-neople')] }),
    { read: unavailable, write: unavailable }
  )
  const input = candidateInput(characterName)

  const fetched = await service.candidates(input)
  const cached = await service.candidates(input)

  assert.equal(fetched.source, 'neople')
  assert.equal(cached.source, 'cache')
  assert.equal(fetched.result.rows[0]?.characterId, 'from-neople')
  assert.deepEqual(cached.result, fetched.result)
  assert.deepEqual(names, [characterName])
})

test('더 최근 결과가 DB에 있으면 늦은 Neople 응답을 메모리에 남기지 않는다', async () => {
  const stored = {
    candidates: [candidateRow(characterName, 'newer')],
    expiresAt: new Date(Date.now() + MINUTE_MS)
  }
  let hasNewer = false
  const { service, names } = createCountingSearch(
    async () => {
      hasNewer = true

      return { rows: [candidateRow(characterName, 'older')] }
    },
    { read: async () => (hasNewer ? stored : null), write: async () => false }
  )
  const input = candidateInput(characterName)

  await service.candidates(input)
  const cached = await service.candidates(input)

  assert.equal(cached.source, 'cache')
  assert.equal(cached.result.rows[0]?.characterId, 'newer')
  assert.deepEqual(names, [characterName])
})

test('모든 요청이 취소된 조회의 늦은 응답은 새 조회를 덮거나 DB에 쓰지 않는다', async (t) => {
  let markStarted!: (signal: AbortSignal | undefined) => void
  const started = new Promise<AbortSignal | undefined>((resolve) => {
    markStarted = resolve
  })
  let release!: (result: NeopleCharacterSearchResult) => void
  const pending = new Promise<NeopleCharacterSearchResult>((resolve) => {
    release = resolve
  })
  const writes = t.mock.fn<CharacterCandidateCacheStore['write']>(async () => true)
  let requests = 0
  const { service } = createCountingSearch(
    async (_input, signal) => {
      requests++
      if (requests === 1) {
        markStarted(signal)

        return pending
      }

      return { rows: [candidateRow(characterName, 'new-response')] }
    },
    { read: async () => null, write: writes }
  )
  const input = candidateInput(characterName)
  const first = new AbortController()
  const second = new AbortController()
  const firstRequest = service.candidates(input, first.signal)
  const secondRequest = service.candidates(input, second.signal)
  const sharedSignal = await started
  assert(sharedSignal)

  first.abort()
  await assert.rejects(firstRequest, { name: 'AbortError' })
  assert.equal(sharedSignal.aborted, false)
  second.abort()
  await assert.rejects(secondRequest, { name: 'AbortError' })
  assert.equal(sharedSignal.aborted, true)

  const refreshed = await service.candidates(input)
  release({ rows: [candidateRow(characterName, 'late-response')] })
  await new Promise((resolve) => setImmediate(resolve))
  const cached = await service.candidates(input)

  assert.equal(refreshed.result.rows[0]?.characterId, 'new-response')
  assert.deepEqual(cached, { source: 'cache', result: refreshed.result })
  assert.equal(writes.mock.callCount(), 1)
  assert.deepEqual(writes.mock.calls[0]?.arguments[1].candidates, [
    candidateRow(characterName, 'new-response')
  ])
})

test('같은 이름의 동시 후보 요청은 Neople 검색 하나를 함께 기다리고 실패도 함께 받는다', async (t) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let fail = false
  const { service, names } = createCountingSearch(async (input) => {
    await gate
    if (fail) {
      throw new NeopleSearchFailure('timeout')
    }

    return { rows: [candidateRow(input.characterName, 'shared-id')] }
  })
  t.after(() => service.close())

  const concurrent = [
    service.candidates(candidateInput(characterName)),
    service.candidates(candidateInput(characterName)),
    service.candidates(candidateInput(characterName))
  ]
  release()
  const results = await Promise.all(concurrent)

  assert.equal(names.length, 1)
  assert.deepEqual(
    results.map(({ source }) => source),
    ['neople', 'shared', 'shared']
  )
  assert.deepEqual(results[1]!.result, results[0]!.result)

  const failedName = '실패이름'
  fail = true
  const failures = await Promise.allSettled([
    service.candidates(candidateInput(failedName)),
    service.candidates(candidateInput(failedName))
  ])
  assert.deepEqual(
    failures.map(({ status }) => status),
    ['rejected', 'rejected']
  )
  assert.equal(names.length, 2)
})

test('대소문자만 다른 이름은 따로 검색하고 따로 저장한다', async (t) => {
  const { service, names } = createCountingSearch(async (input) => ({
    rows: [candidateRow(input.characterName, `id-${input.characterName}`)]
  }))
  t.after(() => service.close())

  const lower = await service.candidates(candidateInput('exe'))
  const upper = await service.candidates(candidateInput('EXE'))
  const lowerAgain = await service.candidates(candidateInput('exe'))

  assert.deepEqual(names, ['exe', 'EXE'])
  assert.deepEqual(
    [lower, upper, lowerAgain].map(({ result }) => result.rows.map((row) => row.characterId)),
    [['id-exe'], ['id-EXE'], ['id-exe']]
  )
})

test('서버 종료 뒤에는 저장한 후보도 돌려주지 않고 진행 중이던 검색은 응답을 마친다', async () => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const storedName = '저장이름'
  const { service, names } = createCountingSearch(async (input) => {
    if (input.characterName !== storedName) {
      await gate
    }

    return { rows: [candidateRow(input.characterName, 'fixture-id')] }
  })
  await service.candidates(candidateInput(storedName))
  const pending = service.candidates(candidateInput(characterName))

  await service.close()
  release()

  assert.equal((await pending).result.rows.length, 1)
  for (const name of [storedName, characterName]) {
    await assert.rejects(service.candidates(candidateInput(name)), NeopleSearchFailure)
  }
  assert.equal(names.length, 2)
})

test('후보마다 DB에 저장된 모험단명을 한 번에 읽어 붙이고 저장되지 않은 캐릭터는 null이다', async () => {
  const reads: string[][] = []
  const service = new CharacterSearchService(
    {
      ...emptyCharacterSearchRepository,
      readAdventureNames: async (characters) => {
        reads.push(characters.map(({ serverId, characterId }) => `${serverId}/${characterId}`))

        return [
          { serverId: 'cain', characterId: 'stored', adventureName: '합성모험단', removed: false }
        ]
      }
    },
    async (input) => ({
      rows: [
        candidateRow(input.characterName, 'stored'),
        {
          ...candidateRow(input.characterName, 'stored'),
          serverId: 'siroco',
          serverName: '시로코'
        },
        candidateRow(input.characterName, 'unknown')
      ]
    }),
    neopleCharacterImageUrl
  )

  const { result } = await service.candidates(candidateInput(characterName))

  assert.deepEqual(
    result.rows.map(({ serverId, characterId, adventureName }) => ({
      serverId,
      characterId,
      adventureName
    })),
    [
      { serverId: 'cain', characterId: 'stored', adventureName: '합성모험단' },
      { serverId: 'siroco', characterId: 'stored', adventureName: null },
      { serverId: 'cain', characterId: 'unknown', adventureName: null }
    ]
  )
  assert.deepEqual(reads, [['cain/stored', 'siroco/stored', 'cain/unknown']])
})

test('캐시한 후보에도 모험단명은 응답할 때마다 DB에서 새로 읽는다', async () => {
  let adventureName = '옛모험단'
  let searches = 0
  const service = new CharacterSearchService(
    {
      ...emptyCharacterSearchRepository,
      readAdventureNames: async () => [
        { serverId: 'cain', characterId: 'renamed', adventureName, removed: false }
      ]
    },
    async (input) => {
      searches++

      return { rows: [candidateRow(input.characterName, 'renamed')] }
    },
    neopleCharacterImageUrl
  )

  const first = await service.candidates(candidateInput(characterName))
  adventureName = '새모험단'
  const cached = await service.candidates(candidateInput(characterName))

  assert.equal(searches, 1)
  assert.equal(cached.source, 'cache')
  assert.deepEqual(
    [first, cached].map(({ result }) => result.rows[0]?.adventureName),
    ['옛모험단', '새모험단']
  )
})

test('후보가 없으면 모험단명을 읽지 않는다', async () => {
  const service = new CharacterSearchService(
    {
      ...emptyCharacterSearchRepository,
      readAdventureNames: async () => {
        throw new Error('빈 후보는 DB를 읽지 않아야 한다')
      }
    },
    async () => ({ rows: [] }),
    neopleCharacterImageUrl
  )

  assert.deepEqual((await service.candidates(candidateInput(characterName))).result, { rows: [] })
})

test('일반 검색은 결과 캐릭터의 저장된 점수를 한 번에 읽어 종류, 근사 여부와 함께 붙이고 저장되지 않은 캐릭터는 null이다', async () => {
  const reads: string[][] = []
  const service = new CharacterSearchService(
    {
      ...emptyCharacterSearchRepository,
      readCharacterScores: async (characters) => {
        reads.push(characters.map(({ serverId, characterId }) => `${serverId}/${characterId}`))

        return [
          {
            serverId: 'cain',
            characterId: 'dealer',
            kind: 'equipment',
            value: 1234567,
            approximateSource: null
          },
          {
            serverId: 'cain',
            characterId: 'buffer',
            kind: 'buff',
            value: 4321000,
            approximateSource: 'synthetic-source'
          }
        ]
      }
    },
    async () => ({
      rows: [
        candidateRow('가딜러', 'dealer'),
        candidateRow('나버퍼', 'buffer'),
        { ...candidateRow('다딜러', 'dealer'), serverId: 'siroco', serverName: '시로코' }
      ]
    }),
    neopleCharacterImageUrl
  )

  const { rows } = await service.search(parseCharacterSearchQuery('/characters?characterName=ab'))

  assert.deepEqual(
    rows.map(({ serverId, characterId, score }) => ({ serverId, characterId, score })),
    [
      {
        serverId: 'cain',
        characterId: 'dealer',
        score: { calculator: 'equipment', value: 1234567, approximate: null }
      },
      {
        serverId: 'cain',
        characterId: 'buffer',
        score: { calculator: 'buff', value: 4321000, approximate: { source: 'synthetic-source' } }
      },
      { serverId: 'siroco', characterId: 'dealer', score: null }
    ]
  )
  assert.deepEqual(reads, [['cain/dealer', 'cain/buffer', 'siroco/dealer']])
})

test('일반 검색 결과가 없으면 점수를 읽지 않는다', async () => {
  const service = new CharacterSearchService(
    {
      ...emptyCharacterSearchRepository,
      readCharacterScores: async () => {
        throw new Error('빈 결과는 DB를 읽지 않아야 한다')
      }
    },
    async () => ({ rows: [] }),
    neopleCharacterImageUrl
  )

  assert.deepEqual(
    await service.search(parseCharacterSearchQuery('/characters?characterName=ab')),
    { rows: [] }
  )
})

const unavailableSearch = async (): Promise<never> => {
  throw new NeopleSearchFailure('unavailable')
}

function storedRow(serverId: string, characterId: string, fame: number | null) {
  return {
    serverId,
    characterId,
    characterName,
    fame,
    jobName: '귀검사(남)',
    jobGrowName: '眞 웨펀마스터'
  }
}

test('Neople 점검 중 일반 검색은 DB에 저장한 같은 이름 캐릭터를 점수와 함께 준다', async () => {
  const service = new CharacterSearchService(
    {
      ...emptyCharacterSearchRepository,
      searchCharacters: async () => [storedRow('cain', 'stored', 100)],
      readAdventureNames: async () => assert.fail('DB 검색에서 이미 제거 상태를 적용했다'),
      readCharacterScores: async () => [
        {
          serverId: 'cain',
          characterId: 'stored',
          kind: 'equipment',
          value: 1741,
          approximateSource: null
        }
      ]
    },
    unavailableSearch,
    neopleCharacterImageUrl
  )

  const { rows } = await service.search(
    parseCharacterSearchQuery(`/characters?characterName=${encodeURIComponent(characterName)}`)
  )

  assert.deepEqual(
    rows.map(({ serverName, characterId, score }) => ({ serverName, characterId, score })),
    [
      {
        serverName: '카인',
        characterId: 'stored',
        score: { calculator: 'equipment', value: 1741, approximate: null }
      }
    ]
  )
})

test('Neople 점검 중 DB에 같은 이름이 없거나 DB를 읽지 못하면 검색은 점검 오류를 그대로 준다', async () => {
  for (const searchCharacters of [
    async () => [],
    async (): Promise<never> => {
      throw new Error('database down')
    }
  ]) {
    const service = new CharacterSearchService(
      { ...emptyCharacterSearchRepository, searchCharacters },
      unavailableSearch,
      neopleCharacterImageUrl
    )

    await assert.rejects(
      service.search(
        parseCharacterSearchQuery(`/characters?characterName=${encodeURIComponent(characterName)}`)
      ),
      { kind: 'unavailable' }
    )
  }
})

test('점검이 아닌 Neople 검색 실패는 DB를 읽지 않고 그 오류를 준다', async () => {
  let storedReads = 0
  const service = new CharacterSearchService(
    {
      ...emptyCharacterSearchRepository,
      searchCharacters: async () => {
        storedReads++

        return [storedRow('cain', 'stored', 100)]
      }
    },
    async () => {
      throw new NeopleSearchFailure('api')
    },
    neopleCharacterImageUrl
  )

  await assert.rejects(service.candidates(candidateInput(characterName)), { kind: 'api' })
  await assert.rejects(
    service.search(
      parseCharacterSearchQuery(`/characters?characterName=${encodeURIComponent(characterName)}`)
    ),
    { kind: 'api' }
  )
  assert.equal(storedReads, 0)
})

test('API app은 점검 중 일반 검색에 받은 DB 검색 함수를 쓰고 후보 검색에는 쓰지 않는다', async (t) => {
  const unusedProvider = async (): Promise<never> => {
    throw new Error('candidate search must not call detail providers')
  }
  let storedReads = 0
  const { app } = await createApiHttpApp({
    search: {
      searchCharacters: unavailableSearch,
      searchStoredCharacters: async () => {
        storedReads++

        return [storedRow('cain', 'stored', 100)]
      }
    },
    details: { fetchDetails: unusedProvider, catalog: new CatalogService(unusedProvider) },
    todayGrade: { fetchShopGrade: unusedProvider }
  })
  t.after(() => app.close())
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()

  const candidates = await fetch(`${origin}${candidatePath}`)
  const readsAfterCandidates = storedReads
  const search = await fetch(
    `${origin}/characters?characterName=${encodeURIComponent(characterName)}`
  )
  const body = await search.json()

  assert.equal(candidates.status, 503)
  assert.equal(readsAfterCandidates, 0)
  assert.equal(search.status, 200)
  assert.deepEqual(
    body.rows.map((row: { characterId: string }) => row.characterId),
    ['stored']
  )
})

test('일반 검색과 캐시된 후보에서 제거한 캐릭터만 빼고 복구하면 다시 보여 준다', async () => {
  let removed = false
  const service = new CharacterSearchService(
    {
      ...emptyCharacterSearchRepository,
      readAdventureNames: async () => [
        { serverId: 'cain', characterId: 'same', adventureName: '모험단', removed }
      ]
    },
    async () => {
      const cain = candidateRow(characterName, 'same')
      const siroco = candidateRow(characterName, 'same')

      return { rows: [cain, { ...siroco, serverId: 'siroco', serverName: '시로코' }] }
    },
    neopleCharacterImageUrl
  )

  const input = candidateInput(characterName)
  const servers = ({ rows }: NeopleCharacterSearchResult) => rows.map(({ serverId }) => serverId)

  const initial = await service.candidates(input)
  assert.deepEqual(servers(initial.result), ['cain', 'siroco'])
  removed = true
  const search = await service.search({ ...input, limit: 1 })
  assert.deepEqual(servers(search), ['siroco'])
  const cached = await service.candidates(input)
  assert.equal(cached.source, 'cache')
  assert.deepEqual(servers(cached.result), ['siroco'])
  removed = false
  const restoredSearch = await service.search(input)
  assert.deepEqual(servers(restoredSearch), ['cain', 'siroco'])
  const restored = await service.candidates(input)
  assert.deepEqual(servers(restored.result), ['cain', 'siroco'])
})
