import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import equipPatch2354 from './EquipPatch2354.html?raw'

const meta = {
  title: 'Boards/패치 전후 장비 #2354',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const EquipPatch2354: Story = {
  name: '패치 전후 장비 채택률 확정',
  args: { html: equipPatch2354 }
}
