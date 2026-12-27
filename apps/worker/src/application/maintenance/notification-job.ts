import type { Notification, NotificationResult } from '@dfragon/database'
import { z } from 'zod'
import { defineJob } from '#application/jobs/index.js'
import type { SendNotification } from './ports.js'
import type { NotificationRepository } from './repository.js'

const MAX_ATTEMPTS = 4
const MAX_CONTENT_LENGTH = 2000

function messageContent(item: Notification) {
  if (item.content.length <= MAX_CONTENT_LENGTH) {
    return item.content
  }

  if (item.kind === 'news_link' && item.targetKey.length <= MAX_CONTENT_LENGTH) {
    return item.targetKey
  }

  // URL을 중간에서 자르면 다른 페이지로 연결될 수 있다.

  return null
}

function groupMessages(items: Notification[]) {
  const groups: Notification[][] = []
  let length = 0
  for (const item of items) {
    const previous = groups.at(-1)
    if (
      item.kind === 'news_link' &&
      previous?.[0].kind === 'news_link' &&
      previous[0].attemptCount === item.attemptCount &&
      length + item.content.length + 1 <= MAX_CONTENT_LENGTH
    ) {
      previous.push(item)
      length += item.content.length + 1
    } else {
      groups.push([item])
      length = item.content.length
    }
  }

  return groups
}

function outcome(
  response: Awaited<ReturnType<SendNotification>>,
  attempt: number,
  now: Date
): NotificationResult {
  switch (response.status) {
    case 'sent':
      return { ...response, sentAt: now }
    case 'rate_limited': {
      const nextRetryAt = new Date(now.getTime() + response.retryMs)

      return { status: 'rate_limited', nextRetryAt }
    }
    case 'retry': {
      if (attempt >= MAX_ATTEMPTS) {
        return { status: 'failed' }
      }

      const nextRetryAt = new Date(now.getTime() + 60_000 * 2 ** (attempt - 1))

      return { status: 'retry', nextRetryAt }
    }
    case 'unauthorized':
      return { status: 'failed' }
    default:
      return response
  }
}

export class NotificationService {
  #unauthorized = false

  constructor(
    readonly repository: NotificationRepository,
    readonly send: SendNotification | undefined,
    readonly now: () => Date = () => new Date()
  ) {}

  async deliver(dryRun: boolean) {
    const { ready, ...state } = await this.repository.read(this.now())
    const summary = {
      dryRun,
      enabled: !!this.send && !this.#unauthorized,
      ...state,
      sent: 0,
      retry: 0,
      unauthorized: this.#unauthorized
    }

    if (dryRun) {
      const content = ready
        .map((item) => messageContent(item) ?? '길이 초과로 발송 불가')
        .join('\n')
      const preview = Array.from(content).slice(0, MAX_CONTENT_LENGTH).join('')

      return { ...summary, preview }
    }

    if (!this.send || this.#unauthorized || state.limited) {
      return summary
    }

    for (const items of groupMessages(ready)) {
      const content =
        items.length === 1 ? messageContent(items[0]) : items.map((item) => item.content).join('\n')
      await this.repository.claim(items, this.now())
      if (content === null) {
        await this.repository.finish(items, { status: 'failed' })
        summary.failed++
        summary.pending--
        continue
      }

      const response = await this.send(content)
      const result = outcome(response, items[0].attemptCount + 1, this.now())
      if (response.status === 'unauthorized') {
        this.#unauthorized = true
        summary.enabled = false
        summary.unauthorized = true
      }

      await this.repository.finish(items, result)
      if (result.status === 'rate_limited') {
        summary.limited = true
        break
      }

      summary[result.status] += items.length
      if (result.status !== 'retry') {
        summary.pending -= items.length
      }

      if (this.#unauthorized) {
        break
      }
    }

    return summary
  }
}

export function createNotificationJob(service: NotificationService) {
  return defineJob({
    name: 'dnf-notifications',
    displayName: '점검과 신규 링크 Discord 알림',
    description: '점검 일정 변경과 점검 후 새 세리아샵, 이벤트 링크를 알립니다.',
    schedule: '* * * * *',
    argsSchema: z.object({ dryRun: z.boolean().optional() }),
    delayMinutes: 1,
    neopleApi: null,
    run: ({ dryRun }, context) =>
      service.deliver(
        (context.trigger !== 'schedule' && context.trigger !== 'catchup') || dryRun === true
      )
  })
}
