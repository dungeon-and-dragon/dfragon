import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { ArchivePage } from '#pages/archive'

const meta = {
  component: ArchivePage,
  title: 'Patterns/화면 틀',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 화면틀: Story = {
  parameters: { msw: [todayGradeHandlers.grade(13)] },
  render: () => <StoryRoute path="/archive" />
}
