import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { soulPricesHandlers } from './api/soul-prices.handlers'
import { SoulPricesPage } from './SoulPricesPage'

const meta = {
  title: 'Screens/소울 결정 가격',
  parameters: { layout: 'fullscreen' },
  render: () => (
    <StoryFrame path="/soul-prices">
      <StoryScreen>
        <SoulPricesPage />
      </StoryScreen>
    </StoryFrame>
  )
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 가격: Story = {
  parameters: { msw: [soulPricesHandlers.prices] },
  play: async ({ canvas }) => {
    await canvas.findByRole('columnheader', { name: '1개당 가격' })
    await canvas.findByRole('columnheader', { name: '헬 1판당 가격 (49개)' })
    await canvas.findByRole('row', { name: '레전더리 소울 결정 41,000 1,367 66,967' })
  }
}

export const 받는중: Story = {
  parameters: { msw: [soulPricesHandlers.loading] },
  play: async ({ canvas }) => {
    await canvas.findByRole('table', { busy: true })
  }
}

export const 가격없음: Story = {
  parameters: { msw: [soulPricesHandlers.unavailable] },
  play: async ({ canvas }) => {
    await canvas.findByRole('row', { name: '태초 소울 결정 - - -' })
  }
}

export const 오류: Story = { parameters: { msw: [soulPricesHandlers.failure] } }
