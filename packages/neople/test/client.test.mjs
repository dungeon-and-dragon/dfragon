import assert from 'node:assert/strict'
import test from 'node:test'
import { NeopleRequestFailure, createNeopleClientForTest } from '@dfragon/neople'

// 합성 key다. 실제 Neople credential이 아니다.
const apiKey = 'synthetic-neople-key'
const signal = new AbortController().signal
const identity = { serverId: 'cain', characterId: 'a/b c' }
// 합성 캐릭터의 기본 정보다.
const basic = {
  ...identity,
  characterName: '이름',
  level: 115,
  jobId: 'job-1',
  jobGrowId: 'grow-1',
  jobName: '귀검사(남)',
  jobGrowName: '眞 웨펀마스터',
  fame: 60000,
  adventureName: '모험단',
  guildId: null,
  guildName: null
}

function recordingClient(body) {
  const requests = []
  const calls = []
  const neople = createNeopleClientForTest(apiKey, {
    origin: 'http://neople.test',
    recordCall: (operation) => calls.push(operation),
    fetch: async (request) => {
      requests.push(request)

      return Response.json(body)
    }
  })

  return { neople, requests, calls }
}

test('endpoint마다 고정 경로와 encode한 값, query로 한 번 부르고 key는 헤더로만 보낸다', async () => {
  const character = { ...identity, characterName: '이름', status: [], buff: null }
  const cases = [
    {
      operation: 'searchCharacters',
      call: (neople) =>
        neople.searchCharacters('ca/in', {
          characterName: '가 나+&',
          limit: 10,
          wordType: 'match'
        }),
      body: { rows: [] },
      url: 'http://neople.test/df/servers/ca%2Fin/characters?characterName=%EA%B0%80+%EB%82%98%2B%26&limit=10&wordType=match'
    },
    {
      operation: 'character',
      call: (neople) => neople.character(identity, 'status', signal),
      body: character,
      url: 'http://neople.test/df/servers/cain/characters/a%2Fb%20c/status'
    },
    {
      operation: 'character',
      call: (neople) => neople.character(identity, 'skill_style', signal),
      body: { ...identity, characterName: '이름', skill: { style: { active: [] } } },
      url: 'http://neople.test/df/servers/cain/characters/a%2Fb%20c/skill/style'
    },
    {
      operation: 'characterBasic',
      call: (neople) => neople.characterBasic(identity),
      body: basic,
      url: 'http://neople.test/df/servers/cain/characters/a%2Fb%20c'
    },
    {
      operation: 'characterTimeline',
      call: (neople) => neople.characterTimeline(identity, { next: 'cursor' }),
      body: { timeline: { rows: [], next: null } },
      url: 'http://neople.test/df/servers/cain/characters/a%2Fb%20c/timeline?next=cursor'
    },
    {
      operation: 'multiItems',
      call: (neople) => neople.multiItems(['item-1', 'item-2'], signal),
      body: { rows: [] },
      url: 'http://neople.test/df/multi/items?itemIds=item-1%2Citem-2'
    },
    {
      operation: 'itemShop',
      call: (neople) => neople.itemShop('item/1', signal),
      body: { itemGradeValue: 42 },
      url: 'http://neople.test/df/items/item%2F1/shop'
    },
    {
      operation: 'auction',
      call: (neople) =>
        neople.auction({
          itemName: '레어 소울 결정',
          wordType: 'match',
          sort: 'unitPrice:asc',
          limit: 10
        }),
      body: {
        rows: [
          { itemId: 'item-1', itemName: '레어 소울 결정', itemRarity: '레어', unitPrice: 1200 }
        ]
      },
      url: 'http://neople.test/df/auction?itemName=%EB%A0%88%EC%96%B4+%EC%86%8C%EC%9A%B8+%EA%B2%B0%EC%A0%95&wordType=match&sort=unitPrice%3Aasc&limit=10'
    },
    {
      operation: 'auction',
      call: (neople) =>
        neople.auctionByItemId({ itemId: 'item+1', sort: 'unitPrice:asc', limit: 400 }),
      body: { rows: [{ itemId: 'item+1', unitPrice: 300, count: 2 }] },
      url: 'http://neople.test/df/auction?itemId=item%2B1&sort=unitPrice%3Aasc&limit=400'
    },
    {
      operation: 'auctionSold',
      call: (neople) => neople.auctionSold({ itemId: 'item+1', limit: 100 }),
      body: {
        rows: [{ itemId: 'item+1', unitPrice: 200, count: 5, soldDate: '2026-12-01 09:20:31' }]
      },
      url: 'http://neople.test/df/auction-sold?itemId=item%2B1&limit=100'
    },
    {
      operation: 'searchItems',
      call: (neople) =>
        neople.searchItems({ itemName: '레어 소울 결정', wordType: 'match', limit: 10 }),
      body: { rows: [{ itemId: 'item-1', itemName: '레어 소울 결정', itemRarity: '레어' }] },
      url: 'http://neople.test/df/items?itemName=%EB%A0%88%EC%96%B4+%EC%86%8C%EC%9A%B8+%EA%B2%B0%EC%A0%95&wordType=match&limit=10'
    },
    {
      operation: 'skill',
      call: (neople) => neople.skill('job/1', 'skill 1'),
      body: { jobId: 'job/1', name: '스킬' },
      url: 'http://neople.test/df/skills/job%2F1/skill%201'
    }
  ]
  for (const { operation, call, body, url } of cases) {
    const { neople, requests, calls } = recordingClient(body)
    assert.deepEqual(await call(neople), body, url)
    assert.equal(requests.length, 1, url)
    assert.equal(requests[0].url, url)
    assert.equal(requests[0].headers.get('apikey'), apiKey, url)
    assert.equal(requests[0].redirect, 'error', url)
    assert.deepEqual(calls, [operation], url)
  }
})

