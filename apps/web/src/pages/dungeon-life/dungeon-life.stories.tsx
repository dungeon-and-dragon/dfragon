import type { Meta, StoryObj } from '@storybook/react-vite'
import { http, HttpResponse } from 'msw'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { DungeonLifePage } from './DungeonLifePage'
import { dungeonLifeFixture } from './api/catalog.fixture'
import { DUNGEON_LIFE_CATALOG_PATH } from './useDungeonLife'

const meta = {
  title: 'Screens/던전앤라이프',
  parameters: {
    layout: 'fullscreen',
    publicWebTheme: true,
    msw: [http.get(DUNGEON_LIFE_CATALOG_PATH, () => HttpResponse.json(dungeonLifeFixture))]
  },
  render: () => (
    <StoryFrame path="/dungeon-life">
      <StoryScreen>
        <DungeonLifePage />
      </StoryScreen>
    </StoryFrame>
  )
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 작물효율: Story = {}

export const 파일없음: Story = {
  parameters: {
    msw: [http.get(DUNGEON_LIFE_CATALOG_PATH, () => new HttpResponse(null, { status: 404 }))]
  }
}

export const 잘못된파일: Story = {
  parameters: { msw: [http.get(DUNGEON_LIFE_CATALOG_PATH, () => HttpResponse.json({}))] }
}
