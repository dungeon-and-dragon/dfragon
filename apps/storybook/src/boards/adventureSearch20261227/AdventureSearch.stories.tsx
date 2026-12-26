import type { Meta, StoryObj } from '@storybook/react-vite'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { LabAuctionOrbsPage } from '#pages/lab-auction-orbs'
import { auctionHandlers } from '#pages/lab-auction-orbs/api/auction-orbs.handlers'
import { LabEpicSoulsPage } from '#pages/lab-epic-souls'
import { epicSoulsHandlers } from '#pages/lab-epic-souls/api/epic-souls.handlers'
import { ActivityRecordPage } from '#pages/weekly'
import {
  ownedActivityRecordHandlers,
  publicActivityRecordHandlers
} from '#pages/weekly/api/activity-record.handlers'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { boardParameters, boardViewport } from '../board-viewport'

const pages = {
  'epic-souls': LabEpicSoulsPage,
  'auction-orbs': LabAuctionOrbsPage,
  activity: ActivityRecordPage
}

type Page = keyof typeof pages

const queries = {
  mine: '',
  search: '?view=search&adventureName=',
  result: '?view=search&adventureName=모험단2'
}

type Mode = keyof typeof queries

function Preview({ page, initial }: { page: Page; initial: Mode }) {
  const Screen = pages[page]
  const path = '/lab/' + page + queries[initial]

  return (
    <StorySearchFrame path={path}>
      <Screen />
    </StorySearchFrame>
  )
}

const desktopViewport = boardViewport(1440)

const meta = {
  id: 'boards-adventure-search-20261227',
  title: 'Boards/로그인 모험단 검색',
  parameters: { ...boardParameters, publicWebTheme: true },
  tags: ['ui-reusable'],
  globals: desktopViewport
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function story(page: Page, initial: Mode, mobile = false): Story {
  const extra = {
    'epic-souls': [
      oathCatalogHandlers.notUploaded,
      epicSoulsHandlers.characters,
      epicSoulsHandlers.recoveries,
      epicSoulsHandlers.refreshRecoveries
    ],
    'auction-orbs': auctionHandlers,
    activity: []
  }[page]

  const msw = [
    adventureHandlers.member,
    adventureHandlers.single,
    ...extra,
    ...publicActivityRecordHandlers,
    ...ownedActivityRecordHandlers
  ]
  const globals = boardViewport(mobile ? 390 : 1440)

  return {
    parameters: { msw },
    globals,
    render: () => <Preview page={page} initial={initial} />
  }
}

export const Mine: Story = { ...story('activity', 'mine'), name: '활동 기록 내 모험단 확정' }
export const Search: Story = { ...story('activity', 'search'), name: '검색 확정' }
export const Activity: Story = { ...story('activity', 'result'), name: '활동 기록 검색 결과 확정' }
export const Souls: Story = {
  ...story('epic-souls', 'result'),
  name: '숨은 에소찾기 검색 결과 확정'
}
export const Orbs: Story = { ...story('auction-orbs', 'result'), name: '마부 현황 검색 결과 확정' }
export const Mobile: Story = { ...story('activity', 'mine', true), name: '모바일 내 모험단 확정' }
export const MobileSearch: Story = {
  ...story('activity', 'search', true),
  name: '모바일 검색 확정'
}
export const MobileActivity: Story = {
  ...story('activity', 'result', true),
  name: '모바일 활동 기록 확정'
}
export const MobileSouls: Story = {
  ...story('epic-souls', 'result', true),
  name: '모바일 숨은 에소찾기 확정'
}
export const MobileOrbs: Story = {
  ...story('auction-orbs', 'result', true),
  name: '모바일 마부 현황 확정'
}
