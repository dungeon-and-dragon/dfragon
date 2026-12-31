import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { http, HttpResponse } from 'msw'
import { DungeonLifePage } from './DungeonLifePage'
import { dungeonLifeVisitorFixture } from './api/catalog.fixture'
import { DUNGEON_LIFE_CATALOG_PATH } from './useDungeonLife'

const catalogHandler = http.get(DUNGEON_LIFE_CATALOG_PATH, () =>
  HttpResponse.json(dungeonLifeVisitorFixture)
)

const meta = {
  component: DungeonLifePage,
  title: 'Screens/던전앤라이프',
  parameters: {
    layout: 'fullscreen',
    publicWebTheme: true,
    msw: [catalogHandler]
  },
  render: () => <StoryRoute path="/dungeon-life" />
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 옷: Story = {
  play: async ({ canvas }) => {
    await canvas.findByRole('tab', { name: '옷', selected: true })
  }
}

export const 재료: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: '재료' }))
    await canvas.findByRole('tab', { name: '재료', selected: true })
    await canvas.findByRole('button', { name: '빛나는 실' })
  }
}

export const 작물효율: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('tab', { name: '작물 효율' }))
    await canvas.findByRole('table', { name: '의뢰 손님 씰 주머니 교환' })
    await canvas.findByRole('table', { name: '작물 효율' })
  }
}

export const 파일없음: Story = {
  parameters: {
    msw: [http.get(DUNGEON_LIFE_CATALOG_PATH, () => new HttpResponse(null, { status: 404 }))]
  }
}

export const 잘못된파일: Story = {
  parameters: { msw: [http.get(DUNGEON_LIFE_CATALOG_PATH, () => HttpResponse.json({}))] }
}