test('itemId로 조회한 매물과 거래 내역에서 시세 계산에 쓰지 않는 필드도 보존한다', async () => {
  const itemId = 'box'
  const listing = { itemId, unitPrice: 300, count: 2, itemName: '상자', auctionNo: 123 }
  const sale = { ...listing, soldDate: '2026-12-01 09:20:31', itemRarity: '레어' }
  const listingBody = { rows: [listing], totalCount: 1 }
  const saleBody = { rows: [sale], totalCount: 1 }
  const listings = recordingClient(listingBody)
  const sales = recordingClient(saleBody)

  const listed = await listings.neople.auctionByItemId({ itemId, sort: 'unitPrice:asc', limit: 10 })
  const sold = await sales.neople.auctionSold({ itemId, limit: 10 })

  assert.deepEqual(listed, listingBody)
  assert.deepEqual(sold, saleBody)
})

test('기본 정보에 명성, 길드가 없으면 null로 돌려준다', async () => {
  const { fame: _fame, guildId: _guildId, guildName: _guildName, ...withoutGuild } = basic
  const { neople } = recordingClient(withoutGuild)

  assert.deepEqual(await neople.characterBasic(identity), {
    ...withoutGuild,
    fame: null,
    guildId: null,
    guildName: null
  })
})

test('기본 정보에 모험단 이름이 없으면 api 실패로 던진다', async () => {
  const { neople } = recordingClient({ ...basic, adventureName: null })

  await assert.rejects(neople.characterBasic(identity), (error) => {
    assert.ok(error instanceof NeopleRequestFailure)
    assert.equal(error.kind, 'api')

    return true
  })
})

