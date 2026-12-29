import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import {
  STATUS_REMAKE_SCENARIOS,
  StatusRemakeBoard,
  type StatusRemakeScenario
} from './StatusRemakeBoard'

const gradeHandler = todayGradeHandlers.grade(13)
const sessionHandler = http.get('/api/auth/session', () => HttpResponse.json({ account: null }))
const portraitHandler = http.get(
  'https://img-api.neople.co.kr/df/servers/:serverId/characters/:characterId',
  async () => {
    const url = new URL('./boards/adventure2978/01.png', window.location.href)
    const image = await fetch(url)

    return HttpResponse.arrayBuffer(await image.arrayBuffer(), {
      headers: { 'Content-Type': 'image/png' }
    })
  }
)

const meta = {
  id: 'boards-status-remake-20261229',
  title: 'Boards/스탯 탭 리뉴얼',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [gradeHandler, sessionHandler, portraitHandler]
  },
  render: (args) => <StatusRemakeBoard scenario={args.scenario} />
} satisfies Meta<{ scenario: StatusRemakeScenario }>

export default meta

type Story = StoryObj<typeof meta>

const desktop = boardViewport(1440)
const mobile = boardViewport(390)

export const DealerPhysicalPercent: Story = {
  name: '딜러 물리 퍼센트 PC 확정',
  globals: desktop,
  args: { scenario: STATUS_REMAKE_SCENARIOS.dealerPhysicalPercent }
}

export const DealerPhysicalFixed: Story = {
  name: '딜러 물리 고정 PC 확정',
  globals: desktop,
  args: { scenario: STATUS_REMAKE_SCENARIOS.dealerPhysicalFixed }
}

export const DealerConversion: Story = {
  name: '딜러 컨버전 PC 확정',
  globals: desktop,
  args: { scenario: STATUS_REMAKE_SCENARIOS.dealerConversion }
}

export const BufferMaleCrusader: Story = {
  name: '버퍼 남 크루세이더 PC 확정',
  globals: desktop,
  args: { scenario: STATUS_REMAKE_SCENARIOS.bufferMaleCrusader }
}

export const BufferMuse: Story = {
  name: '버퍼 뮤즈 PC 확정',
  globals: desktop,
  args: { scenario: STATUS_REMAKE_SCENARIOS.bufferMuse }
}

export const DealerMobile: Story = {
  name: '딜러 모바일 확정',
  globals: mobile,
  args: { scenario: STATUS_REMAKE_SCENARIOS.dealerPhysicalPercent }
}

export const BufferMobile: Story = {
  name: '버퍼 모바일 확정',
  globals: mobile,
  args: { scenario: STATUS_REMAKE_SCENARIOS.bufferMaleCrusader }
}
