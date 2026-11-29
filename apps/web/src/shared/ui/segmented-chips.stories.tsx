import { ChipGroup, ToggleChipGroup } from '@dfragon/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { SegmentedChips } from './SegmentedChips'

const TIERS = [
  { value: 'end', label: '종결' },
  { value: 'near-end', label: '준종결' },
  { value: 'alt', label: '배럭' }
] as const

type Tier = (typeof TIERS)[number]['value']

function TogglePreview({ initial }: { initial: Tier | null }): React.JSX.Element {
  const [value, setValue] = useState<Tier | null>(initial)

  return (
    <SegmentedChips>
      <ToggleChipGroup aria-label="등급" items={TIERS} value={value} onValueChange={setValue} />
    </SegmentedChips>
  )
}

function RequiredPreview(): React.JSX.Element {
  const [value, setValue] = useState<Tier>('end')

  return (
    <SegmentedChips>
      <ChipGroup aria-label="등급" items={TIERS} value={value} onValueChange={setValue} />
    </SegmentedChips>
  )
}

const meta = {
  title: 'Patterns/칩 묶음',
  parameters: { layout: 'padded' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 고름: Story = {
  render: () => <TogglePreview initial="end" />
}

export const 고르지않음: Story = {
  render: () => <TogglePreview initial={null} />
}

export const 늘하나고름: Story = {
  render: () => <RequiredPreview />
}
