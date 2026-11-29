import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { ErrorPage } from './ErrorPage'

const meta = {
  title: 'Screens/메인',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const noop = (): void => undefined

export const 오류: Story = {
  render: () => (
    <StoryFrame>
      <StoryScreen>
        <ErrorPage error={new Error('캐릭터 정보를 불러오지 못했습니다.')} reset={noop} />
      </StoryScreen>
    </StoryFrame>
  )
}
