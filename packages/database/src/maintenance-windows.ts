import type { DatabaseClient } from './client.js'

type MaintenanceKind = 'regular' | 'temporary'

export type MaintenanceSchedule =
  | {
      parseStatus: 'parsed'
      kind: MaintenanceKind
      scope: 'all' | 'partial'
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

  await client.$executeRaw`
    INSERT INTO dnf_maintenance_windows AS current_window
      (notice_id, notice_url, title, kind, scope, starts_at, ends_at, parse_status,
       source_hash, published_at, checked_at, updated_at)
    VALUES (${noticeId}, ${noticeUrl}, ${title}, ${kind}, ${scope}, ${startsAt}, ${endsAt},
            ${parseStatus}, ${sourceHash}, ${publishedAt}, ${checkedAt}, ${checkedAt})
    ON CONFLICT (notice_id) DO UPDATE SET
      notice_url = EXCLUDED.notice_url, title = EXCLUDED.title, kind = EXCLUDED.kind,
      scope = EXCLUDED.scope, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at,
      parse_status = EXCLUDED.parse_status, source_hash = EXCLUDED.source_hash,
      published_at = EXCLUDED.published_at, checked_at = EXCLUDED.checked_at,
      updated_at = CASE WHEN current_window.source_hash = EXCLUDED.source_hash
                        THEN current_window.updated_at ELSE EXCLUDED.checked_at END
    WHERE current_window.checked_at <= EXCLUDED.checked_at
      AND (EXCLUDED.parse_status = 'parsed' OR current_window.parse_status = 'unparsed')`
}
