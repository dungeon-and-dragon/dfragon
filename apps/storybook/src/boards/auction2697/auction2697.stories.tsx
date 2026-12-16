import type { Meta, StoryObj } from '@storybook/react-vite'
import { renderToStaticMarkup } from 'react-dom/server'
import { ValueWithDelta } from '#shared/ui/ValueWithDelta'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import auction from './Auction.html?raw'
import manage from './Manage.html?raw'

const examples = [
  {
    fame: { baseline: 136_647, simulated: 136_658 },
    score: { baseline: 1_388_832, simulated: 1_392_932 }
  },
  {
    fame: { baseline: 136_610, simulated: 136_621 },
    score: { baseline: 1_388_219, simulated: 1_396_419 }
  },
  {
    fame: { baseline: 136_573, simulated: 136_794 },
    score: { baseline: 1_387_606, simulated: 1_409_306 }
  }
]

function metric(values: { baseline: number; simulated: number }) {
  return renderToStaticMarkup(<ValueWithDelta {...values} display="baseline" variant="table" />)
}

const comparison = examples.reduce((html, { fame, score }, index) => {
  const row = index + 1

  return html
    .replaceAll(`{{fame${row}}}`, metric(fame))
    .replaceAll(`{{score${row}}}`, metric(score))
}, auction)

const desktopViewport = boardViewport(1440)
const mobileViewport = boardViewport(390)

const meta = {
  title: 'Boards/경매 보주 #2697',
  component: Board,
  parameters: boardParameters,
  globals: desktopViewport
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const Adventure: Story = {
  name: '이전 모험단 비교 확정',
  args: { html: comparison }
}

export const Mobile: Story = {
  name: '이전 모험단 비교 모바일 확정',
  globals: mobileViewport,
  args: { html: comparison }
}

export const Management: Story = {
  name: '경매 보주 관리 확정',
  args: { html: manage }
}
