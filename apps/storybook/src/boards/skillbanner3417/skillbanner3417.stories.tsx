import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import {
  equipmentPatchAfterItems,
  equipmentPatchAfterSets,
  equipmentPatchBeforeItems,
  equipmentPatchBeforeSets
} from '#pages/stats/api/equipment-patch.fixture'
import { equipmentPatchHandlers } from '#pages/stats/api/equipment-patch.handlers'
import {
  skillPatchAfterFixture,
  skillPatchBeforeFixture
} from '#pages/stats/api/skill-patch.fixture'
import {
  patchSkillVisibilityHandler,
  skillPatchHandler
} from '#pages/stats/api/skill-patch.handlers'
import { skillStatsCatalogFixture } from '#pages/stats/api/skill-stats.fixture'
import { SKILL_PATCH_DATES, SkillPatchScreen } from '#pages/stats'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'

function ignoreFilterChange(): void {}

const meta = {
  id: 'boards-skillbanner-3417',
  title: 'Boards/패치 후 스킬 변화 배너',
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [
      todayGradeHandlers.grade(13),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
      skillPatchHandler({
        [SKILL_PATCH_DATES.before]: skillPatchBeforeFixture,
        [SKILL_PATCH_DATES.after]: skillPatchAfterFixture
      }),
      ...skillWindowHandlers([skillStatsCatalogFixture]),
      patchSkillVisibilityHandler({ hidden: [], shown: [] }),
      ...equipmentPatchHandlers(
        {
          [SKILL_PATCH_DATES.before]: equipmentPatchBeforeItems,
          [SKILL_PATCH_DATES.after]: equipmentPatchAfterItems
        },
        {
          [SKILL_PATCH_DATES.before]: equipmentPatchBeforeSets,
          [SKILL_PATCH_DATES.after]: equipmentPatchAfterSets
        }
      )
    ]
  },
  globals: { colorMode: 'light' },
  render: () => (
    <StoryFrame path="/stats/skills-before-after">
      <AccountSessionProvider>
        <SiteFrame>
          <SkillPatchScreen filter={{}} onFilterChange={ignoreFilterChange} />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const Desktop: Story = { name: 'PC 확정', globals: boardViewport(1440) }
export const Mobile: Story = { name: '모바일 확정', globals: boardViewport(390) }
