// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { useRefreshCharacterDetail } from '#entities/character-detail'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { loadedEnchantOptions } from '#pages/character-simulator/api/enchant-options.fixture'
import { server } from '#testing/test-support/msw-server'
import {
  NO_CHANGES,
  type SimulatorChanges,
  toEquipmentSet,
  toSimulatorRows
} from './simulator-draft'
import { toSimulatorOath } from './simulator-oath'
import { simulatorPresetStore } from './simulator-presets'

const detail = characterDetailFixture('dealer')
const { serverId, characterId } = detail.character
const identity = { serverId, characterId }
const base = `*/api/account/simulator-presets/${serverId}/${characterId}`
const changes = { ...NO_CHANGES, avatarPreset: 'best' } as const
const saved = {
  slotNo: 1,
  name: null,
  changes: { ...changes, version: 1 },
  updatedAt: '2026-12-01T00:00:00.000Z'
}
const guest = { status: 'ready', account: null, handleError: vi.fn() } as const
const context = {
  wornRows: toSimulatorRows(detail, loadedEnchantOptions),
  equipmentSet: toEquipmentSet(detail),
  wornOath: toSimulatorOath(detail),
  avatarPresetAvailable: true,
  switching: null
}

function session(id: string) {
  return {
    status: 'ready',
    account: { id, username: 'user', displayName: '계정', avatarUrl: null },
    handleError: vi.fn()
  } as const
}

function queryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity } }
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

it('세션 확인 중이거나 확인에 실패하면 저장소를 열지 않는다', () => {
  const client = queryClient()
  expect(simulatorPresetStore({ ...guest, status: 'loading' }, identity, client)).toBeNull()
  expect(simulatorPresetStore({ ...guest, status: 'error' }, identity, client)).toBeNull()
})

it('비로그인은 캐릭터별로 저장하고 덮어쓸 때 별명을 유지하며 공백으로 지운다', async () => {
  const client = queryClient()
  const store = simulatorPresetStore(guest, identity, client)!
  await store.save(3, changes, '  세 번째  ')
  await store.save(1, changes)
  await store.save(3, NO_CHANGES)
  expect(localStorage.length).toBe(1)
  expect(await client.fetchQuery(store.listQuery)).toMatchObject([
    { slotNo: 1, name: null, changes },
    { slotNo: 3, name: '세 번째', changes: NO_CHANGES }
  ])
  await store.rename(1, '첫 번째')
  await store.rename(3, '  ')
  await expect(store.rename(1, '가'.repeat(21))).rejects.toThrow()
  await store.delete(3)
  expect(await client.fetchQuery(store.listQuery)).toMatchObject([{ slotNo: 1, name: '첫 번째' }])

  const other = simulatorPresetStore(guest, { serverId, characterId: 'other' }, client)!
  expect(await client.fetchQuery(other.listQuery)).toEqual([])
  const reopened = simulatorPresetStore(guest, identity, queryClient())!
  expect(await queryClient().fetchQuery(reopened.listQuery)).toMatchObject([
    { slotNo: 1, name: '첫 번째', changes }
  ])
})

it.each(['getItem', 'setItem'] as const)(
  '%s 차단 시 같은 탭에서 비로그인 변경과 삭제를 메모리에 유지한다',
  async (method) => {
    const client = queryClient()
    const target = { serverId, characterId: method }
    const store = simulatorPresetStore(guest, target, client)!
    vi.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    await store.save(2, changes, '보관')
    await store.rename(2, '변경')
    const reopened = simulatorPresetStore(guest, target, client)!
    expect(await client.fetchQuery(reopened.listQuery)).toMatchObject([
      { slotNo: 2, name: '변경', changes }
    ])
    await reopened.delete(2)
    expect(await client.fetchQuery(store.listQuery)).toEqual([])
    expect(localStorage.length).toBe(0)
  }
)

it('로그인 전환은 로컬 목록을 그대로 두고 계정별 조회, 저장, 별명, 삭제 요청만 보낸다', async () => {
  const client = queryClient()
  const local = simulatorPresetStore(guest, identity, client)!
  await local.save(2, NO_CHANGES, '로컬')
  const reads: (string | null)[] = []
  const writes: unknown[] = []
  server.use(
    http.get(base, ({ request }) => {
      const accountId = request.headers.get('X-DFragon-Account-Id')
      reads.push(accountId)

      return HttpResponse.json({ presets: [{ ...saved, name: accountId }] })
    }),
    http.post(`${base}/*`, async ({ request }) => {
      writes.push([new URL(request.url).pathname.split(characterId).at(-1), await request.json()])

      return new HttpResponse(null, { status: 204 })
    })
  )
  const first = simulatorPresetStore(session('11'), identity, client)!
  const second = simulatorPresetStore(session('22'), identity, client)!
  const [preset] = await client.fetchQuery(first.listQuery)
  expect(preset).toEqual({ ...saved, name: '11', changes })
  expect(await client.fetchQuery(second.listQuery)).toMatchObject([{ name: '22' }])
  expect(reads).toEqual(['11', '22'])
  expect(writes).toEqual([])

  await first.save(1, changes)
  await first.save(2, changes, '저장')
  await first.rename(1, '수정')
  await first.delete(1)
  expect(writes).toEqual([
    ['/1', { accountId: '11', changes: saved.changes }],
    ['/2', { accountId: '11', changes: saved.changes, name: '저장' }],
    ['/1/rename', { accountId: '11', name: '수정' }],
    ['/1/delete', { accountId: '11' }]
  ])
  expect(await client.fetchQuery(local.listQuery)).toMatchObject([
    { slotNo: 2, name: '로컬', changes: NO_CHANGES }
  ])
})

