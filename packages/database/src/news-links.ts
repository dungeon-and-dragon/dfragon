import type { DatabaseClient } from './client.js'

export type NewsLink = {
  normalizedUrl: string
  source: 'seriashop' | 'event'
  title: string
}

export type NewsWindow = {
  noticeId: string
  noticeUrl: string
  title: string
  endsAt: Date
  checkedAt: Date
  confirmedAt: Date | null
}

export async function readNewsState(client: DatabaseClient, now: Date, lastCheckMinutes: number) {
  const [state] = await client.$queryRaw<
    { lastSeenAt: Date | null; noticeStartedAt: Date | null; nextStart: Date | null }[]
  >`
    SELECT max(last_seen_at) AS "lastSeenAt",
           (SELECT min(starts_at) FROM dnf_maintenance_windows
            WHERE scope = 'all' AND starts_at > ${now}) AS "nextStart",
           (SELECT CASE WHEN status = 'succeeded' THEN started_at END FROM job_runs
            WHERE job_name = 'dnf-maintenance-notices' AND trigger <> 'manual'
            ORDER BY id DESC LIMIT 1) AS "noticeStartedAt"
    FROM dnf_news_links`
  const windows = await client.$queryRaw<NewsWindow[]>`
    SELECT notice_id AS "noticeId", notice_url AS "noticeUrl", title,
           ends_at AS "endsAt", checked_at AS "checkedAt", news_confirmed_at AS "confirmedAt"
    FROM dnf_maintenance_windows
    WHERE scope = 'all' AND starts_at <= ${now}
      AND (ends_at > ${now} OR ends_at > COALESCE(${state.lastSeenAt}::timestamptz, '-infinity')
        OR news_confirmed_at + make_interval(mins => ${lastCheckMinutes}::int) > ${state.lastSeenAt}::timestamptz)
    ORDER BY ends_at DESC, notice_id`

  return { ...state, windows }
}

export async function confirmNewsWindow(
  client: DatabaseClient,
  noticeId: string,
  endsAt: Date,
  now: Date
) {
  await client.$executeRaw`
    UPDATE dnf_maintenance_windows SET news_confirmed_at = ${now}
    WHERE notice_id = ${noticeId} AND scope = 'all' AND ends_at = ${endsAt} AND checked_at >= ends_at
      AND (news_confirmed_at IS NULL OR news_confirmed_at < ends_at)`
}

export async function recordNewsLinks(
  client: DatabaseClient,
  links: NewsLink[],
  seenAt: Date,
  noticeId: string | null
) {
  if (links.length === 0) {
    throw new Error('저장할 링크가 없습니다.')
  }

  return client.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE dnf_news_links IN SHARE ROW EXCLUSIVE MODE`
    const [state] = await tx.$queryRaw<{ baseline: boolean }[]>`
      SELECT NOT EXISTS (SELECT 1 FROM dnf_news_links) AS baseline`
    const firstNoticeId = state.baseline ? null : noticeId
    if (!state.baseline && !noticeId) {
      return []
    }

    const rows = JSON.stringify(links)
    const added = await tx.$queryRaw<{ normalizedUrl: string }[]>`
      INSERT INTO dnf_news_links (normalized_url, source, title, first_seen_at, last_seen_at, first_notice_id)
      SELECT "normalizedUrl", source, title, ${seenAt}, ${seenAt}, ${firstNoticeId}
      FROM jsonb_to_recordset(${rows}::jsonb) AS link("normalizedUrl" text, source text, title text)
      ON CONFLICT (normalized_url) DO NOTHING RETURNING normalized_url AS "normalizedUrl"`

    await tx.$executeRaw`
      UPDATE dnf_news_links AS saved SET title = link.title, last_seen_at = ${seenAt}
      FROM jsonb_to_recordset(${rows}::jsonb) AS link("normalizedUrl" text, title text)
      WHERE saved.normalized_url = link."normalizedUrl" AND saved.last_seen_at < ${seenAt}`

    if (state.baseline) {
      return []
    }

    const urls = added.map((link) => link.normalizedUrl)
    if (urls.length > 0) {
      await tx.$executeRaw`
        INSERT INTO dnf_notifications (kind, target_key, content)
        SELECT 'news_link', normalized_url,
          CASE WHEN source = 'seriashop' THEN '[세리아샵] ' ELSE '[이벤트] ' END ||
          left(title, 300) || chr(10) || normalized_url
        FROM dnf_news_links WHERE normalized_url = ANY(${urls}::text[])
        ON CONFLICT (kind, target_key) DO NOTHING`
    }

    return urls
  })
}
