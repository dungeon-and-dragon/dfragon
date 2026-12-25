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
    <StoryFrame path="/professions">
      <StoryScreen>
        <ProfessionsPage />
      </StoryScreen>
    </StoryFrame>
  )
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const 계산기: Story = {}
export const 빈목록: Story = {
  parameters: {
    msw: [http.get(visibleUrl, () => HttpResponse.json({ recipeKeys: [] })), ...professionHandlers]
  }
}
