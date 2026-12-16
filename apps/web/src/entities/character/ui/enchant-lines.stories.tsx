import type { Meta, StoryObj } from '@storybook/react-vite'
import { enchantLabelsForDisplay } from '#entities/character/lib/character-equipment'
import { EnchantLines } from './EnchantLines'

const meta = {
  title: 'Components/EnchantLines',
  component: EnchantLines
} satisfies Meta<typeof EnchantLines>

export default meta

type Story = StoryObj<typeof meta>

export const 딜러: Story = {
  args: {
    options: enchantLabelsForDisplay(
      [
        { name: '최종 데미지 증가', value: '3%' },
        { name: '모든 속성 강화', value: 15 },
        { name: '공격력', value: 10 },
        { name: '올스탯', value: 40 }
      ],
      null,
      'dealer'
    )
  }
}

export const 버퍼: Story = {
  tags: ['ui-example-buffer-enchants'],
  args: {
    options: enchantLabelsForDisplay(
      [
        { name: '올스탯', value: 120 },
        { name: '크리티컬', value: '7%' }
      ],
      3,
      'buffer'
    )
  }
}
