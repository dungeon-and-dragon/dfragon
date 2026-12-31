import type { Meta, StoryObj } from '@storybook/react-vite'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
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
    <StorySearchFrame path="/">
      <ErrorPage error={new Error('캐릭터 정보를 불러오지 못했습니다.')} reset={noop} />
    </StorySearchFrame>
  )
}
