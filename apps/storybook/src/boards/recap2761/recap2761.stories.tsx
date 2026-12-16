import type { Meta, StoryObj } from '@storybook/react-vite'
import { boardParameters, boardViewport } from '../board-viewport'
import { RecapEntryScreen, RecapFailureScreen, RecapProgressScreen } from './EntryScreens'
import { Scene2Pilot } from './Scene2Pilot'
import { Scene7Epilogue } from './Scene7Epilogue'
import { recapBackfillFixture, recapFailureFixture, recapFixture } from './recap2761.fixture'

const recapViewportOptions = {
  ...boardParameters.viewport.options,
  recap916: {
    name: 'Recap 9:16 (375×667)',
    styles: { width: '375px', height: '667px' },
    type: 'mobile'
  },
  recap920: {
    name: 'Recap 9:20 (375×833)',
    styles: { width: '375px', height: '833px' },
    type: 'mobile'
  }
}

const viewport916 = { viewport: { value: 'recap916', isRotated: false } }
const viewport920 = { viewport: { value: 'recap920', isRotated: false } }
const viewportDesktop = boardViewport(1440)

// meta globals에 뷰포트를 고정하지 않아 툴바 프리셋 전환이 막히지 않는다.
const meta = {
  title: 'Boards/시즌 Recap #2761',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    viewport: { options: recapViewportOptions }
  }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const Entry: Story = {
  name: '진입 확정',
  render: () => <RecapEntryScreen />
}

export const Progress: Story = {
  name: '진행률 확정',
  render: () => <RecapProgressScreen recap={recapBackfillFixture} />
}

export const Failure: Story = {
  name: '수집 실패 확정',
  render: () => <RecapFailureScreen recap={recapFailureFixture} />
}

export const Scene2Before: Story = {
  name: '2장면 진입 확정',
  render: () => <Scene2Pilot phase="before" recap={recapFixture} />
}

export const Scene2Record: Story = {
  name: '2장면 기록 확정',
  render: () => <Scene2Pilot phase="record" recap={recapFixture} />
}

export const Scene2Pause: Story = {
  name: '2장면 정적 확정',
  render: () => <Scene2Pilot phase="pause" recap={recapFixture} />
}

export const Scene2After: Story = {
  name: '2장면 추모 확정',
  render: () => <Scene2Pilot phase="after" recap={recapFixture} />
}

export const Scene2Ratio916: Story = {
  name: '2장면 9:16 확정',
  globals: viewport916,
  render: () => <Scene2Pilot phase="record" recap={recapFixture} heightMode="ratio-9-16" />
}

export const Scene2Ratio920: Story = {
  name: '2장면 9:20 확정',
  globals: viewport920,
  render: () => <Scene2Pilot phase="record" recap={recapFixture} heightMode="ratio-9-20" />
}

export const Scene2Desktop: Story = {
  name: '2장면 PC 확정',
  globals: viewportDesktop,
  render: () => <Scene2Pilot phase="record" recap={recapFixture} />
}

export const BrightBackgroundContrast: Story = {
  name: '고명도 배경 대비 확정',
  render: () => <Scene2Pilot phase="bright-contrast" recap={recapFixture} />
}

export const Scene7EpilogueStory: Story = {
  name: '7장면 에필로그 확정',
  render: () => <Scene7Epilogue recap={recapFixture} />
}

export const Scene7SummaryCard: Story = {
  name: '7장면 결산 카드 확정',
  render: () => <Scene7Epilogue recap={recapFixture} initialHideAdventureName cardOnly />
}

export const Scene7Desktop: Story = {
  name: '7장면 PC 확정',
  globals: viewportDesktop,
  render: () => <Scene7Epilogue recap={recapFixture} />
}