test('실패 종류와 원인: 분류한 실패와 schema 불일치는 원인 없이, 파싱, 연결 실패는 원래 오류를 원인으로 던진다', async () => {
  const cases = [
    {
      name: '알려진 오류 code는 status보다 먼저 분류한다',
      respond: () => Response.json({ error: { code: 'API002' } }, { status: 400 }),
      kind: 'unavailable',
      cause: undefined
    },
    {
      name: '모르는 오류 code는 status로 분류한다',
      respond: () => Response.json({ error: { code: 'FUTURE' } }, { status: 429 }),
      kind: 'unavailable',
      cause: undefined
    },
    {
      name: '2xx라도 오류 body면 실패다',
      respond: () => Response.json({ error: { code: 'API003' } }),
      kind: 'internal',
      cause: undefined
    },
    {
      name: 'JSON이 아닌 503',
      respond: () => new Response('<html>', { status: 503 }),
      kind: 'unavailable',
      cause: 'SyntaxError'
    },
    {
      name: 'JSON이 아닌 200',
      respond: () => new Response('<html>'),
      kind: 'api',
      cause: 'SyntaxError'
    },
    {
      name: 'schema에 맞지 않는 응답',
      respond: () => Response.json({ itemGradeValue: 'sensitive upstream value' }),
      kind: 'api',
      cause: undefined
    },
    {
      name: '연결 실패',
      respond: () => {
        throw new TypeError('fetch failed')
      },
      kind: 'api',
      // ky가 fetch의 연결 오류를 NetworkError로 감싼다.
      cause: 'NetworkError'
    }
  ]
  for (const { name, respond, kind, cause } of cases) {
    let calls = 0
    const neople = createNeopleClientForTest(apiKey, {
      fetch: async () => {
        calls++

        return respond()
      }
    })
    await assert.rejects(neople.itemShop('item', signal), (error) => {
      assert(error instanceof NeopleRequestFailure, name)
      assert.equal(error.kind, kind, name)
      assert.equal(Object.hasOwn(error, 'cause'), cause !== undefined, name)
      assert.equal(error.cause?.name, cause, name)
      assert.equal(error.message.includes('sensitive'), false, name)

      return true
    })
    assert.equal(calls, 1, name)
  }
})

test('Neople이 응답한 실패에는 HTTP status와 결과 코드표 모양의 code만 남기고, 응답이 없는 실패에는 남기지 않는다', async () => {
  const cases = [
    {
      name: '코드표의 code',
      respond: () => Response.json({ error: { code: 'API002' } }, { status: 429 }),
      upstream: { status: 429, code: 'API002' }
    },
    {
      name: '코드표 모양이 아닌 code',
      respond: () =>
        Response.json({ error: { code: 'sensitive upstream value' } }, { status: 503 }),
      upstream: { status: 503, code: undefined }
    },
    {
      name: 'JSON이 아닌 503',
      respond: () => new Response('<html>', { status: 503 }),
      upstream: { status: 503, code: undefined }
    },
    {
      name: '연결 실패',
      respond: () => {
        throw new TypeError('fetch failed')
      },
      upstream: undefined
    }
  ]
  for (const { name, respond, upstream } of cases) {
    const neople = createNeopleClientForTest(apiKey, { fetch: async () => respond() })
    await assert.rejects(neople.itemShop('item', signal), (error) => {
      assert(error instanceof NeopleRequestFailure, name)
      assert.deepEqual(error.upstream, upstream, name)

      return true
    })
  }
})

test('DNF001은 없는 캐릭터로 표시하되 분류는 api로 두고 다른 오류 code는 표시하지 않는다', async () => {
  for (const [code, characterNotFound] of [
    ['DNF001', true],
    ['DNF003', false]
  ]) {
    const neople = createNeopleClientForTest(apiKey, {
      fetch: async () => Response.json({ error: { status: 404, code } }, { status: 404 })
    })
    await assert.rejects(neople.characterBasic(identity), (error) => {
      assert(error instanceof NeopleRequestFailure, code)
      assert.equal(error.kind, 'api', code)
      assert.equal(error.characterNotFound, characterNotFound, code)
      assert.equal(Object.hasOwn(error, 'cause'), false, code)

      return true
    })
  }
})

