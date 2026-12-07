import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import labEnchants2043 from './LabEnchants2043.html?raw'

const meta = {
  title: 'Boards/실험실 마법부여 #2043',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const LabEnchants2043: Story = {
  name: '실험실 마법부여 (1~4)',
  args: { html: labEnchants2043 }
}
