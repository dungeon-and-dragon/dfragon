// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished, vi } from 'vitest'
import { createOpsClient } from '#ops-api/ops-client'
import { FakeOpsApi } from '#ops-testing/fake-ops-api'
import { OpsApp } from './OpsApp'
import { pageOf } from './pages'

const row = {
  kind: 'blog',
  slug: 'sample',
  title: '글 제목',
  id: 2,
  version: 1,
  publishedAt: '2020-12-25T03:10:00.123Z',
  shown: false
}
const fields = {
  summary: '요약',
  bodyMarkdown: '## 첫 내용',
  category: null,
  sortOrder: 0,
  analysisKey: null,
  baselineDate: null,
  toolPath: null
}

async function render(initial = row) {
  const api = new FakeOpsApi()
  const current = { ...initial }
  const writes: { method: string; path: string; body: unknown }[] = []
  const client = createOpsClient('http://ops.test/api/', async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (!path.startsWith('/api/site-posts')) {
      return api.fetch(request)
    }

    if (request.method === 'GET') {
      if (path === '/api/site-posts') {
        return Response.json({ posts: [current] })
      }

      return Response.json({ ...fields, ...current })
    }
    const body = await request.json()
    writes.push({ method: request.method, path, body })
    if (request.method === 'PATCH') {
      current.shown = true
      current.version++

      return Response.json({ ...fields, ...current })
    }

    return Response.json({ error: { code: 'SITE_POST_CONFLICT' } }, { status: 409 })
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  onTestFinished(() => {
    act(() => root.unmount())
    queryClient.clear()
    container.remove()
  })
  await act(async () =>
    root.render(<OpsApp client={client} queryClient={queryClient} page={pageOf('/site-posts')} />)
  )
  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())
  async function click(label: string) {
    const button = [...container.querySelectorAll('button')].find(
      (node) => node.textContent === label
    )!
    await act(async () => button.click())
  }

  return { container, current, writes, click, queryClient }
}

it('노출 스위치는 본문 없이 버전만 보내고 편집 중 새로고침과 충돌에도 원래 버전과 입력을 유지한다', async () => {
  const { container, current, writes, click, queryClient } = await render()
  const toggle = container.querySelector<HTMLElement>('[role="switch"]')!
  await act(async () => toggle.click())
  await vi.waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'))
  expect(writes).toEqual([
    { method: 'PATCH', path: '/api/site-posts/2/visibility', body: { shown: true, version: 1 } }
  ])
  await click('수정')
  await vi.waitFor(() => expect(container.querySelector('article h2')?.textContent).toBe('첫 내용'))
  expect(container.textContent).toContain('저장 즉시 반영')
  const body = container.querySelectorAll('textarea')[1]
  const markdown = '**바뀐 본문** [링크](javascript:alert(1)) <img src="x">'
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
      body,
      markdown
    )
    body.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(container.querySelector('article strong')?.textContent).toBe('바뀐 본문')
  expect(container.querySelector('article a, article img')).toBeNull()
  const sortOrder = container.querySelector<HTMLInputElement>('input[role="spinbutton"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
      sortOrder,
      '-1234'
    )
    sortOrder.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(sortOrder.value).toBe('-1,234')
  current.title = '다른 편집'
  current.version = 3
  await act(async () => {
    await queryClient.invalidateQueries()
  })
  await click('저장')
  await vi.waitFor(() =>
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('다른 곳')
  )
  expect(writes[1]).toEqual({
    method: 'PUT',
    path: '/api/site-posts/2',
    body: {
      ...fields,
      kind: row.kind,
      title: row.title,
      slug: row.slug,
      publishedAt: row.publishedAt,
      version: 2,
      bodyMarkdown: markdown,
      sortOrder: -1234
    }
  })
  expect(body.value).toBe(markdown)
})

it('공지 탭에서 새 글을 비공개로 열고 카테고리에 맞는 입력을 표시한다', async () => {
  const { container, click } = await render()
  await click('공지사항')
  await click('새 글 작성')
  expect(container.textContent).toContain('공지사항 작성')
  expect(container.textContent).toContain('비공개')
  expect(container.querySelector('[name="analysisKey"]')).toBeNull()
  expect(container.querySelector('[name="toolPath"]')).not.toBeNull()
  const select = container.querySelector('select')!
  act(() => {
    select.value = 'stats'
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(container.querySelector('[name="toolPath"]')).toBeNull()
  expect(container.querySelector('[name="baselineDate"]')).not.toBeNull()
})

it('분석 키를 바꾸면 본문 뒤의 분석 목차를 추가하고 제거한다', async () => {
  const { container, click } = await render()
  await click('수정')
  await vi.waitFor(() => expect(container.querySelector('article h2')?.textContent).toBe('첫 내용'))
  const select = container.querySelector<HTMLSelectElement>('[name="analysisKey"]')!
  function choose(value: string) {
    act(() => {
      select.value = value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }
  choose('forest-band')
  const preview = container.querySelector('article')!
  expect(preview.textContent).toContain('첫 내용숲속의 유랑악단 패키지 분석')
  expect(preview.querySelector('li')?.textContent).toBe('10개 구매 요약')
  expect(preview.querySelector('li:last-child')?.textContent).toBe('출처와 계산 기준')
  choose('2027-awakening')
  expect(preview.textContent).toContain('2027 각성의 서 패키지 분석')
  expect(preview.textContent).not.toContain('숲속의 유랑악단')
  choose('')
  expect(preview.textContent).not.toContain('패키지 분석')
  expect(preview.textContent).toContain('첫 내용')
})

it('예약 시각이 되면 목록을 다시 열지 않아도 공개로 표시한다', async () => {
  vi.useFakeTimers()
  onTestFinished(() => {
    vi.useRealTimers()
  })
  const publishedAt = new Date(Date.now() + 60_000).toISOString()
  const { container } = await render({ ...row, shown: true, publishedAt })
  const status = container.querySelector('[role="switch"]')?.closest('td')
  expect(status?.textContent).toBe('예약')
  await act(async () => vi.advanceTimersByTimeAsync(60_000))
  expect(status?.textContent).toBe('공개')
})
