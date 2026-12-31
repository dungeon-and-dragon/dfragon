import type { Meta, StoryObj } from '@storybook/react-vite'
import { raiseSlotTarget, searchAmplifyCharacter } from '#testing/story-support/amplify-settings'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { AmplifyPage } from './AmplifyPage'
import { amplifyHandlers as handlers } from './api/prices.handlers'

const meta = {
  title: 'Screens/강화, 증폭 기댓값 계산기',
  parameters: {
    layout: 'fullscreen',
    publicWebTheme: true,
    msw: [handlers.prices, handlers.search, handlers.detail, handlers.simulation, handlers.portrait]
  },
  args: { path: '/amplify' },
  render: ({ path }) => (
    <StoryFrame path={path}>
      <StoryScreen>
        <AmplifyPage />
      </StoryScreen>
    </StoryFrame>
  )
} satisfies Meta<{ path: string }>
export default meta
type Story = StoryObj<typeof meta>

async function waitForResult(ready: () => boolean, message: string) {
  const deadline = performance.now() + 3000
  while (performance.now() < deadline) {
    if (ready()) {
      return
    }

    await new Promise<void>((resolve) => setTimeout(resolve, 50))
  }

  throw new Error(message)
}

export const Amplify: Story = { name: '증폭', tags: ['ui-example-character-picker-trigger'] }
export const MobileSettings: Story = {
  name: '모바일 증폭 설정',
  globals: { viewport: { value: 'web390', isRotated: false } },
  play: async ({ canvas, userEvent }) => {
    if (window.matchMedia('(width < 768px)').matches) {
      await userEvent.click(await canvas.findByRole('button', { name: '증폭 설정' }))
    }
  }
}
export const Reinforce: Story = { name: '강화', args: { path: '/amplify?kind=reinforce' } }
export const Armor: Story = {
  name: '강화 방어구',
  args: { path: '/amplify?kind=reinforce&slot=other:10:12' }
}
export const Character: Story = {
  name: '내 캐릭터',
  tags: ['ui-example-selected-character'],
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터1')
    await context.canvas.findByRole('heading', { name: '12부위 합산' })
  }
}
export const Mixed: Story = {
  name: '무기 강화와 방어구 증폭',
  parameters: {
    msw: [
      handlers.prices,
      handlers.dealerSearch,
      handlers.dealerDetail,
      handlers.simulation,
      handlers.portrait
    ]
  },
  play: async (context) => {
    await searchAmplifyCharacter(context, '캐릭터1')
    await context.canvas.findByRole('button', { name: '해제' })
    await raiseSlotTarget(context, '무기', 1)
    await context.canvas.findByText('+898')
  }
}

export const Namesakes: Story = {
  name: '동명이인',
  tags: ['ui-example-character-picker-results'],
  parameters: {
    msw: [
      handlers.prices,
      handlers.namesakes,
      handlers.detail,
      handlers.namesakeDetail,
      handlers.simulation,
      handlers.portrait
    ]
  },
  play: async (context) => {
    const dialog = await searchAmplifyCharacter(context, '캐릭터1')
    await waitForResult(
      () => dialog.querySelectorAll('li button').length === 2,
      '동명이인 검색 결과를 찾지 못했습니다.'
    )
  }
}
export const Loading: Story = { name: '시세 로딩', parameters: { msw: [handlers.loading] } }
export const Missing: Story = { name: '매물 없음', parameters: { msw: [handlers.missing] } }
export const Failure: Story = { name: '시세 조회 실패', parameters: { msw: [handlers.failure] } }

export const CharacterFailure: Story = {
  name: '조회 실패',
  parameters: { msw: [handlers.prices, handlers.search, handlers.detailFailure] },
  play: async (context) => {
    const dialog = await searchAmplifyCharacter(context, '캐릭터1')
    await waitForResult(
      () => dialog.querySelector('[role="alert"]')?.textContent === '캐릭터를 불러오지 못했어요',
      '캐릭터 조회 오류를 찾지 못했습니다.'
    )
  }
}
export const Empty: Story = {
  name: '검색 결과 없음',
  play: async (context) => {
    const dialog = await searchAmplifyCharacter(context, '캐릭터2')
    await waitForResult(
      () => dialog.textContent?.includes('검색 결과가 없어요') === true,
      '검색 결과가 없을 때의 안내를 찾지 못했습니다.'
    )
  }
}
