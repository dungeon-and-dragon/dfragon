import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { BUFF_REMAKE_SCENARIOS, BuffRemakeBoard, type BuffRemakeScenario } from './BuffRemakeBoard'

const gradeHandler = todayGradeHandlers.grade(13)
const sessionHandler = http.get('/api/auth/session', () => HttpResponse.json({ account: null }))

const meta = {
  id: 'boards-buff-remake-20261229',
  title: 'Boards/버프 강화 리메이크',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [gradeHandler, sessionHandler]
  },
  render: (args) => (
    <BuffRemakeBoard scenario={args.scenario} defaultPopoverOpen={args.defaultPopoverOpen} />
  )
} satisfies Meta<{ scenario: BuffRemakeScenario; defaultPopoverOpen?: boolean }>

export default meta

type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(390)

export const DealerNextMix: Story = {
  name: '딜러 다음 시즌 혼합 PC 확정',
  globals: desktop,
  args: { scenario: BUFF_REMAKE_SCENARIOS.dealerNextMix }
}

export const DealerNextMixPopup: Story = {
  name: '딜러 12부위 팝업 PC 확정',
  globals: desktop,
  args: { scenario: BUFF_REMAKE_SCENARIOS.dealerNextMix, defaultPopoverOpen: true }
}

export const DealerUniqueFull: Story = {
  name: '딜러 유니크 졸업 PC 확정',
  globals: desktop,
  args: { scenario: BUFF_REMAKE_SCENARIOS.dealerUniqueFull }
}

export const DealerIncomplete: Story = {
  name: '딜러 미완성 PC 확정',
  globals: desktop,
  args: { scenario: BUFF_REMAKE_SCENARIOS.dealerIncomplete }
}

export const Buffer: Story = {
  name: '버퍼 PC 확정',
  globals: desktop,
  args: { scenario: BUFF_REMAKE_SCENARIOS.buffer }
}

export const DealerNextMixMobile: Story = {
  name: '딜러 다음 시즌 혼합 모바일 확정',
  globals: mobile,
  args: { scenario: BUFF_REMAKE_SCENARIOS.dealerNextMix }
}

export const DealerNextMixPopupMobile: Story = {
  name: '딜러 12부위 팝업 모바일 확정',
  globals: mobile,
  args: { scenario: BUFF_REMAKE_SCENARIOS.dealerNextMix, defaultPopoverOpen: true }
}

export const DealerIncompleteMobile: Story = {
  name: '딜러 미완성 모바일 확정',
  globals: mobile,
  args: { scenario: BUFF_REMAKE_SCENARIOS.dealerIncomplete }
}

export const BufferMobile: Story = {
  name: '버퍼 모바일 확정',
  globals: mobile,
  args: { scenario: BUFF_REMAKE_SCENARIOS.buffer }
}
