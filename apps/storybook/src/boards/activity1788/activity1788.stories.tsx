import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import adventureActivity1788 from './AdventureActivity1788.html?raw'

const meta = {
  title: 'Boards/모험단 시즌 활동 #1788',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const AdventureActivity1788: Story = {
  name: '모험단 시즌 활동 장비와 서약',
  args: { html: adventureActivity1788 }
}
