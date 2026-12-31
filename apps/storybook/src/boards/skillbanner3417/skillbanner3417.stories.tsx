import { AdventureIcon } from '@dfragon/ui'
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

function SkillCompareBanner(): React.JSX.Element {
  return (
    <a
      href="/skill-code"
      target="_blank"
      rel="noopener"
      className="focus-ring-inset box-border flex min-h-control-md items-center justify-between gap-2 rounded-t-panel border-b border-line bg-inset px-4 text-sm text-fg no-underline hover:bg-control-hover max-sm:min-h-[44px] max-sm:px-3 max-sm:text-xs"
    >
      <span className="flex items-center gap-2">
        <AdventureIcon
          aria-hidden="true"
          className="size-icon-sm shrink-0 text-signal max-sm:hidden"
        />
        <span className="break-keep">내 캐릭터와 랭커의 스킬 트리가 궁금하다면?</span>
      </span>
      <span className="shrink-0 whitespace-nowrap font-semibold text-signal">
        스킬 비교 <span aria-hidden="true">↗</span>
        <span className="sr-only"> (새 탭)</span>
      </span>
    </a>
  )
}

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
          <SkillCompareBanner />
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