test('Neople 결과 코드표의 code는 HTTP status와 상관없이 코드표대로 분류한다', async () => {
  // 모르는 code는 429를 unavailable로 분류하므로, 429로 보내면 분류표에서 빠진 api code를 잡는다.
  const kinds = {
    internal: ['API000', 'API003', 'API004', 'API005'],
    unavailable: ['API002', 'API008', 'DNF980'],
    api: [
      'API001',
      'API006',
      'API007',
      'API900',
      'API901',
      'API999',
      'DNF000',
      'DNF001',
      'DNF003',
      'DNF004',
      'DNF005',
      'DNF006',
      'DNF007',
      'DNF008',
      'DNF009',
      'DNF900',
      'DNF901',
      'DNF999'
    ]
  }
  for (const [kind, codes] of Object.entries(kinds)) {
    for (const code of codes) {
      for (const status of [429, 200]) {
        const neople = createNeopleClientForTest(apiKey, {
          fetch: async () => Response.json({ error: { code } }, { status })
        })
        await assert.rejects(neople.itemShop('item', signal), (error) => {
          assert(error instanceof NeopleRequestFailure, code)
          assert.equal(error.kind, kind, `${code} ${status}`)

          return true
        })
      }
    }
  }
})

test('점검 시작 후에는 대기 요청과 신규 요청 모두 호출과 집계 없이 거절한다', async () => {
  let blocked = false
  const queued = Promise.withResolvers()
  const release = Promise.withResolvers()
  const scheduled = []
  const calls = []
  const requests = []
  const client = createNeopleClientForTest(apiKey, {
    maintenance: {
      refresh: () => undefined,
      isBlocked: () => blocked,
      observeMaintenance: assert.fail
    },
    schedule: async (request) => {
      scheduled.push(request)
      queued.resolve()
      await release.promise

      return request()
    },
    recordCall: (operation) => calls.push(operation),
    fetch: async (request) => {
      requests.push(request)

      return Response.json(basic)
    }
  })

  const pending = client.characterBasic(identity)
  await queued.promise
  blocked = true
  release.resolve()

  await assert.rejects(pending, { kind: 'unavailable' })
  await assert.rejects(client.characterBasic(identity), { kind: 'unavailable' })
  assert.equal(scheduled.length, 1)
  assert.deepEqual(calls, [])
  assert.deepEqual(requests, [])
})

test('503과 API900 뒤에는 계속 요청하고 DNF980을 읽으면 큐에 제어를 돌려주기 전에 차단한다', async () => {
  let blocked = false
  const responses = [
    new Response('unavailable', { status: 503 }),
    Response.json({ error: { code: 'API900' } }, { status: 503 }),
    Response.json({ error: { code: 'DNF980' } })
  ]

  const states = []
  const client = createNeopleClientForTest(apiKey, {
    maintenance: {
      refresh: () => undefined,
      isBlocked: () => blocked,
      observeMaintenance: () => {
        blocked = true
      }
    },
    schedule: async (request) => {
      try {
        return await request()
      } finally {
        states.push(blocked)
      }
    },
    fetch: async () => responses.shift()
  })

  for (const kind of ['unavailable', 'api', 'unavailable', 'unavailable']) {
    await assert.rejects(client.characterBasic(identity), { kind })
  }

  assert.deepEqual(states, [false, false, true])
})

test('큐가 실행을 시작한 뒤 ky가 fetch를 부르기 전에 점검이 시작돼도 전송을 막는다', async () => {
  let blocked = false
  let requests = 0
  const client = createNeopleClientForTest(apiKey, {
    maintenance: {
      refresh: () => undefined,
      isBlocked: () => blocked,
      observeMaintenance: assert.fail
    },
    schedule: (request) => {
      const pending = request()
      blocked = true

      return pending
    },
    fetch: async () => {
      requests++

      return Response.json(basic)
    }
  })

  await assert.rejects(client.characterBasic(identity), { kind: 'unavailable' })
  assert.equal(requests, 0)
})
