import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import touch1919Skill from './Touch1919Skill.html?raw'
import touch1919SkillSide from './Touch1919SkillSide.html?raw'
import touch1919Item from './Touch1919Item.html?raw'
import touch1919Heatmap from './Touch1919Heatmap.html?raw'
import touch1919Chart from './Touch1919Chart.html?raw'
import touch1919Closed from './Touch1919Closed.html?raw'

const meta = {
  title: 'Boards/터치 Tooltip #1919',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(375)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const Touch1919Skill: Story = {
  name: '스킬 아이콘 탭',
  args: { html: touch1919Skill }
}

export const Touch1919SkillSide: Story = {
  name: '스킬 설명 340px',
  args: { html: touch1919SkillSide }
}

export const Touch1919Item: Story = {
  name: '아이템 280px',
  args: { html: touch1919Item }
}

export const Touch1919Heatmap: Story = {
  name: '히트맵 칸',
  args: { html: touch1919Heatmap }
}

export const Touch1919Chart: Story = {
  name: '차트 값',
  args: { html: touch1919Chart }
}

export const Touch1919Closed: Story = {
  name: '바깥 탭 닫힘',
  args: { html: touch1919Closed }
}
