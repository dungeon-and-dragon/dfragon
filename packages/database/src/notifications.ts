import type { DatabaseClient } from './client.js'

export type Notification = {
  kind: 'maintenance' | 'news_link'
  targetKey: string
  content: string
  attemptCount: number
}

export type NotificationResult =
  | { status: 'sent'; messageId: string; sentAt: Date }
  | { status: 'failed' | 'ambiguous' }
  | { status: 'retry' | 'rate_limited'; nextRetryAt: Date }

export async function readNotifications(client: DatabaseClient, now: Date) {
  const ready = await client.$queryRaw<Notification[]>`
    SELECT kind, target_key AS "targetKey", content, attempt_count AS "attemptCount"
    FROM dnf_notifications AS candidate
    WHERE (status = 'pending' OR (status IN ('rate_limited', 'retry') AND next_retry_at <= ${now}))
      AND NOT EXISTS (
        SELECT 1 FROM dnf_notifications AS earlier
        WHERE earlier.notice_id = candidate.notice_id AND earlier.revision < candidate.revision
          AND earlier.status IN ('pending', 'retry', 'rate_limited')
      )
    ORDER BY created_at, kind, target_key LIMIT 20`
  const [counts] = await client.$queryRaw<
    { pending: number; ambiguous: number; failed: number; limited: boolean }[]
  >`
    SELECT count(*) FILTER (WHERE status IN ('pending', 'retry', 'rate_limited'))::int AS pending,
           count(*) FILTER (WHERE status IN ('sending', 'ambiguous'))::int AS ambiguous,
           count(*) FILTER (WHERE status = 'failed')::int AS failed,
           count(*) FILTER (WHERE status = 'rate_limited' AND next_retry_at > ${now}) > 0 AS limited
    FROM dnf_notifications WHERE status <> 'sent'`

  return { ...counts, ready }
}

export async function claimNotifications(client: DatabaseClient, items: Notification[], now: Date) {
  const keys = JSON.stringify(
    items.map(({ kind, targetKey, attemptCount }) => ({ kind, targetKey, attemptCount }))
  )

  return client.$transaction(async (tx) => {
    const claimed = await tx.$executeRaw`
      UPDATE dnf_notifications AS n
      SET status = 'sending', attempt_count = attempt_count + 1, next_retry_at = NULL
      FROM jsonb_to_recordset(${keys}::jsonb) AS item(kind text, "targetKey" text, "attemptCount" int)
      WHERE n.kind = item.kind AND n.target_key = item."targetKey" AND n.attempt_count = item."attemptCount"
        AND (status = 'pending' OR (status IN ('rate_limited', 'retry') AND next_retry_at <= ${now}))`
    if (claimed !== items.length) {
      throw new Error('알림 발송 대상이 바뀌었습니다.')
    }
  })
}

export async function finishNotifications(
  client: DatabaseClient,
  items: Notification[],
  result: NotificationResult
) {
  const keys = JSON.stringify(items.map(({ kind, targetKey }) => ({ kind, targetKey })))
  const sentAt = result.status === 'sent' ? result.sentAt : null
  const messageId = result.status === 'sent' ? result.messageId : null
  const nextRetryAt = 'nextRetryAt' in result ? result.nextRetryAt : null
  const recorded = await client.$executeRaw`
    UPDATE dnf_notifications AS n
    SET status = ${result.status}, sent_at = ${sentAt}, discord_message_id = ${messageId}, next_retry_at = ${nextRetryAt}
    FROM jsonb_to_recordset(${keys}::jsonb) AS item(kind text, "targetKey" text)
    WHERE n.kind = item.kind AND n.target_key = item."targetKey" AND status = 'sending'`

  if (recorded !== items.length) {
    throw new Error('알림 발송 결과를 모두 기록하지 못했습니다.')
  }
}
