import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import clearSankey2172 from './ClearSankey2172.html?raw'

const meta = {
  title: 'Boards/클리어 주간 이동 #2172',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const ClearSankey2172: Story = {
  name: '클리어 상세 주간 이동 (1~2)',
  args: { html: clearSankey2172 }
}
