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

export const 가격: Story = { parameters: { msw: [soulPricesHandlers.prices] } }
export const 받는중: Story = { parameters: { msw: [soulPricesHandlers.loading] } }
export const 가격없음: Story = { parameters: { msw: [soulPricesHandlers.unavailable] } }
export const 오류: Story = { parameters: { msw: [soulPricesHandlers.failure] } }
