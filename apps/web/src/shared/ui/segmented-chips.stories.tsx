import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { SegmentedChips } from './SegmentedChips'

const TIERS = [
  { value: 'end', label: '종결' },
  { value: 'near-end', label: '준종결' },
  { value: 'alt', label: '배럭' }
] as const

type Tier = (typeof TIERS)[number]['value']

function Preview({ initial }: { initial: Tier | null }): React.JSX.Element {
  const [value, setValue] = useState<Tier | null>(initial)

  return <SegmentedChips aria-label="등급" items={TIERS} value={value} onValueChange={setValue} />
}

const meta = {
  title: 'Patterns/칩 묶음',
  parameters: { layout: 'padded' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 고름: Story = {
  render: () => <Preview initial="end" />
}

export const 고르지않음: Story = {
  render: () => <Preview initial={null} />
}
