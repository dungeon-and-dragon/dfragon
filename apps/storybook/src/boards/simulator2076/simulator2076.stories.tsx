import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import simulatorEnchants2076 from './SimulatorEnchants2076.html?raw'

const meta = {
  title: 'Boards/시뮬레이터 마법부여 #2076',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1320)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const SimulatorEnchants2076: Story = {
  name: '시뮬레이터 마법부여 선택지',
  args: { html: simulatorEnchants2076 }
}
