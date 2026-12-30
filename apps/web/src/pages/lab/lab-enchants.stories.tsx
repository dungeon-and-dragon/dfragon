import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import { labItemsHandlers } from './api/lab-items.handlers'
import { LabEnchantsPage } from './LabEnchantsPage'

const meta = {
  title: 'Screens/실험실 마법부여',
  parameters: { layout: 'fullscreen', publicWebTheme: true }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function Screen(): React.JSX.Element {
  return (
    <StoryFrame>
      <StoryScreen>
        <LabEnchantsPage />
      </StoryScreen>
    </StoryFrame>
  )
}

export const 마법부여: Story = {
  parameters: {
    msw: [
      labItemsHandlers.items,
      labItemsHandlers.currencyIcon,
      labItemsHandlers.itemIcon,
      itemDetailHandlers.detail
    ]
  },
  render: () => <Screen />
}

export const 리스트: Story = {
  ...마법부여,
  play: async ({ canvas, userEvent }) => {
    await canvas.findByRole('region', { name: '장비 마법부여' })
    await userEvent.click(canvas.getByRole('button', { name: '리스트' }))
    await canvas.findByRole('columnheader', { name: '카드' })
  }
}

export const 받는중: Story = {
  parameters: { msw: [labItemsHandlers.loading] },
  render: () => <Screen />
}

export const 받지못함: Story = {
  parameters: { msw: [labItemsHandlers.failure] },
  render: () => <Screen />
}

export const 비었을때: Story = {
  parameters: { msw: [labItemsHandlers.empty] },
  render: () => <Screen />
}
