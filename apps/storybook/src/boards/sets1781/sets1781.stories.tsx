import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import setStats1781 from './SetStats1781.html?raw'
import setStats1781Ranking from './SetStats1781Ranking.html?raw'
import setStats1781Gear from './SetStats1781Gear.html?raw'

const meta = {
  title: 'Boards/세트 통계 #1781',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const SetStats1781: Story = {
  name: '세트 통계 (1~7)',
  args: { html: setStats1781 }
}

export const SetStats1781Ranking: Story = {
  name: '검색 화면 (1~9)',
  args: { html: setStats1781Ranking }
}

export const SetStats1781Gear: Story = {
  name: '검색 표와 상태 (10~15)',
  args: { html: setStats1781Gear }
}
