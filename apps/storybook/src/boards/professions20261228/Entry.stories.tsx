import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { professionsPreviewHandlers } from '#entities/profession/api/professions-preview.handlers'
import { ProfessionsPage } from '#pages/professions'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'

const favoritesKey = 'dfragon:professions:favorites:v1'
const previewFavorites = ['super-armor', 'mid-protein', 'heaven-hp-mp']

const meta = {
  title: 'Boards/전문직업 시작',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [
      todayGradeHandlers.grade(13),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
      ...professionsPreviewHandlers
    ]
  },
  args: { path: '/professions', favorites: previewFavorites },
  beforeEach({ args: { favorites } }) {
    const previous = localStorage.getItem(favoritesKey)
    localStorage.setItem(favoritesKey, JSON.stringify(favorites))

    return () => {
      if (previous === null) {
        localStorage.removeItem(favoritesKey)
      } else {
        localStorage.setItem(favoritesKey, previous)
      }
    }
  },
  render: ({ path }) => (
    <StoryFrame path={path}>
      <AccountSessionProvider>
        <SiteFrame>
          <ProfessionsPage />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta<{ path: string; favorites: string[] }>
export default meta
type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(390)
const home = { favorites: [] }
const picks = { path: '/professions/alchemist' }
const detail = { path: '/professions/alchemist?recipe=holy-blessing' }
const levels = { path: '/professions/alchemist?recipes=all' }

export const Home: Story = {
  name: '메인 PC 확정',
  globals: desktop,
  args: home
}
export const Picks: Story = {
  name: 'A 즐겨찾기와 인기 물품 PC 확정',
  globals: desktop,
  args: picks
}
export const Detail: Story = {
  name: 'B 물품 상세 PC 확정',
  globals: desktop,
  args: detail
}
export const Levels: Story = {
  name: 'C 전체 물품 사전 PC 확정',
  globals: desktop,
  args: levels
}
export const HomeMobile: Story = {
  name: '메인 모바일 확정',
  globals: mobile,
  args: home
}
export const PicksMobile: Story = {
  name: 'A 즐겨찾기와 인기 물품 모바일 확정',
  globals: mobile,
  args: picks
}
export const DetailMobile: Story = {
  name: 'B 물품 상세 모바일 확정',
  globals: mobile,
  args: detail
}
export const LevelsMobile: Story = {
  name: 'C 전체 물품 사전 모바일 확정',
  globals: mobile,
  args: levels
}
