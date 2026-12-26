export const CLEAR_STATS_PATH = '/closed/archive/clears.v1.json'

export function clearContentFilePath(contentId: string, weekStart: string): string {
  return `/closed/archive/${encodeURIComponent(contentId)}-${weekStart}.v1.json`
}

export function clearOverviewFilePath(weekStart: string): string {
  return `/closed/archive/overview-${weekStart}.v1.json`
}
