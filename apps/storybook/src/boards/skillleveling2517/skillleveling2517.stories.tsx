import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import skillLeveling2517 from './SkillLeveling2517.html?raw'
import skillLeveling2517States from './SkillLeveling2517States.html?raw'
import skillLeveling2517Phone from './SkillLeveling2517Phone.html?raw'
import skillLeveling2517PhoneSheet from './SkillLeveling2517PhoneSheet.html?raw'

const meta = {
  title: 'Boards/스킬 찍기 #2517',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1600)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const SkillLeveling2517: Story = {
  name: '스킬 찍기 (1~2) 확정',
  args: { html: skillLeveling2517 }
}

export const SkillLeveling2517States: Story = {
  name: '스킬 찍기 상태 (3~5) 확정',
  args: { html: skillLeveling2517States }
}

export const SkillLeveling2517Phone: Story = {
  name: '스킬 찍기 휴대폰 확정',
  args: { html: skillLeveling2517Phone },
  globals: boardViewport(390)
}

export const SkillLeveling2517PhoneSheet: Story = {
  name: '스킬 찍기 휴대폰 조작 확정',
  args: { html: skillLeveling2517PhoneSheet },
  globals: boardViewport(390)
}
