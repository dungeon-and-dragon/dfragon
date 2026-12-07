import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import oathUpgradeBars1202 from './OathUpgradeBars1202.html?raw'

const meta = {
  title: 'Boards/묵언의 진의 비중',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const OathUpgradeBars1202: Story = {
  name: '묵언의 진의 비중 확정',
  args: { html: oathUpgradeBars1202 }
}
