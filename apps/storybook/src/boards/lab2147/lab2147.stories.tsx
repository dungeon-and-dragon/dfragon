import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import labEpicSouls2147 from './LabEpicSouls2147.html?raw'

const meta = {
  title: 'Boards/실험실 에픽 소울 #2147',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const LabEpicSouls2147: Story = {
  name: '실험실 에픽 소울 (1~4)',
  args: { html: labEpicSouls2147 }
}
