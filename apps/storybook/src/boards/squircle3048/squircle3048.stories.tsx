import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { characterImageUrl } from '#entities/character'
import { characterDetailHandlers } from '#pages/character/api/character.handlers'
import { characterSearchHandlers } from '#pages/character-search/api/character-search.handlers'
import { simulatorStoryHandlers } from '#pages/character-simulator/api/simulation.handlers'
import { previewCharacter } from '#pages/multisearch/api/card-preview.fixture'
import { boardParameters, boardViewport } from '../board-viewport'
import { ComponentMatrixBoard } from './ComponentMatrixBoard'
import { OpsComparisonBoard } from './OpsBoards'
import {
  PublicWebSearchBoard,
  PublicWebSimulatorBoard,
  squircleDealerDetail,
  squircleSearchCharacters
} from './PublicWebBoards'

const desktopViewport = boardViewport(1440)
const mobileViewport = boardViewport(390)

const dealerPortraitHandler = http.get(
  characterImageUrl(squircleDealerDetail.character).split('?')[0],
  () => {
    if (previewCharacter.image !== undefined) {
      return fetch(previewCharacter.image)
    }

    return new HttpResponse(null, { status: 404 })
  }
)

const simulatorHandlers = [
  ...characterDetailHandlers(squircleDealerDetail),
  ...simulatorStoryHandlers.calculated(squircleDealerDetail),
  dealerPortraitHandler
]

const searchHandlers = characterSearchHandlers(squircleSearchCharacters)

const meta = {
  id: 'boards-squircle3048',
  title: 'Boards/스쿼클 디자인 시스템 #3048',
  tags: ['ui-reusable'],
  parameters: boardParameters,
  globals: desktopViewport
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 공용컴포넌트: Story = {
  name: '공용 컴포넌트',
  render: () => <ComponentMatrixBoard />
}

export const 공용컴포넌트모바일: Story = {
  name: '공용 컴포넌트 모바일',
  globals: mobileViewport,
  render: () => <ComponentMatrixBoard />
}

export const 공개웹시뮬레이터: Story = {
  name: '공개 웹 시뮬레이터',
  parameters: { publicWebTheme: true, msw: simulatorHandlers },
  globals: { ...desktopViewport, colorMode: 'light' },
  render: () => <PublicWebSimulatorBoard />
}

export const 공개웹시뮬레이터모바일: Story = {
  name: '공개 웹 시뮬레이터 모바일',
  parameters: { publicWebTheme: true, msw: simulatorHandlers },
  globals: { ...mobileViewport, colorMode: 'light' },
  render: () => <PublicWebSimulatorBoard />
}

export const 공개웹캐릭터검색: Story = {
  name: '공개 웹 캐릭터 검색',
  parameters: { publicWebTheme: true, msw: searchHandlers },
  globals: { ...desktopViewport, colorMode: 'light' },
  render: () => <PublicWebSearchBoard />
}

export const 공개웹캐릭터검색모바일: Story = {
  name: '공개 웹 캐릭터 검색 모바일',
  parameters: { publicWebTheme: true, msw: searchHandlers },
  globals: { ...mobileViewport, colorMode: 'light' },
  render: () => <PublicWebSearchBoard />
}

export const 운영화면: Story = {
  name: '운영 화면',
  render: () => <OpsComparisonBoard page="ops" title="운영 화면" />
}

export const 운영화면모바일: Story = {
  name: '운영 화면 모바일',
  globals: mobileViewport,
  render: () => <OpsComparisonBoard page="ops" title="운영 화면" />
}

export const 운영실험실후보: Story = {
  name: '운영 실험실 후보',
  render: () => <OpsComparisonBoard page="lab-candidates" title="운영 실험실 후보" />
}

export const 운영실험실후보모바일: Story = {
  name: '운영 실험실 후보 모바일',
  globals: mobileViewport,
  render: () => <OpsComparisonBoard page="lab-candidates" title="운영 실험실 후보" />
}
