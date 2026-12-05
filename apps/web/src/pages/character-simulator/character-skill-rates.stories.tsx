import type { Meta, StoryObj } from '@storybook/react-vite'
import type { RequestHandler } from 'msw'
import type { CharacterDetailView } from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { skillRatesHandlers } from './api/skill-rates.handlers'
import { CharacterSkillRatesScreen } from './CharacterSimulatorScreen'
import { NO_CHANGES } from './model/simulator-draft'
import { encodeChanges } from './model/simulator-share'

const meta = {
  title: 'Screens/스킬 퍼쿨',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

// 착용 무기를 레거시 태초 낫으로 바꾼 값이다.
const WEAPON_CHANGED = encodeChanges({
  ...NO_CHANGES,
  equipment: {
    WEAPON: {
      reinforce: 10,
      amplified: false,
      enchantId: null,
      potency: null,
      release: null,
      variantId: '413aebce4d4cc7c7346aa6e32e27a6dd',
      tune: 0
    }
  }
})

function screenStory(
  handlers: (detail: CharacterDetailView) => RequestHandler[],
  savedChanges?: string
): Story {
  const detail = storyCharacterDetail('dealer')
  const { serverId, characterId } = detail.character

  return {
    parameters: { msw: handlers(detail) },
    render: () => (
      <StoryFrame>
        <StoryScreen>
          <CharacterSkillRatesScreen
            serverId={serverId}
            characterId={characterId}
            savedChanges={savedChanges}
          />
        </StoryScreen>
      </StoryFrame>
    )
  }
}

export const 표: Story = screenStory(skillRatesHandlers.table)

export const 장비바꿈: Story = screenStory(skillRatesHandlers.table, WEAPON_CHANGED)

export const 휴대폰: Story = {
  ...screenStory(skillRatesHandlers.table, WEAPON_CHANGED),
  globals: { viewport: { value: 'phone', isRotated: false } }
}

export const 표없는전직: Story = screenStory(skillRatesHandlers.unsupported)

export const 실패: Story = screenStory(skillRatesHandlers.failed)

export const 받는중: Story = screenStory(skillRatesHandlers.loading)
