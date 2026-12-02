import type { Meta, StoryObj } from '@storybook/react-vite'
import type { HttpHandler } from 'msw'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import type { FameRankingFilter } from '#entities/ranking'
import { skillStatsHandlers } from '#entities/ranking/api/skill-stats.handlers'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { skillPatchAfterFixture, skillPatchBeforeFixture } from './api/skill-patch.fixture'
import { skillPatchHandler } from './api/skill-patch.handlers'
import { skillStatsCatalogFixture } from './api/skill-stats.fixture'
import { SKILL_PATCH_DATES } from './skill-patch-board'
import { SkillPatchScreen } from './SkillPatchScreen'

const meta = {
  title: 'Screens/스킬 채택률',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const FIRST_FILTER: FameRankingFilter = {}

const catalogHandlers = skillWindowHandlers([skillStatsCatalogFixture])

function ignoreFilterChange(): void {}

function story(handler: HttpHandler): Story {
  return {
    parameters: { msw: [handler, ...catalogHandlers] },
    render: () => (
      <StoryFrame>
        <StoryScreen>
          <SkillPatchScreen filter={FIRST_FILTER} onFilterChange={ignoreFilterChange} />
        </StoryScreen>
      </StoryFrame>
    )
  }
}

export const 스킬채택률: Story = story(
  skillPatchHandler({
    [SKILL_PATCH_DATES.before]: skillPatchBeforeFixture,
    [SKILL_PATCH_DATES.after]: skillPatchAfterFixture
  })
)

export const 받는중: Story = story(skillStatsHandlers.loading)

export const 받지못함: Story = story(skillStatsHandlers.failure)

export const 표본부족: Story = story(
  skillPatchHandler({
    [SKILL_PATCH_DATES.before]: skillPatchBeforeFixture,
    [SKILL_PATCH_DATES.after]: { ...skillPatchAfterFixture, sampleSize: 19 }
  })
)

export const 패치후값없음: Story = story(
  skillPatchHandler({ [SKILL_PATCH_DATES.before]: skillPatchBeforeFixture })
)
