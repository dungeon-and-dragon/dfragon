import type { Meta, StoryObj } from '@storybook/react-vite'
import type { RequestHandler } from 'msw'
import type { CharacterDetailView } from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { skillRatesHandlers } from './api/skill-rates.handlers'
import { CharacterSkillRatesScreen } from './CharacterSkillRatesScreen'

const meta = {
  title: 'Screens/스킬 퍼쿨',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

function screenStory(handlers: (detail: CharacterDetailView) => RequestHandler[]): Story {
  const detail = storyCharacterDetail('dealer')
  const { serverId, characterId } = detail.character

  return {
    parameters: { msw: handlers(detail) },
    render: () => (
      <StoryFrame>
        <StoryScreen>
          <CharacterSkillRatesScreen serverId={serverId} characterId={characterId} />
        </StoryScreen>
      </StoryFrame>
    )
  }
}

export const 표: Story = screenStory(skillRatesHandlers.table)

export const 휴대폰: Story = {
  ...screenStory(skillRatesHandlers.table),
  globals: { viewport: { value: 'phone', isRotated: false } }
}

export const 표없는전직: Story = screenStory(skillRatesHandlers.unsupported)

export const 실패: Story = screenStory(skillRatesHandlers.failed)

export const 받는중: Story = screenStory(skillRatesHandlers.loading)
