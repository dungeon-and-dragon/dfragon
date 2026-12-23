import type { Meta, StoryObj } from '@storybook/react-vite'
import { boardParameters, boardViewport } from '../board-viewport'
import { CommonTableBoard } from './CommonTableBoard'
import { TanStackBoard } from './TanStackBoard'

const meta = {
  id: 'boards-tanstack',
  title: 'Boards/TanStack Table',
  component: TanStackBoard,
  tags: ['ui-reusable'],
  parameters: { ...boardParameters, publicWebTheme: true },
  globals: { colorMode: 'light' }
} satisfies Meta<typeof TanStackBoard>

export default meta

type Story = StoryObj<typeof meta>

export const Playground: Story = { name: '모험단 캐릭터' }

export const Mobile: Story = {
  name: '모험단 캐릭터 모바일',
  globals: { ...boardViewport(390), colorMode: 'light' }
}

export const CommonApi: Story = {
  name: '공통 표 API',
  render: () => <CommonTableBoard />
}
