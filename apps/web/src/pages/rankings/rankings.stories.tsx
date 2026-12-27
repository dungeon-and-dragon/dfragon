import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { type FameRankingFilter, SKILL_LEVEL_SLOTS, WEAPON_SLOT } from '#entities/ranking'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { fameRankingHandlers } from '#entities/ranking/api/fame-ranking.handlers'
import { filterVisibilityHandlers } from '#entities/ranking/api/filter-visibility.handlers'
import { storyItemStats, storySwordmanItemStats } from '#entities/ranking/api/item-stats.fixture'
import { itemStatsHandlers } from '#entities/ranking/api/item-stats.handlers'
import { storySetStats } from '#entities/ranking/api/set-stats.fixture'
import { setStatsHandlers } from '#entities/ranking/api/set-stats.handlers'
import { evolutionSkillStats, skillStatsHandlers } from '#entities/ranking/api/skill-stats.handlers'
import {
  STORY_EVOLUTION_SKILLS,
  storyWeaponMasterCatalog
} from '#entities/catalog/api/skill-window.fixture'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { RANKING_JOBS } from '#entities/character'
import { RankingsScreen } from './RankingsScreen'

const meta = {
  title: 'Screens/검색',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const frameHandlers = [todayGradeHandlers.grade(85), adventureHandlers.guest]
const fixtureTime = '2026-11-19T05:26:46.665Z'
const { equipmentSets, oathSets } = storySetStats(fixtureTime)
const catalog = oathCatalogFixture.setStats
const storyItems = storyItemStats(fixtureTime)
const weaponChoices = [storyItems, storySwordmanItemStats(fixtureTime)].flatMap(({ slots }) =>
  (slots.find(({ slotId }) => slotId === WEAPON_SLOT)?.items ?? []).map(({ itemId }) => ({
    kind: 'weapon' as const,
    id: itemId,
    option: null
  }))
)
const visibleChoices = filterVisibilityHandlers.choices([
  ...weaponChoices,
  ...storyItems.slots
    .filter(({ slotId }) => slotId !== WEAPON_SLOT && !SKILL_LEVEL_SLOTS.includes(slotId))
    .flatMap(({ items }) =>
      items.map(({ itemId }) => ({ kind: 'uniqueItem' as const, id: itemId, option: null }))
    ),
  ...equipmentSets.flatMap(({ setId }) =>
    setId !== null ? [{ kind: 'equipmentSet' as const, id: setId, option: null }] : []
  ),
  ...oathSets.flatMap(({ setId }) =>
    setId !== null ? [{ kind: 'oathSet' as const, id: String(setId), option: null }] : []
  ),
  ...catalog.sets.flatMap(({ setId, options }) =>
    options.map(({ name }) => ({ kind: 'oathOption' as const, id: String(setId), option: name }))
  )
])
const setHandlers = [
  ...frameHandlers,
  visibleChoices,
  setStatsHandlers.statsComputedAgo(0),
  itemStatsHandlers.statsComputedAgo(0),
  oathCatalogHandlers.catalog(catalog)
]
const pendingSetHandlers = [
  ...frameHandlers,
  filterVisibilityHandlers.loading,
  setStatsHandlers.loading,
  itemStatsHandlers.loading,
  oathCatalogHandlers.loading
]
const rankingPagesParameters = { msw: [fameRankingHandlers.pages, ...setHandlers] }

function Screen({ initialFilter = {} }: { initialFilter?: FameRankingFilter }): React.JSX.Element {
  const [filter, setFilter] = useState(initialFilter)

  return (
    <StorySearchFrame path="/find">
      <RankingsScreen filter={filter} onFilterChange={setFilter} />
    </StorySearchFrame>
  )
}

export const 첫화면: Story = {
  parameters: rankingPagesParameters,
  render: () => <Screen />
}

export const 직업선택: Story = {
  parameters: rankingPagesParameters,
  render: () => <Screen initialFilter={{ jobId: RANKING_JOBS[0]!.jobId }} />
}

export const 세트선택: Story = {
  parameters: rankingPagesParameters,
  render: () => (
    <Screen
      initialFilter={{
        jobId: RANKING_JOBS[0]!.jobId,
        oathSetId: 16204,
        oathSetOption: '용투 : 용제 강림'
      }}
    />
  )
}

export const 무기종류순: Story = {
  parameters: {
    msw: [
      fameRankingHandlers.pages,
      ...frameHandlers,
      visibleChoices,
      setStatsHandlers.statsComputedAgo(0),
      itemStatsHandlers.swordmanWeapons,
      oathCatalogHandlers.catalog(catalog)
    ]
  },
  render: () => <Screen initialFilter={{ jobId: RANKING_JOBS[0]!.jobId }} />
}

export const 아이템선택: Story = {
  parameters: rankingPagesParameters,
  render: () => (
    <Screen
      initialFilter={{
        jobId: RANKING_JOBS[0]!.jobId,
        itemIds: ['aa5273499f19ddba846919dbb6857d82', 'story-weapon-1']
      }}
    />
  )
}

export const 거른결과없음: Story = {
  parameters: { msw: [fameRankingHandlers.empty, ...setHandlers] },
  render: () => <Screen initialFilter={{ oathSetId: 16204 }} />
}

export const 받는중: Story = {
  parameters: { msw: [fameRankingHandlers.loading, ...pendingSetHandlers] },
  render: () => <Screen initialFilter={{ jobId: RANKING_JOBS[0]!.jobId }} />
}

export const 받지못함: Story = {
  parameters: { msw: [fameRankingHandlers.failure, ...pendingSetHandlers] },
  render: () => <Screen initialFilter={{ jobId: RANKING_JOBS[0]!.jobId }} />
}

const WEAPON_MASTER_FILTER: FameRankingFilter = {
  jobId: RANKING_JOBS[0]!.jobId,
  jobGrowId: RANKING_JOBS[0]!.grows[0]!.jobGrowId
}
const catalogHandlers = skillWindowHandlers([storyWeaponMasterCatalog])

export const 개화선택: Story = {
  parameters: {
    msw: [
      fameRankingHandlers.pages,
      ...setHandlers,
      skillStatsHandlers.of(evolutionSkillStats(STORY_EVOLUTION_SKILLS)),
      ...catalogHandlers
    ]
  },
  render: () => (
    <Screen
      initialFilter={{
        ...WEAPON_MASTER_FILTER,
        evolutions: [
          { name: '발도', type: 1 },
          { name: '환영검무', type: 2 }
        ]
      }}
    />
  )
}

export const 개화받는중: Story = {
  parameters: {
    msw: [fameRankingHandlers.pages, ...setHandlers, skillStatsHandlers.loading, ...catalogHandlers]
  },
  render: () => <Screen initialFilter={WEAPON_MASTER_FILTER} />
}

export const 개화받지못함: Story = {
  parameters: {
    msw: [fameRankingHandlers.pages, ...setHandlers, skillStatsHandlers.failure, ...catalogHandlers]
  },
  render: () => <Screen initialFilter={WEAPON_MASTER_FILTER} />
}

export const 점수기준: Story = {
  parameters: rankingPagesParameters,
  render: () => (
    <Screen
      initialFilter={{
        jobId: RANKING_JOBS[0]!.jobId,
        sort: 'equipmentScore',
        scoreFrom: 1300000,
        scoreTo: 1400000
      }}
    />
  )
}

export const 잘못된범위: Story = {
  parameters: rankingPagesParameters,
  render: () => <Screen />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(await canvas.findByLabelText('최저 명성'), '150000')
    await userEvent.type(canvas.getByLabelText('최대 명성'), '130000')
    await userEvent.tab()
  }
}

export const 검색기준만변경: Story = {
  parameters: rankingPagesParameters,
  render: () => <Screen initialFilter={{ sort: 'buffScore' }} />
}
