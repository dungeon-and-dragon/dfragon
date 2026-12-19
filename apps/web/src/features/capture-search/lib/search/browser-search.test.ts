import { afterEach, expect, it, vi } from 'vitest'
import type { SearchSnapshot } from './search'
import { createDfragonHttp } from '#shared/api/dfragon-http'
import { decodeBrowserPng } from '#features/capture-search/lib/browser-png'
import { browserFetch, createBrowserCardSearch, createBrowserSearchRuntime } from './browser-search'

// jsdom에는 createImageBitmap과 WebGL이 없어 브라우저 PNG 디코더만 대신한다.
vi.mock('#features/capture-search/lib/browser-png', () => ({ decodeBrowserPng: vi.fn() }))

// 같은 origin 빌드의 API 주소처럼 경로가 붙은 base도 요청 주소에 그대로 남는지 본다.
const API_BASE_URL = 'https://site.example.test/api'
const identity = { serverId: 'cain', characterId: 'character-1' }
const summary = {
  character: {
    ...identity,
    characterName: '이전이름',
    serverName: '카인',
    fame: 65_000,
    level: 115
  },
  card: { role: 'dealer', score: null }
}

const candidate = {
  ...identity,
  characterName: '가나',
  serverName: '카인',
  fame: 71000,
  imageUrl: 'https://img-api.neople.co.kr/df/servers/cain/characters/character-1?zoom=1'
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

function requestUrls(fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>): string[] {
  return fetch.mock.calls.map((args) => new Request(...args).url)
}

function createRuntime() {
  const http = createDfragonHttp(browserFetch)

  return createBrowserSearchRuntime({ http, apiOrigin: API_BASE_URL }, vi.fn())
}

// decodeCharacterImage는 PNG signature와 IHDR의 너비, 높이만 읽으므로 1x1 PNG의 앞 33 bytes만 만든다.
function pngHeader(): Uint8Array {
  const bytes = new Uint8Array(33)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const view = new DataView(bytes.buffer)
  view.setUint32(8, 13)
  bytes.set(new TextEncoder().encode('IHDR'), 12)
  view.setUint32(16, 1)
  view.setUint32(20, 1)

  return bytes
}

function png(bytes: Uint8Array): Response {
  return new Response(bytes.slice(), { status: 200, headers: { 'Content-Type': 'image/png' } })
}

const decodedImage = { width: 1, height: 1, rgba: new Uint8Array([1, 2, 3, 255]) }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(decodeBrowserPng).mockReset()
})

it('닉네임과 서버로 조회하면 후보에 저장된 카드 요약을 보강하고, 명령 호출 중에는 동기적으로 알리지 않는다', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (...args) =>
    new URL(new Request(...args).url).pathname === '/api/characters/candidates'
      ? json({ rows: [candidate] })
      : json({ summary })
  )
  vi.stubGlobal('fetch', fetch)
  const search = createBrowserCardSearch('party', createRuntime())
  const snapshots: SearchSnapshot[] = []
  search.onCharacterSearchChanged((snapshot) => snapshots.push(snapshot))
  const begun = await search.controlCharacterSearch({ action: 'begin' })
  const captureId = begun.snapshot.captureId!
  snapshots.length = 0

  const lookup = search.controlCharacterSearch({
    action: 'lookup',
    captureId,
    slot: 0,
    observationRevision: 1,
    nickname: '가나',
    serverId: 'cain'
  })
  expect(snapshots).toEqual([])
  await lookup
  await vi.waitFor(() =>
    expect(snapshots.at(-1)?.slots[0]).toMatchObject({ state: 'success', error: null })
  )

  expect(snapshots.at(-1)?.slots[0].selected).toMatchObject({
    ...identity,
    characterName: '가나',
    fame: 71_000,
    level: 115,
    card: { role: 'dealer', score: null }
  })
  expect(requestUrls(fetch)).toEqual([
    `${API_BASE_URL}/characters/candidates?characterName=%EA%B0%80%EB%82%98`,
    `${API_BASE_URL}/characters/cain/character-1/card`
  ])
})

it('공대 OCR 후보의 카드 이력이 없으면 기본 요약을 남기고 전체 상세를 요청하지 않는다', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async (...args) => {
    const { pathname } = new URL(new Request(...args).url)
    if (pathname === '/api/characters/candidates') {
      return json({ rows: [candidate] })
    }

    if (pathname === '/api/characters/cain/character-1/card') {
      return json({ summary: null })
    }

    throw new Error(`Unexpected request for ${pathname}`)
  })
  vi.stubGlobal('fetch', fetch)
  const search = createBrowserCardSearch('raid', createRuntime())
  const snapshots: SearchSnapshot[] = []
  search.onCharacterSearchChanged((snapshot) => snapshots.push(snapshot))
  const begun = await search.controlCharacterSearch({ action: 'begin' })

  await search.notifyOcrCandidatesDetected({
    captureId: begun.snapshot.captureId!,
    slot: 0,
    observationRevision: 1,
    nickname: '가나',
    candidateNicknames: ['가나'],
    portrait: null,
    raidRow: { jobText: null, valueColumn: 'fame', valueText: '71000' }
  })
  await vi.waitFor(() => {
    const slot = snapshots.at(-1)?.slots[0]
    expect(slot).toMatchObject({
      state: 'success',
      error: null,
      selected: { ...identity, characterName: '가나', fame: 71_000, level: null, card: null }
    })
    expect(slot).not.toHaveProperty('details')
  })
  expect(requestUrls(fetch)).toEqual([
    `${API_BASE_URL}/characters/candidates?characterName=%EA%B0%80%EB%82%98`,
    `${API_BASE_URL}/characters/cain/character-1/card`
  ])
})

