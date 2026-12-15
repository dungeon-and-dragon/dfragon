import type { Meta, StoryObj } from '@storybook/react-vite'
import michaela from '#shared/assets/season-raid-backgrounds/season-11.webp'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import skillBossDamage from './SkillBossDamage.html?raw'
import summonDamage from './SummonDamage.html?raw'

const desktopViewport = boardViewport(1440)
const html = skillBossDamage.replace('{{michaela}}', michaela)

const meta = {
  title: 'Boards/스킬 보스 데미지',
  component: Board,
  parameters: boardParameters,
  globals: desktopViewport,
  args: { html }
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const Desktop: Story = { name: '보스 데미지 확정' }

const phoneViewport = boardViewport(390)

export const Phone: Story = {
  name: '보스 데미지 휴대폰 확정',
  globals: phoneViewport
}

const summonArgs = { html: summonDamage.replace('{{michaela}}', michaela) }

export const Summon: Story = {
  name: '소환사 자동 공격과 사용 스킬',
  args: summonArgs
}

export const SummonPhone: Story = {
  name: '소환사 자동 공격과 사용 스킬 휴대폰',
  args: summonArgs,
  globals: phoneViewport
}
