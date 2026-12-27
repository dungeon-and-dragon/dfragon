// @vitest-environment jsdom
import { http, HttpResponse } from 'msw'
import { onlineManager } from '@tanstack/react-query'
import { act } from 'react'
import { renderToString } from 'react-dom/server'
import { packagePriceHandlers, packagePricesUrl } from '#pages/blog/api/package-prices.handlers'
import { server } from '#testing/test-support/msw-server'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { analysis, packagePost } from '#testing/story-support/package-fixture'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { useAnalysisSections } from '#pages/blog/hooks/useAnalysisSections'

function Summary() {
  const sections = useAnalysisSections(packagePost.slug, analysis, true)

  return sections[0].body
}

test('할인율에 101을 차례로 입력한 뒤 포커스를 옮기면 중간값 10 대신 편집 전 할인율과 결제액으로 돌아간다', async ({
  onTestFinished
}) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  })
  await act(async () =>
    root.render(
      <TestQueryClient>
        <Summary />
      </TestQueryClient>
    )
  )

  const field = container.querySelector<HTMLInputElement>('input[aria-label="1구간 할인율 (%)"]')
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

  if (!field || !setter) {
    throw new Error('할인율 입력란이 없습니다.')
  }

  await act(async () => field.focus())
  for (const value of ['1', '10', '101']) {
    await act(async () => {
      setter.call(field, value)
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  expect(field.value).toBe('101')
  expect(container.textContent).toContain('377,000원')
  await act(async () => field.blur())
  expect(field.value).toBe('7')
  expect(container.textContent).toContain('381,500원')
})

function Sections() {
  const sections = useAnalysisSections(packagePost.slug, analysis, false)

  return sections.map(({ id, body }) => <section key={id}>{body}</section>)
}

test('발행 표를 그대로 hydrate하고 누락된 등록가가 필요한 경로만 조회 실패로 표시한다', async ({
  onTestFinished
}) => {
  server.use(packagePriceHandlers.partial)
  const container = document.createElement('div')
  document.body.append(container)
  const tree = (
    <TestQueryClient>
      <Sections />
    </TestQueryClient>
  )
  container.innerHTML = renderToString(tree)
  const tables = Array.from(container.querySelectorAll('table'))
  expect(tables).toHaveLength(4)
  const published = tables.map((table) => table.textContent)
  const onRecoverableError = vi.fn()
  const root = await act(async () => hydrateRoot(container, tree, { onRecoverableError }))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    container.remove()
  })
  await vi.waitFor(() => expect(container.textContent).toContain('부분 실패'))
  expect(onRecoverableError).not.toHaveBeenCalled()
  expect(tables.every((table) => table.isConnected)).toBe(true)
  expect(tables.map((table) => table.textContent)).toEqual(published)
  const rows = container.querySelectorAll('table[aria-labelledby="latest"] tbody tr')
  expect(rows[1].textContent).toContain('조회 실패')
  expect(rows[2].textContent).toContain('141,416원')
  expect(container.textContent).not.toContain('최신 시세를 희망가에 적용')
})

test('오프라인 진입 시 첫 요청을 재연결까지 미루지 않고 실패해도 발행 시세와 네 표를 유지한다', async ({
  onTestFinished
}) => {
  const online = onlineManager.isOnline()
  onlineManager.setOnline(false)
  onTestFinished(() => onlineManager.setOnline(online))
  const fail = vi.fn(() => new HttpResponse(null, { status: 503 }))
  server.use(http.get(packagePricesUrl, fail))
  const container = document.createElement('div')
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
  })
  await act(async () =>
    root.render(
      <TestQueryClient>
        <Sections />
      </TestQueryClient>
    )
  )
  await vi.waitFor(() => expect(container.textContent).toContain('전체 실패'))
  expect(fail).toHaveBeenCalledTimes(1)
  await act(async () => onlineManager.setOnline(true))
  expect(fail).toHaveBeenCalledTimes(1)
  expect(container.querySelectorAll('table')).toHaveLength(4)
  expect(container.querySelector('.package-summary')?.textContent).toContain('144,494원')
  expect(container.textContent).not.toContain('최신 시세를 희망가에 적용')
})

test('글이 표시될 때 판매가 이미 끝났으면 시세를 요청하지 않고 과거 분석으로 표시한다', async ({
  onTestFinished
}) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.parse(analysis.saleEndsAt))
  const container = document.createElement('div')
  const root = createRoot(container)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    vi.useRealTimers()
  })
  await act(async () =>
    root.render(
      <TestQueryClient>
        <Sections />
      </TestQueryClient>
    )
  )
  expect(container.textContent).toContain('판매 종료')
  expect(container.textContent).toContain('과거 분석')
  expect(container.querySelectorAll('table')).toHaveLength(4)
})
