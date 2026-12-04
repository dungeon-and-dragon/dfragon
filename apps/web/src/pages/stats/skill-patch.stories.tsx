import type { Meta, StoryObj } from '@storybook/react-vite'
import type { RequestHandler } from 'msw'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import type { FameRankingFilter } from '#entities/ranking'
import { itemStatsHandlers } from '#entities/ranking/api/item-stats.handlers'
import { skillStatsHandlers } from '#entities/ranking/api/skill-stats.handlers'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import {
  equipmentPatchAfterItems,
  equipmentPatchAfterSets,
  equipmentPatchBeforeItems,
  equipmentPatchBeforeSets,
  fewSampleItemStats,
  fewSampleSetStats
} from './api/equipment-patch.fixture'
import { equipmentPatchHandlers } from './api/equipment-patch.handlers'
import { skillPatchAfterFixture, skillPatchBeforeFixture } from './api/skill-patch.fixture'
import { patchSkillVisibilityHandler, skillPatchHandler } from './api/skill-patch.handlers'
import { skillStatsCatalogFixture } from './api/skill-stats.fixture'
import { SKILL_PATCH_DATES } from './skill-patch-board'
import { SkillPatchScreen } from './SkillPatchScreen'

const meta = {
  title: 'Screens/패치 후 스킬 변화',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const FIRST_FILTER: FameRankingFilter = {}

const catalogHandlers = [
  ...skillWindowHandlers([skillStatsCatalogFixture]),
  patchSkillVisibilityHandler({ hidden: [], shown: [] })
]

function ignoreFilterChange(): void {}

function story(...handlers: RequestHandler[]): Story {
  return {
    parameters: { msw: [...handlers, ...catalogHandlers] },
    render: () => (
      <StoryFrame>
        <StoryScreen>
          <SkillPatchScreen filter={FIRST_FILTER} onFilterChange={ignoreFilterChange} />
        </StoryScreen>
      </StoryFrame>
    )
  }
}

const SKILL_SNAPSHOTS = skillPatchHandler({
  [SKILL_PATCH_DATES.before]: skillPatchBeforeFixture,
  [SKILL_PATCH_DATES.after]: skillPatchAfterFixture
})

export const 스킬채택률: Story = story(SKILL_SNAPSHOTS)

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

const BEFORE_EQUIPMENT = { [SKILL_PATCH_DATES.before]: equipmentPatchBeforeItems }
const BEFORE_SETS = { [SKILL_PATCH_DATES.before]: equipmentPatchBeforeSets }

const CHIP_WAIT_STEP_MS = 50
const CHIP_WAIT_LIMIT_MS = 3_000
const VIEW_CHIPS = '[aria-label="보기"] button'

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function pressedViewOf(canvas: HTMLElement): string | null | undefined {
  return canvas.querySelector(`${VIEW_CHIPS}[aria-pressed="true"]`)?.textContent
}

// play가 칩을 그리기 전에 돌거나 첫 클릭이 반영되지 않을 수 있어, 장비가 눌린 상태가 될 때까지 누른다.
async function chooseEquipment({ canvasElement }: { canvasElement: HTMLElement }): Promise<void> {
  for (let waited = 0; waited < CHIP_WAIT_LIMIT_MS; waited += CHIP_WAIT_STEP_MS) {
    if (pressedViewOf(canvasElement) === '장비') {
      return
    }

    const chip = [...canvasElement.querySelectorAll<HTMLButtonElement>(VIEW_CHIPS)].find(
      (button) => button.textContent === '장비'
    )

    chip?.click()
    await pause(CHIP_WAIT_STEP_MS)
  }
}

function equipmentStory(...handlers: RequestHandler[]): Story {
  const base = story(...handlers, SKILL_SNAPSHOTS)

  return { ...base, play: chooseEquipment }
}

const EQUIPMENT_SNAPSHOTS = equipmentPatchHandlers(
  { ...BEFORE_EQUIPMENT, [SKILL_PATCH_DATES.after]: equipmentPatchAfterItems },
  { ...BEFORE_SETS, [SKILL_PATCH_DATES.after]: equipmentPatchAfterSets }
)

export const 장비: Story = equipmentStory(...EQUIPMENT_SNAPSHOTS)

export const 장비받는중: Story = equipmentStory(itemStatsHandlers.loading, ...EQUIPMENT_SNAPSHOTS)

export const 장비받지못함: Story = equipmentStory(itemStatsHandlers.failure, ...EQUIPMENT_SNAPSHOTS)

export const 장비표본부족: Story = equipmentStory(
  ...equipmentPatchHandlers(
    { ...BEFORE_EQUIPMENT, [SKILL_PATCH_DATES.after]: fewSampleItemStats },
    { ...BEFORE_SETS, [SKILL_PATCH_DATES.after]: fewSampleSetStats }
  )
)

export const 장비패치후값없음: Story = equipmentStory(
  ...equipmentPatchHandlers(BEFORE_EQUIPMENT, BEFORE_SETS)
)
