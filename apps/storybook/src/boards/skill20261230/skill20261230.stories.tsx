import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { characterImageUrl } from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { characterDetailHandlers } from '#pages/character/api/character.handlers'
import { CharacterStoryScreen } from '#testing/story-support/CharacterStoryScreen'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { boardParameters, boardViewport } from '../board-viewport'

const detail = storyCharacterDetail('dealer')
const portrait = new URL(characterImageUrl(detail.character))

const meta = {
  id: 'boards-skill-20261230',
  title: 'Boards/스킬 트리 복사와 다운로드',
  tags: ['ui-reusable'],
  parameters: {
    ...boardParameters,
    publicWebTheme: true,
    msw: [
      ...characterDetailHandlers(detail),
      http.get(`${portrait.origin}${portrait.pathname}`, async () => {
        const image = await fetch(new URL('./boards/adventure2978/01.png', window.location.href))

        return HttpResponse.arrayBuffer(await image.arrayBuffer(), {
          headers: { 'Content-Type': 'image/png' }
        })
      })
    ]
  },
  render: () => (
    <StoryFrame>
      <StoryScreen>
        <CharacterStoryScreen initialTab="skill" character={detail.character} />
      </StoryScreen>
    </StoryFrame>
  )
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const Mobile: Story = {
  name: '모바일 확정',
  globals: boardViewport(390)
}

export const Desktop: Story = {
  name: 'PC 확정',
  globals: boardViewport(1440)
}
