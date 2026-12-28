// @vitest-environment jsdom
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { recipeViewsUrl } from './professions.handlers'

const viewBodies: unknown[] = []

beforeEach(() => {
  vi.resetModules()
  vi.setSystemTime(new Date('2026-12-27T14:59:59Z'))
  server.use(
    http.post(recipeViewsUrl, async ({ request }) => {
      viewBodies.push(await request.json())

      return new HttpResponse(null, { status: 204 })
    })
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  localStorage.clear()
  viewBodies.length = 0
})

it('같은 KST 날짜에는 새로 열어도 다시 집계하지 않고 자정이 지나면 다시 집계한다', async () => {
  const { recordRecipeView } = await import('./recipe-views')
  recordRecipeView('super-armor')
  recordRecipeView('super-armor')
  await vi.waitFor(() => expect(viewBodies).toEqual([{ recipeKey: 'super-armor' }]))

  vi.resetModules()
  const reopened = await import('./recipe-views')
  reopened.recordRecipeView('super-armor')
  reopened.recordRecipeView('holy-blessing')
  await vi.waitFor(() => expect(viewBodies).toHaveLength(2))
  expect(viewBodies).toEqual([{ recipeKey: 'super-armor' }, { recipeKey: 'holy-blessing' }])

  vi.setSystemTime(new Date('2026-12-27T15:00:00Z'))
  reopened.recordRecipeView('super-armor')
  await vi.waitFor(() => expect(viewBodies).toHaveLength(3))
  expect(viewBodies[2]).toEqual({ recipeKey: 'super-armor' })
})

it('저장소를 쓸 수 없고 집계 요청이 실패해도 레시피마다 한 번만 요청한다', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage is blocked', 'SecurityError')
  })
  server.use(
    http.post(recipeViewsUrl, async ({ request }) => {
      viewBodies.push(await request.json())

      return new HttpResponse(null, { status: 503 })
    })
  )
  const { recordRecipeView } = await import('./recipe-views')

  recordRecipeView('super-armor')
  await vi.waitFor(() => expect(viewBodies).toHaveLength(1))
  recordRecipeView('super-armor')
  recordRecipeView('holy-blessing')
  await vi.waitFor(() => expect(viewBodies).toHaveLength(2))
  expect(viewBodies).toEqual([{ recipeKey: 'super-armor' }, { recipeKey: 'holy-blessing' }])
})
