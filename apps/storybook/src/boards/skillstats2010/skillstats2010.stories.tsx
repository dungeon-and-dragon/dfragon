import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import skillStats2010 from './SkillStats2010.html?raw'

const meta = {
  title: 'Boards/스킬창 통계 #2010',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const SkillStats2010: Story = {
  name: '스킬창 통계 확정 (1~5)',
  args: { html: skillStats2010 }
}
