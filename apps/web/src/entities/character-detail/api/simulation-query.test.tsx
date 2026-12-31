// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { server } from '#testing/test-support/msw-server'
import { characterUrl } from './character-detail.handlers'
import { EQUIPMENT_SIMULATION_PATH, useSimulationQuery } from './simulation-query'

const identity = { serverId: 'cain', characterId: 'test-character' }
const url = characterUrl(identity, EQUIPMENT_SIMULATION_PATH)
const schema = z.object({ score: z.number() })

let client: QueryClient
let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 1000 } } })
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  client.clear()
  vi.useRealTimers()
})

function Result({ target }: { target: number }) {
  const result = useSimulationQuery(identity, { target }, EQUIPMENT_SIMULATION_PATH, schema)

  return (
    <output aria-busy={result.status === 'success' && result.calculating}>
      {result.status === 'success' ? result.data.score : result.status}
    </output>
  )
}

async function render(target: number) {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Result target={target} />
      </QueryClientProvider>
    )
  )
}

function advance(time: number) {
  return act(() => vi.advanceTimersByTimeAsync(time))
}

function check(score: number, calculating: boolean) {
  expect(container.textContent).toBe(String(score))
  expect(container.querySelector('output')?.getAttribute('aria-busy')).toBe(String(calculating))
}

it.each(['성공', '실패'])(
  '다음 입력의 300ms 대기 중에 직전 요청이 %s해도 화면을 바꾸지 않는다',
  async (outcome) => {
    const previous = Promise.withResolvers<Response>()
    const requests: number[] = []
    server.use(
      http.post<Record<string, string>, { target: number }>(url, async ({ request }) => {
        const { target } = await request.json()
        requests.push(target)

        if (target === 12) {
          return previous.promise
        }

        return HttpResponse.json({ score: target * 100 })
      })
    )

    await render(11)
    await vi.waitFor(() => check(1100, false))
    await render(12)
    await advance(300)
    await vi.waitFor(() => expect(requests).toEqual([11, 12]))
    await render(13)
    previous.resolve(
      outcome === '성공'
        ? HttpResponse.json({ score: 1200 })
        : new HttpResponse(null, { status: 500 })
    )
    await advance(299)
    expect(client.isFetching()).toBe(0)
    expect(requests).toEqual([11, 12])
    check(1100, true)
    await advance(1)
    await vi.waitFor(() => check(1300, false))
    expect(requests).toEqual([11, 12, 13])
  }
)

it('유효한 캐시는 즉시 쓰고 만료된 캐시는 새 응답이 올 때까지 화면에 올리지 않는다', async () => {
  const pending = Promise.withResolvers<Response>()
  const requests: number[] = []
  server.use(
    http.post<Record<string, string>, { target: number }>(url, async ({ request }) => {
      const { target } = await request.json()
      requests.push(target)

      if (requests.length === 3) {
        return pending.promise
      }

      return HttpResponse.json({ score: target * 100 })
    })
  )

  await render(11)
  await vi.waitFor(() => check(1100, false))
  await render(12)
  await advance(300)
  await vi.waitFor(() => check(1200, false))
  await render(11)
  check(1100, false)
  await advance(300)
  expect(requests).toEqual([11, 12])
  await render(12)
  check(1200, false)

  await advance(1000)
  await render(11)
  check(1200, true)
  await advance(299)
  expect(requests).toEqual([11, 12])
  await advance(1)
  await vi.waitFor(() => expect(requests).toEqual([11, 12, 11]))
  check(1200, true)
  pending.resolve(HttpResponse.json({ score: 1110 }))
  await vi.waitFor(() => check(1110, false))
})
