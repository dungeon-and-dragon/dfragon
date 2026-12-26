import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { within } from 'storybook/test'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { professionsPreviewHandlers } from '#entities/profession/api/professions-preview.handlers'
import { ProfessionsPage } from '#pages/professions'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'

const favoritesKey = 'dfragon:professions:favorites:v1'
const previewFavorites = [
  'low-hp-elixir',
  'mid-mp-elixir',
  'holy-blessing',
  'super-armor',
  'nezard'
]

const meta = {
  title: 'Boards/전문직업 계산기',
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
  beforeEach() {
    const previous = localStorage.getItem(favoritesKey)
    localStorage.setItem(favoritesKey, JSON.stringify(previewFavorites))

    return () => {
      if (previous === null) {
        localStorage.removeItem(favoritesKey)
      } else {
        localStorage.setItem(favoritesKey, previous)
      }
    }
  },
  render: () => (
    <StoryFrame path="/professions">
      <AccountSessionProvider>
        <SiteFrame>
          <ProfessionsPage />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(390)

export const Desktop: Story = {
  name: 'PC 확정',
  globals: desktop,
  play: async ({ canvas }) => {
    const details = await canvas.findByRole('region', { name: '하급 생명력의 비약 상세' })
    const selector = 'dl[aria-live="polite"] dd'
    const summary = within(details)

    await summary.findByText('2,921골드', { selector })
    await summary.findByText('401골드', { selector })
  }
}
export const Mobile: Story = {
  name: '모바일 목록 확정',
  globals: mobile,
  play: async ({ canvas }) => {
    await canvas.findByRole('list', { name: 'Lv. 1 제작법' })
  }
}
export const MobileDetails: Story = {
  name: '모바일 상세 확정',
  globals: mobile,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const level = await canvas.findByRole('list', { name: 'Lv. 1 제작법' })
    const recipe = within(level).getByRole('button', { name: '하급 생명력의 비약' })
    recipe.focus()
    await userEvent.keyboard('{Enter}')
    await within(canvasElement.ownerDocument.body).findByRole('dialog', { name: '제작 비용 비교' })
  }
}
