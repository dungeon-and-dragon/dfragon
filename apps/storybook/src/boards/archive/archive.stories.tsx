import type { Meta, StoryObj } from '@storybook/react-vite'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { http, HttpResponse } from 'msw'
import { ArchivePage } from '#pages/archive'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'

const guestSession = http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
const todayGrade = todayGradeHandlers.grade(13)

const meta = {
  title: 'Boards/아카이브',
  parameters: { ...boardParameters, publicWebTheme: true, msw: [todayGrade, guestSession] },
  globals: { colorMode: 'light' },
  render: () => (
    <StoryFrame path="/archive">
      <AccountSessionProvider>
        <SiteFrame>
          <ArchivePage />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const Gallery: Story = { name: 'B 카드 목록', globals: boardViewport(1440) }
export const GalleryMobile: Story = { name: 'B 카드 목록 모바일', globals: boardViewport(390) }
