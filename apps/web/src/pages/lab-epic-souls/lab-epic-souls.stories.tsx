import type { Meta, StoryObj } from '@storybook/react-vite'
import { AccountSessionProvider } from '#entities/account'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import {
  adventureHandlers,
  publicAdventureHandlers
} from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { epicSoulsHandlers } from './api/epic-souls.handlers'
import { LabEpicSoulsPage } from './LabEpicSoulsPage'

const meta = {
  title: 'Screens/실험실 숨은 에소찾기',
  parameters: { layout: 'fullscreen', publicWebTheme: true },
  args: { path: '/lab/epic-souls' },
  render: ({ path }) => (
    <StoryFrame path={path}>
      <AccountSessionProvider>
        <StoryScreen>
          <LabEpicSoulsPage />
        </StoryScreen>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta<{ path: string }>

export default meta
type Story = StoryObj<typeof meta>

const single = [adventureHandlers.member, adventureHandlers.single]
const results = [
  oathCatalogHandlers.notUploaded,
  epicSoulsHandlers.characters,
  epicSoulsHandlers.recoveries,
  epicSoulsHandlers.refreshRecoveries
]

export const 에픽소울: Story = {
  parameters: { msw: [...single, ...results] }
}

const guest = [adventureHandlers.guest, ...publicAdventureHandlers, ...results]

export const 로그인전: Story = {
  beforeEach: () => {
    localStorage.removeItem('dfragon:lab:public-adventure-name')
  },
  parameters: { msw: [todayGradeHandlers.grade(85), ...guest] },
  render: ({ path }) => (
    <StorySearchFrame path={path}>
      <LabEpicSoulsPage />
    </StorySearchFrame>
  )
}

export const 공개모험단검색결과: Story = {
  args: { path: '/lab/epic-souls?adventureName=모험단1' },
  parameters: { msw: guest }
}

export const 미연동: Story = {
  parameters: { msw: [adventureHandlers.member, adventureHandlers.unlinked] }
}

export const 모험단선택: Story = {
  tags: ['ui-example-verified-adventure'],
  parameters: { msw: [adventureHandlers.member, adventureHandlers.multiple, ...results] }
}

export const 목록받는중: Story = {
  parameters: { msw: [...single, epicSoulsHandlers.charactersLoading] }
}

export const 줄받는중: Story = {
  parameters: {
    msw: [
      ...single,
      oathCatalogHandlers.notUploaded,
      epicSoulsHandlers.characters,
      epicSoulsHandlers.recoveriesLoading
    ]
  }
}

export const 모험단없음: Story = {
  parameters: { msw: [...single, epicSoulsHandlers.noAdventure] }
}

export const 받지못함: Story = {
  parameters: { msw: [...single, epicSoulsHandlers.charactersFailure] }
}
