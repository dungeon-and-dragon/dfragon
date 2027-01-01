import type { Meta, StoryObj } from '@storybook/react-vite'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { SimulatorBoard } from './SimulatorBoard'
import type { Scene } from './simulator.fixture'

const meta = {
  id: 'boards-simulator3525',
  title: 'Boards/장비 시뮬레이터',
  tags: ['ui-reusable'],
  parameters: { ...boardParameters, publicWebTheme: true },
  render: ({ scene }) => (
    <StorySearchFrame path="/c/cain/story-dealer/simulator">
      <SimulatorBoard key={scene} scene={scene} />
    </StorySearchFrame>
  )
} satisfies Meta<{ scene: Scene }>
export default meta

type Story = StoryObj<typeof meta>

function board(width: 1280 | 1440 | 375, scene: Scene): Story {
  const lower = scene === 'exchange' || scene === 'emptyOath'
  const parameters =
    scene === 'save' ? { msw: [adventureHandlers.member, adventureHandlers.single] } : {}

  return {
    args: { scene },
    globals: boardViewport(width),
    parameters,
    play: async ({ canvas }) => {
      if (lower) {
        const section = await canvas.findByRole('region', { name: '서약' })
        section.scrollIntoView({ block: 'start', behavior: 'instant' })
      } else {
        window.scrollTo(0, 0)
      }
    }
  }
}

export const Dealer1280: Story = { ...board(1280, 'dealer'), name: 'PC 1280 딜러 초기 확정' }
export const Changed1280: Story = { ...board(1280, 'changed'), name: 'PC 1280 딜러 변경 후 확정' }
export const Bulk1280: Story = {
  ...board(1280, 'bulk'),
  name: 'PC 1280 방어구 일괄 증폭과 되돌리기 확정'
}
export const Exchange1280: Story = {
  ...board(1280, 'exchange'),
  name: 'PC 1280 서약 3태초 교환 확정'
}
export const Save1280: Story = { ...board(1280, 'save'), name: 'PC 1280 프리셋 저장 확정' }
export const Guest1280: Story = {
  ...board(1280, 'guest'),
  name: 'PC 1280 비로그인 프리셋 저장 확정'
}
export const Compare1280: Story = { ...board(1280, 'compare'), name: 'PC 1280 프리셋 비교 확정' }
export const Buffer1280: Story = { ...board(1280, 'buffer'), name: 'PC 1280 버퍼 확정' }
export const EmptyOath1280: Story = { ...board(1280, 'emptyOath'), name: 'PC 1280 빈 서약 확정' }
export const EmptyWeapon1280: Story = {
  ...board(1280, 'emptyWeapon'),
  name: 'PC 1280 빈 무기 확정'
}
export const Loading1280: Story = { ...board(1280, 'loading'), name: 'PC 1280 계산 중 확정' }
export const Error1280: Story = { ...board(1280, 'error'), name: 'PC 1280 계산 실패 확정' }

export const Dealer1440: Story = { ...board(1440, 'dealer'), name: 'PC 1440 딜러 초기 확정' }
export const Changed1440: Story = { ...board(1440, 'changed'), name: 'PC 1440 딜러 변경 후 확정' }
export const Bulk1440: Story = {
  ...board(1440, 'bulk'),
  name: 'PC 1440 방어구 일괄 증폭과 되돌리기 확정'
}
export const Exchange1440: Story = {
  ...board(1440, 'exchange'),
  name: 'PC 1440 서약 3태초 교환 확정'
}
export const Save1440: Story = { ...board(1440, 'save'), name: 'PC 1440 프리셋 저장 확정' }
export const Guest1440: Story = {
  ...board(1440, 'guest'),
  name: 'PC 1440 비로그인 프리셋 저장 확정'
}
export const Compare1440: Story = { ...board(1440, 'compare'), name: 'PC 1440 프리셋 비교 확정' }
export const Buffer1440: Story = { ...board(1440, 'buffer'), name: 'PC 1440 버퍼 확정' }
export const EmptyOath1440: Story = { ...board(1440, 'emptyOath'), name: 'PC 1440 빈 서약 확정' }
export const EmptyWeapon1440: Story = {
  ...board(1440, 'emptyWeapon'),
  name: 'PC 1440 빈 무기 확정'
}
export const Loading1440: Story = { ...board(1440, 'loading'), name: 'PC 1440 계산 중 확정' }
export const Error1440: Story = { ...board(1440, 'error'), name: 'PC 1440 계산 실패 확정' }

export const Dealer375: Story = { ...board(375, 'dealer'), name: '모바일 375 딜러 초기 확정' }
export const Changed375: Story = { ...board(375, 'changed'), name: '모바일 375 딜러 변경 후 확정' }
export const Bulk375: Story = {
  ...board(375, 'bulk'),
  name: '모바일 375 방어구 일괄 증폭과 되돌리기 확정'
}
export const Exchange375: Story = {
  ...board(375, 'exchange'),
  name: '모바일 375 서약 3태초 교환 확정'
}
export const Save375: Story = { ...board(375, 'save'), name: '모바일 375 프리셋 저장 확정' }
export const Guest375: Story = {
  ...board(375, 'guest'),
  name: '모바일 375 비로그인 프리셋 저장 확정'
}
export const Compare375: Story = { ...board(375, 'compare'), name: '모바일 375 프리셋 비교 확정' }
export const Buffer375: Story = { ...board(375, 'buffer'), name: '모바일 375 버퍼 확정' }
export const EmptyOath375: Story = { ...board(375, 'emptyOath'), name: '모바일 375 빈 서약 확정' }
export const EmptyWeapon375: Story = {
  ...board(375, 'emptyWeapon'),
  name: '모바일 375 빈 무기 확정'
}
export const Loading375: Story = { ...board(375, 'loading'), name: '모바일 375 계산 중 확정' }
export const Error375: Story = { ...board(375, 'error'), name: '모바일 375 계산 실패 확정' }
export const Enhance375: Story = {
  ...board(375, 'enhance'),
  name: '모바일 375 강화, 증폭 빠른 편집 확정'
}
export const Tune375: Story = { ...board(375, 'tune'), name: '모바일 375 조율 빠른 편집 확정' }
export const Avatar375: Story = { ...board(375, 'avatar'), name: '모바일 375 아바타, 스위칭 확정' }
