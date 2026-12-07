import type { Meta, StoryObj } from '@storybook/react-vite'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import frame2Screen from './Frame2Screen.html?raw'
import frame2Ops from './Frame2Ops.html?raw'
import table3 from './Table3.html?raw'
import table3Narrow from './Table3Narrow.html?raw'
import display4 from './Display4.html?raw'
import state5 from './State5.html?raw'
import designSystemMain from './DesignSystemMain.html?raw'
import checkbox6 from './Checkbox6.html?raw'

const meta = {
  title: 'Boards/디자인 시스템',
  component: Board,
  parameters: boardParameters,
  globals: boardViewport(1440)
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const Frame2Screen: Story = {
  name: '틀, 웹 화면',
  args: { html: frame2Screen }
}

export const Frame2Ops: Story = {
  name: '틀, 운영 화면',
  args: { html: frame2Ops }
}

export const Table3: Story = {
  name: '표, 기본과 줄바꿈',
  args: { html: table3 }
}

export const Table3Narrow: Story = {
  name: '표, 좁은 폭',
  args: { html: table3Narrow },
  globals: boardViewport(390)
}

export const Display4: Story = {
  name: '표시 컴포넌트',
  args: { html: display4 }
}

export const State5: Story = {
  name: '상태와 피드백',
  args: { html: state5 }
}

export const DesignSystemMain: Story = {
  name: '메인, 저장소 CSS',
  args: { html: designSystemMain }
}

export const Checkbox6: Story = {
  name: '입력, Checkbox',
  args: { html: checkbox6 },
  globals: boardViewport(720)
}
