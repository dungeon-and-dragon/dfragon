// @vitest-environment jsdom
import { useIsFetching } from '@tanstack/react-query'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { STATS_SETTINGS_URL } from './stats-settings.handlers'
import { useStatsSettings } from './useStatsSettings'

const defaults = {
  skillTopCount: 500,
  setTopCount: 500,
  minFame: 117014,
  minSample: 20,
  nightmareMergedRankingSize: 100
}
const settings = {
  skillTopCount: 300,
  setTopCount: 200,
  minFame: 118000,
  minSample: 35,
  nightmareMergedRankingSize: 15
}

const container = document.createElement('div')
let root: Root

beforeEach(() => {
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
})

function Harness(): React.JSX.Element {
  const result = useStatsSettings()
  const fetching = useIsFetching()

  return <output aria-busy={fetching > 0}>{JSON.stringify(result)}</output>
}

it.each([
  {
    label: '정상 응답',
    response: () => HttpResponse.json({ ...settings, extra: true }),
    expected: settings
  },
  {
    label: '서버 오류',
    response: () => new HttpResponse(null, { status: 500 }),
    expected: defaults
  },
  {
    label: '상위 표본보다 큰 최소 인원',
    response: () => HttpResponse.json({ ...settings, minSample: 301 }),
    expected: defaults
  }
])(
  '$label 처리 전에는 기본값을 쓰고 응답 후에는 검증된 설정만 노출한다',
  async ({ response, expected }) => {
    const pending = Promise.withResolvers<void>()
    server.use(
      http.get(STATS_SETTINGS_URL, async () => {
        await pending.promise

        return response()
      })
    )
    await act(async () =>
      root.render(
        <TestQueryClient>
          <Harness />
        </TestQueryClient>
      )
    )

    await vi.waitFor(() => expect(container.querySelector('output')?.ariaBusy).toBe('true'))
    expect(JSON.parse(container.textContent ?? '')).toEqual(defaults)

    await act(async () => pending.resolve())
    await vi.waitFor(() => expect(container.querySelector('output')?.ariaBusy).toBe('false'))
    expect(JSON.parse(container.textContent ?? '')).toEqual(expected)
  }
)
