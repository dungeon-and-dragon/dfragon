import type { Meta, StoryObj } from '@storybook/react-vite'
import { professionHandlers, visibleUrl } from '#entities/profession/api/professions.handlers'
import { http, HttpResponse } from 'msw'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { ProfessionsPage } from './ProfessionsPage'

const meta = {
  title: 'Screens/전문직업 계산기',
  parameters: { layout: 'fullscreen', publicWebTheme: true, msw: professionHandlers },
  render: () => (
    <StoryFrame>
      <StoryScreen>
        <ProfessionsPage />
      </StoryScreen>
    </StoryFrame>
  )
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const levelThree = /^Lv\. 3\s/
const levelOne = /^Lv\. 1\s/

export const 계산기: Story = {}
export const 완제품상세: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: levelThree }))
    await userEvent.click(await canvas.findByRole('button', { name: '달빛 물약' }))
    await canvas.findByRole('textbox', { name: '제작 횟수' })
  }
}
export const 주문서상세: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: '마법부여가' }))
    await userEvent.click(await canvas.findByRole('button', { name: levelOne }))
    await userEvent.click(await canvas.findByRole('button', { name: '레어 주문서' }))
    await canvas.findByRole('textbox', { name: '제작 횟수' })
  }
}
export const 빈목록: Story = {
  parameters: {
    msw: [http.get(visibleUrl, () => HttpResponse.json({ recipeKeys: [] })), ...professionHandlers]
  }
}
