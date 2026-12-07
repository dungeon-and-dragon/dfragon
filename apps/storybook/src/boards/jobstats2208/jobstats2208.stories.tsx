import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import jobStats2208 from './JobStats2208.html?raw'

const meta = {
  title: 'Boards/직업 통계 #2208',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const JobStats2208: Story = {
  name: '직업 통계 확정',
  args: { html: jobStats2208 }
}
