import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import skillPatch2290 from './SkillPatch2290.html?raw'

const meta = {
  title: 'Boards/패치 전후 스킬 #2290',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const SkillPatch2290: Story = {
  name: '패치 전후 스킬 채택률 확정',
  args: { html: skillPatch2290 }
}
