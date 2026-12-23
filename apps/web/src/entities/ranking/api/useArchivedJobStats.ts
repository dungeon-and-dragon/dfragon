import type { SetSample } from '@dfragon/lib'
import type { z } from 'zod'
import { archiveJobSnapshotPath, archiveJobStatsPath } from '#shared/api/archive-path'
import { requestArchive } from '#shared/api/archive-request'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'
import { type ItemStats, itemStatsSchema } from '#entities/ranking/model/item-stats'
import {
  type SetStats,
  setSnapshotStatsSchema,
  setStatsSchema
} from '#entities/ranking/model/set-stats'
import {
  type SkillStats,
  type SkillStatsJob,
  skillStatsSchema
} from '#entities/ranking/model/skill-stats'

function useArchivedJobStats<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  enabled = true
): LoadedResult<z.infer<Schema>> {
  return useLoadedResult(['archive', path], () => requestArchive(path, schema), { enabled })
}

export function useArchivedSkillStats(job: SkillStatsJob): LoadedResult<SkillStats> {
  return useArchivedJobStats(archiveJobStatsPath(job, 'skills'), skillStatsSchema)
}

export function useArchivedSetStats(
  job: SkillStatsJob,
  sample?: SetSample
): LoadedResult<SetStats> {
  return useArchivedJobStats(archiveJobStatsPath(job, 'sets', sample), setStatsSchema)
}

export function useArchivedItemStats(
  job: SkillStatsJob,
  sample?: SetSample
): LoadedResult<ItemStats> {
  return useArchivedJobStats(archiveJobStatsPath(job, 'items', sample), itemStatsSchema)
}

export function useArchivedSkillSnapshot(
  job: SkillStatsJob,
  date: string
): LoadedResult<SkillStats> {
  return useArchivedJobStats(archiveJobSnapshotPath(job, 'skills', date), skillStatsSchema)
}

export function useArchivedSetSnapshot(
  job: SkillStatsJob,
  date: string,
  enabled: boolean
): LoadedResult<SetStats> {
  return useArchivedJobStats(
    archiveJobSnapshotPath(job, 'sets', date),
    setSnapshotStatsSchema,
    enabled
  )
}

export function useArchivedItemSnapshot(
  job: SkillStatsJob,
  date: string,
  enabled: boolean
): LoadedResult<ItemStats> {
  return useArchivedJobStats(archiveJobSnapshotPath(job, 'items', date), itemStatsSchema, enabled)
}
