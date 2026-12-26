// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { confirmVerification, issueVerification } from './adventure-verification-api'

const challenge = {
  id: '6c0910e9-37c8-4399-b5a3-35bb0a6223e7',
  serverId: 'cain',
  characterId: 'story-character-1',
  characterName: '캐릭터1',
  jobName: '眞 웨펀마스터',
  fame: 136_647,
  slotId: 'WAIST',
  itemId: '20c367fa5eaccbaa7b9fe372d4b94170',
  expiresAt: '2026-12-23T12:00:00.000Z',
  remainingAttempts: 10,
  nextAttemptAt: null
} as const

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function delayedFetch(milliseconds: number) {
  const started = Promise.withResolvers<Request>()
  vi.stubGlobal('fetch', (request: Request) => {
    started.resolve(request)

    return new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => resolve(Response.json({ challenge })), milliseconds)
      request.signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer)
          reject(request.signal.reason)
        },
        { once: true }
      )
    })
  })

  return started.promise
}

it.each([{ adventureName: '모험단1' }, { adventureId: '31' }])(
  '발급 및 재인증 발급은 기본 timeout 이후의 응답도 받는다 (%j)',
  async (selection) => {
    const started = delayedFetch(15_000)
    const response = issueVerification('1', selection, new AbortController().signal)
    const received = expect(response).resolves.toEqual({ challenge })
    const request = await started

    expect(await request.json()).toEqual({ accountId: '1', ...selection })
    await vi.advanceTimersByTimeAsync(15_000)
    await received
  }
)

it('발급은 120초가 지나면 요청을 종료한다', async () => {
  const started = delayedFetch(121_000)
  const response = issueVerification(
    '1',
    { adventureName: '모험단1' },
    new AbortController().signal
  )
  const rejected = expect(response).rejects.toMatchObject({ name: 'TimeoutError' })
  const request = await started

  await vi.advanceTimersByTimeAsync(119_999)
  expect(request.signal.aborted).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  await rejected
  expect(request.signal.aborted).toBe(true)
})

it('장비 확인은 10초 timeout을 유지한다', async () => {
  const started = delayedFetch(15_000)
  const response = confirmVerification('1', challenge.id, new AbortController().signal)
  const rejected = expect(response).rejects.toMatchObject({ name: 'TimeoutError' })
  const request = await started

  await vi.advanceTimersByTimeAsync(10_000)
  await rejected
  expect(request.signal.aborted).toBe(true)
})

it('발급 호출을 취소하면 timeout까지 기다리지 않고 진행 중인 요청도 취소한다', async () => {
  const started = delayedFetch(15_000)
  const controller = new AbortController()
  const response = issueVerification('1', { adventureName: '모험단1' }, controller.signal)
  const rejected = expect(response).rejects.toMatchObject({ name: 'AbortError' })
  const request = await started

  controller.abort()
  await rejected
  expect(request.signal.aborted).toBe(true)
})
