import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import itemCounts1202 from './ItemCounts1202.html?raw'

const meta = {
  title: 'Boards/획득 갯수',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(720)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const ItemCounts1202: Story = {
  name: '하루 상세 획득 갯수',
  args: { html: itemCounts1202 }
}
