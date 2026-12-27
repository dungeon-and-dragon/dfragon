import { readSecretInput } from '@dfragon/database'
import { z } from 'zod'
import type { SendNotification } from '#application/maintenance/ports.js'

const WEBHOOK_PATH = /^\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w.-]+$/
const MESSAGE = z.object({ id: z.string().min(1) })
const TIMEOUT_MS = 10_000

export function createDiscordSender(
  file: string | undefined,
  request: typeof fetch = fetch
): SendNotification | undefined {
  if (!file?.trim()) {
    return undefined
  }

  let url: URL
  try {
    const value = readSecretInput(undefined, file)
    if (!value) {
      return undefined
    }

    url = new URL(value)
    if (
      url.origin !== 'https://discord.com' ||
      url.username ||
      url.password ||
      !WEBHOOK_PATH.test(url.pathname)
    ) {
      return undefined
    }

    url.searchParams.set('wait', 'true')
  } catch {
    // 파일 경로나 웹훅 주소를 오류 이력에 남기지 않는다.
    return undefined
  }

  return async (content) => {
    try {
      const body = JSON.stringify({ content, allowed_mentions: { parse: [] } })
      const signal = AbortSignal.timeout(TIMEOUT_MS)
      const response = await request(url.href, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        redirect: 'error',
        signal
      })

      if (response.ok) {
        const { id } = MESSAGE.parse(await response.json())

        return { status: 'sent', messageId: id }
      }

      // 오류 응답을 정리하는 중 실패해도 이미 받은 상태와 재시도 시각은 유효하다.
      try {
        await response.body?.cancel()
      } catch {}

      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After'))
        const retryMs = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds * 1000) : 60_000

        return { status: 'rate_limited', retryMs }
      }

      if ([401, 403, 404].includes(response.status)) {
        return { status: 'unauthorized' }
      }

      const status = response.status >= 500 ? 'retry' : 'failed'

      return { status }
    } catch {
      // 응답을 받지 못했어도 Discord가 메시지를 저장했을 수 있다.
      return { status: 'ambiguous' }
    }
  }
}
