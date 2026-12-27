import type { DatabaseClient } from './client.js'

type MaintenanceKind = 'regular' | 'temporary'

export type MaintenanceSchedule =
  | {
      parseStatus: 'parsed'
      kind: MaintenanceKind
      scope: 'all' | 'partial'
      targetText?: string
      startsAt: Date
      endsAt: Date
    }
  | {
      parseStatus: 'unparsed'
      kind: MaintenanceKind | null
      scope: 'unknown'
      startsAt: null
      endsAt: null
    }

export type MaintenanceWindow = MaintenanceSchedule & {
  noticeId: string
  noticeUrl: string
  title: string
  sourceHash: string
  publishedAt: Date | null
  checkedAt: Date
}

export async function withdrawMaintenanceWindow(
  client: DatabaseClient,
  noticeId: string,
  checkedAt: Date
): Promise<void> {
  await client.$executeRaw`
    DELETE FROM dnf_maintenance_windows WHERE notice_id = ${noticeId} AND checked_at <= ${checkedAt}`
}

export async function saveMaintenanceWindow(
  client: DatabaseClient,
  window: MaintenanceWindow
): Promise<void> {
  const {
    noticeId,
    noticeUrl,
    title,
    kind,
    scope,
    startsAt,
    endsAt,
    parseStatus,
    sourceHash,
    publishedAt,
    checkedAt
  } = window
  const targetText = window.parseStatus === 'parsed' ? (window.targetText ?? null) : null

  await client.$executeRaw`
    WITH saved AS (
    INSERT INTO dnf_maintenance_windows AS current_window
      (notice_id, notice_url, title, kind, scope, target_text, starts_at, ends_at, parse_status,
       source_hash, published_at, checked_at, updated_at)
    VALUES (${noticeId}, ${noticeUrl}, ${title}, ${kind}, ${scope}, ${targetText}, ${startsAt}, ${endsAt},
            ${parseStatus}, ${sourceHash}, ${publishedAt}, ${checkedAt}, ${checkedAt})
    ON CONFLICT (notice_id) DO UPDATE SET
      notice_url = EXCLUDED.notice_url, title = EXCLUDED.title, kind = EXCLUDED.kind,
      scope = EXCLUDED.scope, target_text = EXCLUDED.target_text, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at,
      parse_status = EXCLUDED.parse_status, source_hash = EXCLUDED.source_hash,
      published_at = EXCLUDED.published_at, checked_at = EXCLUDED.checked_at,
      updated_at = CASE WHEN current_window.source_hash = EXCLUDED.source_hash
                        THEN current_window.updated_at ELSE EXCLUDED.checked_at END
    WHERE current_window.checked_at <= EXCLUDED.checked_at
      AND (EXCLUDED.parse_status = 'parsed' OR current_window.parse_status = 'unparsed')
    RETURNING new.*, old.parse_status AS previous_status,
      (old.kind, old.scope, old.starts_at, old.ends_at) IS DISTINCT FROM
      (new.kind, new.scope, new.starts_at, new.ends_at)
      OR old.target_text <> new.target_text AS changed
    ), revisions AS (
      SELECT *, nextval('dnf_maintenance_revision_seq') AS revision
      FROM saved
      WHERE parse_status = 'parsed' AND changed AND (previous_status = 'parsed' OR ends_at > checked_at)
    )
    INSERT INTO dnf_notifications (kind, target_key, notice_id, revision, content)
    SELECT 'maintenance', notice_id || ':' || source_hash || ':' || revision, notice_id, revision,
      CASE WHEN previous_status = 'parsed' THEN '[점검 변경] ' ELSE '[새 점검] ' END ||
      left(title, 300) || chr(10) ||
      COALESCE(left(target_text, 300), CASE WHEN scope = 'all' THEN '전체 서버' ELSE '일부 서버, 채널' END) || ' ' ||
      to_char(starts_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') || ' ~ ' ||
      to_char(ends_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') || ' KST' || chr(10) || notice_url
    FROM revisions`
}

const EMERGENCY_CODE = 'NEOPLE_DNF980'

export async function readNeopleMaintenance(client: DatabaseClient, now: Date) {
  const [windows, latest] = await Promise.allSettled([
    client.$queryRaw<Array<{ startsAt: Date; endsAt: Date }>>`
      SELECT starts_at AS "startsAt", ends_at AS "endsAt" FROM dnf_maintenance_windows
      WHERE parse_status = 'parsed' AND scope = 'all' AND ends_at > ${now}`,
    client.workerEvent.findFirst({
      where: { code: EMERGENCY_CODE },
      orderBy: { occurredAt: 'desc' },
      select: { occurredAt: true }
    })
  ])

  if (windows.status === 'rejected') {
    throw windows.reason
  }

  if (latest.status === 'rejected') {
    throw latest.reason
  }

  return { windows: windows.value, observedAt: latest.value?.occurredAt }
}

export async function recordNeopleMaintenance(client: DatabaseClient, occurredAt: Date) {
  // DNF980에는 공지 번호와 종료 시각이 없어 공지 기반 일정과 분리한다.
  await client.workerEvent.create({ data: { occurredAt, code: EMERGENCY_CODE, details: {} } })
}
