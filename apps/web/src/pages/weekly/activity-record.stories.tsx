import type { Meta, StoryObj } from '@storybook/react-vite'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { ActivityRecordPage } from './ActivityRecordPage'
import {
  ownedActivityRecordHandlers,
  publicActivityRecordHandlers
} from './api/activity-record.handlers'
import { STORY_ADVENTURE_NAME } from './api/adventure.fixture'

const meta = {
  title: 'Screens/활동 기록',
  parameters: { layout: 'fullscreen', publicWebTheme: true }
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const 공개검색 = {
  parameters: { msw: publicActivityRecordHandlers },
  render: () => (
    <StorySearchFrame path={`/lab/activity?adventureName=${STORY_ADVENTURE_NAME}`}>
      <ActivityRecordPage />
    </StorySearchFrame>
  )
} satisfies Story

export const 인증한소유자 = {
  parameters: { msw: ownedActivityRecordHandlers },
  render: () => (
    <StorySearchFrame path="/lab/activity">
      <ActivityRecordPage />
    </StorySearchFrame>
  )
} satisfies Story
