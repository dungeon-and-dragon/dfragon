import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { DungeonLifeView } from '#pages/dungeon-life'
import { dungeonLifeVisitorFixture } from '#pages/dungeon-life/api/catalog.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'

const meta = {
  title: 'Boards/던전앤라이프',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [
      todayGradeHandlers.grade(13),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
    ]
  },
  render: () => (
    <StoryFrame path="/dungeon-life">
      <AccountSessionProvider>
        <SiteFrame>
          <DungeonLifeView catalog={dungeonLifeVisitorFixture} />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const desktopViewport = boardViewport(1440)

export const Desktop: Story = {
  name: 'PC',
  globals: desktopViewport
}

const mobileViewport = boardViewport(390)

export const Mobile: Story = {
  name: '모바일',
  globals: mobileViewport
}
