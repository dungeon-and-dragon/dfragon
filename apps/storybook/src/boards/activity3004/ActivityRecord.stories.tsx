import type { Meta, StoryObj } from '@storybook/react-vite'
import { ActivityRecordPage } from '#pages/weekly'
import {
  ownedActivityRecordHandlers,
  publicActivityRecordHandlers
} from '#pages/weekly/api/activity-record.handlers'
import { STORY_ADVENTURE_NAME } from '#pages/weekly/api/adventure.fixture'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { boardParameters, boardViewport } from '../board-viewport'

const meta = {
  id: 'boards-activity3004',
  title: 'Boards/활동 기록 #3004',
  tags: ['ui-reusable'],
  parameters: { ...boardParameters, publicWebTheme: true },
  globals: boardViewport(1440)
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

function ActivityRecord({ initialPath }: { initialPath: string }): React.JSX.Element {
  return (
    <StorySearchFrame path={initialPath}>
      <ActivityRecordPage />
    </StorySearchFrame>
  )
}

const publicSearch = {
  parameters: { msw: publicActivityRecordHandlers },
  render: () => (
    <ActivityRecord initialPath={`/lab/activity?adventureName=${STORY_ADVENTURE_NAME}`} />
  )
} satisfies Story

const owner = {
  parameters: { msw: ownedActivityRecordHandlers },
  render: () => <ActivityRecord initialPath="/lab/activity" />
} satisfies Story

export const PublicDesktop: Story = { ...publicSearch, name: '공개 검색 결과 PC 확정' }
export const PublicMobile: Story = {
  ...publicSearch,
  name: '공개 검색 결과 모바일 확정',
  globals: boardViewport(390)
}
export const OwnerDesktop: Story = { ...owner, name: '인증한 소유자 PC 확정' }
export const OwnerMobile: Story = {
  ...owner,
  name: '인증한 소유자 모바일 확정',
  globals: boardViewport(390)
}
