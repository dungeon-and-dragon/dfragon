import type { Meta, StoryObj } from '@storybook/react-vite'
import type { HttpHandler } from 'msw'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import type { SetStatsFilter, SkillStats } from '#entities/ranking'
import { storyItemStats } from '#entities/ranking/api/item-stats.fixture'
import { storySetStats } from '#entities/ranking/api/set-stats.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import {
  archivedItemStatsHandlers,
  archivedSetStatsHandlers,
  archivedSkillStatsHandlers
} from './api/job-stats.handlers'
import { skillStatsCatalogFixture, skillStatsFixture } from './api/skill-stats.fixture'
import { JobStatsScreen } from './JobStatsScreen'

const meta = {
  title: 'Screens/직업 통계',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const FIRST_FILTER: SetStatsFilter = {}
const COMPUTED_AT = '2026-11-28T15:00:00.000Z'

const catalogHandlers = skillWindowHandlers([skillStatsCatalogFixture])
const setStats = archivedSetStatsHandlers.of(storySetStats(COMPUTED_AT))
const itemStats = archivedItemStatsHandlers.of(storyItemStats(COMPUTED_AT))

function ignoreFilterChange(): void {}

function Screen(): React.JSX.Element {
  return (
    <StoryFrame>
      <StoryScreen>
        <JobStatsScreen filter={FIRST_FILTER} onFilterChange={ignoreFilterChange} />
      </StoryScreen>
    </StoryFrame>
  )
}

function story(handlers: readonly HttpHandler[]): Story {
  return {
    parameters: { msw: [...handlers, ...catalogHandlers, itemDetailHandlers.detail] },
    render: () => <Screen />
  }
}

function skillStory(stats: SkillStats): Story {
  return story([archivedSkillStatsHandlers.of(stats), setStats, itemStats])
}

export const 직업통계: Story = skillStory(skillStatsFixture)

export const 받는중: Story = story([
  archivedSkillStatsHandlers.loading,
  archivedSetStatsHandlers.loading,
  archivedItemStatsHandlers.loading
])

export const 스킬통계받지못함: Story = story([
  archivedSkillStatsHandlers.failure,
  setStats,
  itemStats
])

export const 조합무기받지못함: Story = story([
  archivedSkillStatsHandlers.of(skillStatsFixture),
  archivedSetStatsHandlers.failure,
  archivedItemStatsHandlers.failure
])

export const 통계없음: Story = story([
  archivedSkillStatsHandlers.of({ ...skillStatsFixture, computedAt: null }),
  archivedSetStatsHandlers.empty,
  archivedItemStatsHandlers.empty
])

export const 표본부족: Story = skillStory({ ...skillStatsFixture, sampleSize: 19 })

export const 체인조합없음: Story = skillStory({ ...skillStatsFixture, chains: [] })
