import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { ArchivePage } from './ArchivePage'

const meta = {
  title: 'Screens/아카이브',
  component: ArchivePage,
  parameters: { layout: 'fullscreen' },
  render: () => <StoryRoute path="/archive" />
} satisfies Meta<typeof ArchivePage>

export default meta

type Story = StoryObj<typeof meta>

export const 아카이브: Story = {}
export const 모바일: Story = { globals: { viewport: { value: 'web390', isRotated: false } } }
