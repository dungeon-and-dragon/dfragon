import type { Meta, StoryObj } from '@storybook/react-vite'
import { AuctionCardPrice } from './AuctionCardPrice'

const meta = {
  title: 'Components/AuctionCardPrice',
  component: AuctionCardPrice
} satisfies Meta<typeof AuctionCardPrice>

export default meta

type Story = StoryObj<typeof meta>

export const 카드최저가: Story = {
  tags: ['ui-example-card-price'],
  args: { unitPrice: 19_300_000 }
}
export const 가격없음: Story = {
  tags: ['ui-example-missing-price'],
  args: { unitPrice: null }
}
