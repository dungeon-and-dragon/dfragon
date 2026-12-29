import type { Meta, StoryObj } from '@storybook/react-vite'
import { boardParameters, boardViewport } from '../board-viewport'
import { HeaderEnhancementsBoard } from './HeaderEnhancementsBoard'
import { boardHandlers } from './headerEnhancements.fixture'

const meta = {
  id: 'boards-header-enhancements-20261229',
  title: 'Boards/캐릭터 요약 안개 융화 버프 강화',
  tags: ['ui-reusable'],
  component: HeaderEnhancementsBoard,
  parameters: { ...boardParameters, publicWebTheme: true, msw: boardHandlers }
} satisfies Meta<typeof HeaderEnhancementsBoard>

export default meta

type Story = StoryObj<typeof meta>
const desktop = boardViewport(1440)
const mobile = boardViewport(390)

export const DealerPC: Story = {
  name: '딜러 PC 확정',
  globals: desktop,
  args: { role: 'dealer' }
}

export const BufferPC: Story = {
  name: '버퍼 PC 확정',
  globals: desktop,
  args: { role: 'buffer' }
}

export const DealerMobile: Story = {
  name: '딜러 모바일 확정',
  globals: mobile,
  args: { role: 'dealer' }
}

export const BufferMobile: Story = {
  name: '버퍼 모바일 확정',
  globals: mobile,
  args: { role: 'buffer' }
}