it('계정 목록 조회와 저장 오류를 전달하고 로컬로 대체하지 않는다', async () => {
  const client = queryClient()
  const local = simulatorPresetStore(guest, identity, client)!
  await local.save(1, NO_CHANGES, '기존')
  const account = session('11')
  const store = simulatorPresetStore(account, identity, client)!
  server.use(
    http.get(base, () =>
      HttpResponse.json({ error: { code: 'ACCOUNT_SESSION_REQUIRED' } }, { status: 401 })
    ),
    http.post(`${base}/1`, () => new HttpResponse(null, { status: 500 }))
  )
  await expect(client.fetchQuery(store.listQuery)).rejects.toMatchObject({ status: 401 })
  expect(account.handleError).toHaveBeenCalledWith(expect.objectContaining({ status: 401 }))
  await expect(store.save(1, changes)).rejects.toMatchObject({ status: 500 })
  expect(await client.fetchQuery(local.listQuery)).toMatchObject([
    { name: '기존', changes: NO_CHANGES }
  ])
})

it('계정 프리셋의 카탈로그 옵션, 해제 값과 레전더리 수를 저장하고 다시 읽는다', async () => {
  const changes: SimulatorChanges = {
    ...NO_CHANGES,
    avatarEmblems: [{ slotId: 'JACKET', slotNo: 1, optionId: 'normal-platinum' }],
    buffPlatinum: { JACKET: null },
    artifacts: { BLUE: null, GREEN: 'pending-artifact' },
    legendarySwitching: 4
  }
  const client = queryClient()
  const account = session('11')
  const store = simulatorPresetStore(account, identity, client)!
  let stored: unknown
  server.use(
    http.post(`${base}/1`, async ({ request }) => {
      stored = await request.json()

      return new HttpResponse(null, { status: 204 })
    }),
    http.get(base, () =>
      HttpResponse.json({ presets: [{ ...saved, changes: { ...changes, version: 1 } }] })
    )
  )

  await store.save(1, changes)
  expect(stored).toEqual({ accountId: '11', changes: { ...changes, version: 1 } })
  expect(await client.fetchQuery(store.listQuery)).toEqual([
    {
      slotNo: 1,
      name: null,
      updatedAt: saved.updatedAt,
      changes
    }
  ])
})

it('계정이 달라도 같은 변경은 한 번 계산하고 캐릭터 갱신 후에는 저장 목록만 남긴다', async () => {
  const client = queryClient()
  const local = simulatorPresetStore(guest, identity, client)!
  await local.save(1, changes)
  const [preset] = await client.fetchQuery(local.listQuery)
  const first = simulatorPresetStore(session('11'), identity, client)!
  const second = simulatorPresetStore(session('22'), identity, client)!
  const query = first.simulationQuery(preset, context)
  const other = second.simulationQuery(preset, context)
  const requests: unknown[] = []
  server.use(
    http.post(characterUrl(identity, '/simulation'), async ({ request }) => {
      requests.push(await request.json())

      return HttpResponse.json({ baseline: null, simulated: null })
    }),
    http.post(characterUrl(identity, '/refresh'), () => HttpResponse.json(detail))
  )
  await client.fetchQuery(query)
  await client.fetchQuery(other)
  expect(requests).toEqual([{ equipment: [], avatarPreset: 'best' }])

  function Refresh() {
    const { refresh } = useRefreshCharacterDetail()
    useEffect(() => refresh(identity), [refresh])

    return null
  }

  const root = createRoot(document.createElement('div'))
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <Refresh />
        </QueryClientProvider>
      )
    )
    await vi.waitFor(() => expect(client.getQueryData(query.queryKey)).toBeUndefined())
    expect(client.getQueryData(other.queryKey)).toBeUndefined()
    expect(client.getQueryData(local.listQuery.queryKey)).toEqual([preset])
  } finally {
    await act(async () => root.unmount())
  }
})
