// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HttpResponse, http } from 'msw'
import { act, createRef, useImperativeHandle } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, onTestFinished } from 'vitest'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { server } from '#testing/test-support/msw-server'
import { type OwnedAdventureActions, useOwnedAdventureActions } from './useOwnedManagement'

it('한 모험단의 501명 제거 요청을 500명과 1명으로 나눠 누락 없이 보낸다', async () => {
  const targets = Array.from({ length: 501 }, (_, index) => ({
    serverId: 'cain' as const,
    characterId: `character-${index}`
  }))
  const requests: unknown[] = []
  server.use(
    http.post(`${API_BASE_URL}/account/adventures/31/characters`, async ({ request }) => {
      requests.push(await request.json())

      return new HttpResponse(null, { status: 204 })
    })
  )

  const client = new QueryClient()
  const root = createRoot(document.createElement('div'))
  onTestFinished(async () => {
    await act(async () => root.unmount())
    client.clear()
  })
  const actions = createRef<OwnedAdventureActions>()

  function Management() {
    const value = useOwnedAdventureActions('1')
    useImperativeHandle(actions, () => value)

    return null
  }

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <Management />
      </QueryClientProvider>
    )
  })

  const changes = targets.map((target) => ({
    ...target,
    adventureId: '31',
    visibility: 'removed' as const
  }))
  await act(async () => {
    expect(await actions.current?.saveVisibility(changes)).toBe(true)
  })
  expect(requests).toEqual([
    { accountId: '1', targets: targets.slice(0, 500), visibility: 'removed' },
    { accountId: '1', targets: targets.slice(500), visibility: 'removed' }
  ])
})
