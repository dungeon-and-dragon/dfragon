import type { Meta, StoryObj } from '@storybook/react-vite'
import { ItemIcon } from './ItemIcon'

const meta = {
  title: 'Components/ItemIcon',
  component: ItemIcon
} satisfies Meta<typeof ItemIcon>

export default meta

type Story = StoryObj<typeof meta>

export const 이미지없음: Story = {
  tags: ['ui-example-missing-icon'],
  args: { itemId: null, rarity: 'epic' }
}
