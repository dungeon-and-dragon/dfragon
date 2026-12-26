type ArchiveJobGrow = Readonly<{ jobId: string; jobGrowId: string }>
type ArchiveJob = ArchiveJobGrow & Readonly<{ role?: string | null }>
type ArchiveStatsKind = 'skills' | 'sets' | 'items'

function jobGrowPath({ jobId, jobGrowId }: ArchiveJobGrow): string {
  return `/closed/${encodeURIComponent(jobId)}/${encodeURIComponent(jobGrowId)}`
}

function jobRolePath(job: ArchiveJob): string {
  return `${jobGrowPath(job)}.${encodeURIComponent(job.role ?? 'all')}`
}

export function archiveJobStatsPath(
  job: ArchiveJob,
  kind: ArchiveStatsKind,
  sample = 'all'
): string {
  const name = kind === 'skills' ? kind : `${kind}-${encodeURIComponent(sample)}`

  return `${jobRolePath(job)}.${name}.v1.json`
}

export function archiveJobSnapshotPath(
  job: ArchiveJob,
  kind: ArchiveStatsKind,
  snapshotDate: string
): string {
  return `${jobRolePath(job)}.${encodeURIComponent(snapshotDate)}.${kind}.v1.json`
}

export function archiveJobVisibilityPath(job: ArchiveJobGrow): string {
  return `${jobGrowPath(job)}.visibility.v1.json`
}
