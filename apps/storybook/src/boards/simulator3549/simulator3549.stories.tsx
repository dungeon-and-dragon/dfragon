import type { Meta, StoryObj } from '@storybook/react-vite'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { boardParameters, boardViewport } from '../board-viewport'
import { SimulatorBoard3549 } from './SimulatorBoard3549'
import type { Scene } from './simulator3549.fixture'

const meta = {
  id: 'boards-simulator3549',
  title: 'Boards/장비 시뮬레이터 개선',
  tags: ['ui-reusable'],
  parameters: { ...boardParameters, publicWebTheme: true },
  render: ({ scene }) => (
    <StorySearchFrame path="/c/cain/story-dealer/simulator">
      <SimulatorBoard3549 key={scene} scene={scene} />
    </StorySearchFrame>
  )
} satisfies Meta<{ scene: Scene }>

export default meta

type Story = StoryObj<typeof meta>

function board(width: 1440 | 1280 | 375, scene: Scene): Story {
  const scrollLower = scene === 'oath' || scene === 'buffer'

  return {
    args: { scene },
    globals: boardViewport(width),
    play: async ({ canvas }) => {
      if (scrollLower && width >= 1280) {
        const heading = await canvas.findByRole('heading', {
          name: scene === 'oath' ? '서약' : '아바타, 엠블렘'
        })
        heading.scrollIntoView({ block: 'start', behavior: 'instant' })
      } else {
        window.scrollTo(0, 0)
      }
    }
  }
}

export const Dealer1440: Story = { ...board(1440, 'dealer'), name: 'PC 1440 딜러 기본 확정' }
export const Weapon1440: Story = { ...board(1440, 'weapon'), name: 'PC 1440 무기 선택 확정' }
export const Digacy1440: Story = { ...board(1440, 'digacy'), name: 'PC 1440 디거시 개방률 확정' }
export const Enchant1440: Story = { ...board(1440, 'enchant'), name: 'PC 1440 마법부여 선택 확정' }
export const Oath1440: Story = { ...board(1440, 'oath'), name: 'PC 1440 서약과 진의 확정' }
export const Buffer1440: Story = {
  ...board(1440, 'buffer'),
  name: 'PC 1440 버퍼 아바타와 엠블렘 확정'
}
export const Buff1440: Story = { ...board(1440, 'buff'), name: 'PC 1440 버프 강화와 스위칭 확정' }
export const Compare1440: Story = { ...board(1440, 'compare'), name: 'PC 1440 프리셋 비교 확정' }

export const Dealer1280: Story = { ...board(1280, 'dealer'), name: 'PC 1280 딜러 기본 확정' }
export const Buffer1280: Story = {
  ...board(1280, 'buffer'),
  name: 'PC 1280 버퍼 아바타와 엠블렘 확정'
}

export const Dealer375: Story = { ...board(375, 'dealer'), name: '모바일 375 딜러 기본 확정' }
export const Weapon375: Story = { ...board(375, 'weapon'), name: '모바일 375 무기 선택 확정' }
export const Oath375: Story = { ...board(375, 'oath'), name: '모바일 375 서약과 진의 확정' }
export const Buffer375: Story = {
  ...board(375, 'buffer'),
  name: '모바일 375 버퍼 아바타와 엠블렘 확정'
}
export const Buff375: Story = { ...board(375, 'buff'), name: '모바일 375 버프 강화와 스위칭 확정' }
export const Compare375: Story = { ...board(375, 'compare'), name: '모바일 375 프리셋 비교 확정' }