it('수동 조회의 검색과 상세 정보 오류 응답은 API가 보낸 message를 슬롯 오류에 담는다', async () => {
  let candidatesFound = false
  const fetch = vi.fn<typeof globalThis.fetch>(async (...args) => {
    const candidates = new URL(new Request(...args).url).pathname === '/api/characters/candidates'
    if (candidates && candidatesFound) {
      return json({ rows: [candidate] })
    }

    if (candidates) {
      return json({ error: { code: 'NEOPLE_UNAVAILABLE', message: '검색 오류 문구' } }, 503)
    }

    return json({ error: { code: 'NEOPLE_TIMEOUT', message: '상세 오류 문구' } }, 504)
  })
  vi.stubGlobal('fetch', fetch)
  const search = createBrowserCardSearch('party', createRuntime())
  const snapshots: SearchSnapshot[] = []
  search.onCharacterSearchChanged((snapshot) => snapshots.push(snapshot))
  const begun = await search.controlCharacterSearch({ action: 'begin' })
  const lookup = { action: 'lookup', captureId: begun.snapshot.captureId!, slot: 0 } as const

  await search.controlCharacterSearch({ ...lookup, observationRevision: 1, nickname: '가나' })
  await vi.waitFor(() =>
    expect(snapshots.at(-1)?.slots[0]).toMatchObject({
      state: 'failure',
      error: { code: 'NEOPLE_UNAVAILABLE', message: '검색 오류 문구' }
    })
  )

  candidatesFound = true
  await search.controlCharacterSearch({
    ...lookup,
    observationRevision: 2,
    nickname: '가나',
    serverId: 'cain'
  })
  await vi.waitFor(() =>
    expect(snapshots.at(-1)?.slots[0]).toMatchObject({
      state: 'failure',
      error: { code: 'NEOPLE_TIMEOUT', message: '상세 오류 문구' }
    })
  )
})

it('후보 초상화는 네오플 이미지 서버가 아니라 API의 초상화 전달 경로에서 받는다', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => json({ error: { code: 'x' } }, 404))
  vi.stubGlobal('fetch', fetch)
  const { identification } = createRuntime()

  await expect(
    identification.image({ ...identity, signal: new AbortController().signal })
  ).rejects.toMatchObject({ code: 'NEOPLE_API_ERROR' })
  expect(requestUrls(fetch)).toEqual([`${API_BASE_URL}/characters/cain/character-1/image`])
})

it('API가 준 PNG bytes를 브라우저 디코더로 풀어 후보 초상화로 쓴다', async () => {
  const bytes = pngHeader()
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof globalThis.fetch>(async () => png(bytes))
  )
  vi.mocked(decodeBrowserPng).mockResolvedValue(decodedImage)
  const { identification } = createRuntime()

  await expect(
    identification.image({ ...identity, signal: new AbortController().signal })
  ).resolves.toEqual(decodedImage)
  expect(decodeBrowserPng).toHaveBeenCalledWith(bytes)
})

it('초상화를 푸는 중에 취소하면 디코드 결과 대신 취소로 끝난다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof globalThis.fetch>(async () => png(pngHeader()))
  )
  const decoding = Promise.withResolvers<typeof decodedImage>()
  vi.mocked(decodeBrowserPng).mockReturnValue(decoding.promise)
  const controller = new AbortController()
  const { identification } = createRuntime()

  const image = identification.image({ ...identity, signal: controller.signal })
  await vi.waitFor(() => expect(decodeBrowserPng).toHaveBeenCalled())
  controller.abort()
  decoding.resolve(decodedImage)

  await expect(image).rejects.toMatchObject({ name: 'AbortError' })
})

it('형식이 맞지 않는 명령은 API를 부르지 않고 INVALID_SEARCH_COMMAND로 답한다', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
  vi.stubGlobal('fetch', fetch)
  const search = createBrowserCardSearch('raid', createRuntime())

  const result = await search.controlCharacterSearch({
    action: 'lookup',
    captureId: crypto.randomUUID(),
    slot: 12,
    observationRevision: 1,
    nickname: '가나',
    serverId: 'cain'
  })

  expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_SEARCH_COMMAND' } })
  expect(fetch).not.toHaveBeenCalled()
})
