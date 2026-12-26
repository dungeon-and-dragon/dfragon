import {
  type ClearContent,
  type ClearContentStats,
  type ClearOverview,
  type ClearStats,
  clearContentStatsSchema,
  clearOverviewSchema,
  clearStatsSchema
} from '#entities/ranking'
import { requestArchive } from '#shared/api/archive-request'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'
import { CLEAR_STATS_PATH, clearContentFilePath, clearOverviewFilePath } from './clear-archive'

// 아카이브 전환 시점에 마감한 마지막 주의 시작일(KST)이다.
const LAST_ARCHIVED_WEEK = '2026-12-10'

function archivedContent(content: ClearContent): ClearContent {
  const weeks = content.weeks.filter(
    ({ closed, weekStart }) => closed && weekStart <= LAST_ARCHIVED_WEEK
  )

  return { ...content, weeks }
}

async function requestClearStats(): Promise<ClearStats> {
  const stats = await requestArchive(CLEAR_STATS_PATH, clearStatsSchema)
  const contents = stats.contents.map(archivedContent)
  const legions = stats.legions.map(archivedContent)

  return { contents, legions }
}

async function requestClearContentStats(
  contentId: string,
  weekStart: string
): Promise<ClearContentStats> {
  const stats = await requestArchive(
    clearContentFilePath(contentId, weekStart),
    clearContentStatsSchema
  )
  const weeklyClears = stats.weeklyClears.filter((week) => week.weekStart <= LAST_ARCHIVED_WEEK)

  return { ...stats, weeklyClears }
}

export function useClearStats(): LoadedResult<ClearStats> {
  return useLoadedResult(['clear-stats'], requestClearStats)
}

export function useClearContentStats(
  contentId: string,
  weekStart: string
): LoadedResult<ClearContentStats> {
  return useLoadedResult(['clear-stats', contentId, weekStart], () =>
    requestClearContentStats(contentId, weekStart)
  )
}

export function useClearOverview(weekStart: string): LoadedResult<ClearOverview> {
  return useLoadedResult(['clear-overview', weekStart], () =>
    requestArchive(clearOverviewFilePath(weekStart), clearOverviewSchema)
  )
}
