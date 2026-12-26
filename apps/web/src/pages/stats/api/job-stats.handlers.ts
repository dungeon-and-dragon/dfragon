import type { ItemStats, SetStats, SkillStats } from '#entities/ranking'
import { archiveStatsResponses } from './archive-stats.handlers'
import { emptyItemStats, emptySetStats } from './equipment-patch.fixture'

export const ARCHIVED_SKILLS_URL = /\/closed\/[^/]+\/[^/.]+\.[^.]+\.skills\.v1\.json$/
export const ARCHIVED_SETS_URL = /\/closed\/[^/]+\/[^/.]+\.[^.]+\.sets-[^.]+\.v1\.json$/
export const ARCHIVED_ITEMS_URL = /\/closed\/[^/]+\/[^/.]+\.[^.]+\.items-[^.]+\.v1\.json$/

export const archivedSkillStatsHandlers = archiveStatsResponses<SkillStats>(ARCHIVED_SKILLS_URL)
const sets = archiveStatsResponses<SetStats>(ARCHIVED_SETS_URL)
const items = archiveStatsResponses<ItemStats>(ARCHIVED_ITEMS_URL)

const noSets = sets.of(emptySetStats)
const noItems = items.of(emptyItemStats)

export const archivedSetStatsHandlers = { ...sets, empty: noSets }
export const archivedItemStatsHandlers = { ...items, empty: noItems }
