import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import skillRates2296 from './SkillRates2296.html?raw'
import skillRates2296Color from './SkillRates2296Color.html?raw'
import skillRates2296Narrow from './SkillRates2296Narrow.html?raw'
import skillRates2296States from './SkillRates2296States.html?raw'
import skillRates2296Entry from './SkillRates2296Entry.html?raw'

const meta = {
  title: 'Boards/스킬 퍼쿨 #2296',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const SkillRates2296: Story = {
  name: '스킬 퍼쿨 색 없음',
  args: { html: skillRates2296 }
}

export const SkillRates2296Color: Story = {
  name: '스킬 퍼쿨 색 있음',
  args: { html: skillRates2296Color }
}

export const SkillRates2296Narrow: Story = {
  name: '스킬 퍼쿨 휴대폰',
  args: { html: skillRates2296Narrow },
  globals: boardViewport(390)
}

export const SkillRates2296States: Story = {
  name: '스킬 퍼쿨 정렬과 상태',
  args: { html: skillRates2296States }
}

export const SkillRates2296Entry: Story = {
  name: '스킬 퍼쿨 진입 링크',
  args: { html: skillRates2296Entry }
}
