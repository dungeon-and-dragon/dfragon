import type { Meta, StoryObj } from '@storybook/react-vite'
import { boardParameters, boardViewport } from '../board-viewport'
import { Epilogue, RecapEntry, Temple } from './SeasonRecap'

const meta = {
  title: 'Boards/시즌 Recap #2761',
  parameters: {
    ...boardParameters,
    viewport: {
      options: {
        board1440: boardParameters.viewport.options.board1440,
        recap916: {
          name: '375 × 667',
          styles: { width: '375px', height: '667px' },
          type: 'mobile'
        },
        recap920: { name: '375 × 833', styles: { width: '375px', height: '833px' }, type: 'mobile' }
      }
    }
  },
  globals: boardViewport(1440)
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const Entry: Story = {
  name: '진입',
  tags: ['ui-reusable'],
  render: () => <RecapEntry key="entry" initialState="entry" />
}

export const Loading: Story = {
  name: '수집 진행률',
  tags: ['ui-reusable'],
  render: () => <RecapEntry key="loading" initialState="loading" />
}

export const Failed: Story = {
  name: '수집 실패',
  tags: ['ui-reusable'],
  render: () => <RecapEntry key="failed" initialState="failed" />
}

export const TempleArrival: Story = {
  name: '죽음의 여신전',
  tags: ['ui-static'],
  render: () => <Temple beat="arrival" />
}

export const TempleRecords: Story = {
  name: '최초 태초 무기',
  tags: ['ui-static'],
  render: () => <Temple beat="records" />
}

export const TemplePause: Story = {
  name: '정적',
  tags: ['ui-static'],
  render: () => <Temple beat="pause" />
}

export const TempleAftermath: Story = {
  name: '추모',
  tags: ['ui-static'],
  render: () => <Temple beat="aftermath" />
}

export const Constellation: Story = {
  name: '별자리',
  tags: ['ui-static'],
  render: () => <Epilogue showCard={false} />
}

export const Summary: Story = {
  name: '결산 카드',
  tags: ['ui-reusable'],
  render: () => <Epilogue showCard />
}
