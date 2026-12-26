import type { Meta, StoryObj } from '@storybook/react-vite'
import { within } from 'storybook/test'
import { http, HttpResponse } from 'msw'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { professionHandlers } from '#entities/profession/api/professions.handlers'
import { ProfessionsPage } from '#pages/professions'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'

const levelThree = /^Lv\. 3\s/

const meta = {
  title: 'Boards/전문직업 계산기',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [
      todayGradeHandlers.grade(13),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
      ...professionHandlers
    ]
  },
  render: () => (
    <StoryFrame path="/professions">
      <AccountSessionProvider>
        <SiteFrame>
          <ProfessionsPage />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  ),
  play: async ({ canvas, userEvent }) => {
    const level = await canvas.findByRole('button', { name: levelThree })
    await userEvent.click(level)
    const table = await canvas.findByRole('table', { name: 'Lv. 3 제작법' })
    const potion = within(table).getByRole('button', { name: '달빛 물약' })
    await userEvent.click(potion)
    const craft = await canvas.findByRole('button', { name: '직작', pressed: false })
    await userEvent.click(craft)
    await canvas.findByText('달빛 꽃잎')
  }
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(390)

export const Desktop: Story = { name: '제작 재료', globals: desktop }
export const Mobile: Story = { name: '제작 재료 모바일', globals: mobile }
