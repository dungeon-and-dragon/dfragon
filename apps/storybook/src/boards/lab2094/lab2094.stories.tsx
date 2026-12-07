import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import labCandidates2094 from './LabCandidates2094.html?raw'

const meta = {
  title: 'Boards/실험실 후보 #2094',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const LabCandidates2094: Story = {
  name: '실험실 후보 패널 (1~5)',
  args: { html: labCandidates2094 }
}
