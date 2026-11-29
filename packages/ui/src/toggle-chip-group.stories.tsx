import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { ToggleChipGroup } from './toggle-chip-group'

const TIERS = [
  { value: 'end', label: '종결' },
  { value: 'near-end', label: '준종결' },
  { value: 'alt', label: '배럭' }
]

const meta = {
  title: 'Components/ToggleChipGroup',
  component: ToggleChipGroup,
  args: {
    items: TIERS,
    value: 'end',
    size: 'sm',
    'aria-label': '등급',
    onValueChange: () => {}
  },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md'] }
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value)

    return <ToggleChipGroup {...args} value={value} onValueChange={setValue} />
  }
} satisfies Meta<typeof ToggleChipGroup>

export default meta

type Story = StoryObj<typeof meta>

export const Playground: Story = {}

export const 고르지않음: Story = {
  args: { value: null }
}
