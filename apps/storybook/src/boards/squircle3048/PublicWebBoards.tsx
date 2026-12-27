import { useState } from 'react'
import {
  CHARACTER_SERVER_NAMES,
  characterImageUrl,
  type SearchedCharacter
} from '#entities/character'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { CharacterDetailScreen, type CharacterTab } from '#pages/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { CharacterSearchCards, CharacterSearchPanel } from '#pages/character-search'
import { CharacterSimulatorScreen } from '#pages/character-simulator'
import { ListBox } from '#shared/ui/ListBox'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { SquircleVariantCard, usePortalVariantSync, VariantToolbar } from './SquircleScope'
import {
  SCREEN_FILTER_ITEMS,
  type ScreenFilter,
  SIMULATOR_CURRENT_DISPLAY,
  type SquircleVariant,
  variantsForScreenFilter
} from './squircle-variants'

export const squircleDealerDetail = storyCharacterDetail('dealer')

export const squircleSearchCharacters: readonly SearchedCharacter[] = storyRankedCharacters(4).map(
  (character, index) => {
    const characterName = `캐릭터${index + 1}`
    const serverName = CHARACTER_SERVER_NAMES[character.serverId]
    const imageUrl = characterImageUrl(character)
    const adventureName = index % 2 === 0 ? '모험단1' : null
    const score = index === 2 ? null : character.score

    return {
      serverId: character.serverId,
      characterId: character.characterId,
      characterName,
      serverName,
      fame: character.fame,
      imageUrl,
      adventureName,
      jobName: character.jobName,
      jobGrowName: character.jobGrowName,
      score
    }
  }
)

function SimulatorPreview(): React.JSX.Element {
  const [tab, setTab] = useState<CharacterTab>('simulator')
  const { serverId, characterId } = squircleDealerDetail.character

  return (
    <StoryFrame path={`/c/${serverId}/${characterId}/simulator`}>
      <StoryScreen>
        <CharacterDetailScreen
          serverId={serverId}
          characterId={characterId}
          tab={tab}
          onTabChange={setTab}
          simulator={<CharacterSimulatorScreen serverId={serverId} characterId={characterId} />}
        />
      </StoryScreen>
    </StoryFrame>
  )
}

export function PublicWebSimulatorBoard({
  initialFilter = 'all'
}: {
  initialFilter?: ScreenFilter
}): React.JSX.Element {
  const [filter, setFilter] = useState<ScreenFilter>(initialFilter)
  const [hoveredVariant, setHoveredVariant] = useState<SquircleVariant | null>(null)
  const visibleVariants = variantsForScreenFilter(filter)
  const activePortalVariant = visibleVariants.length === 1 ? visibleVariants[0] : hoveredVariant

  usePortalVariantSync(activePortalVariant)

  return (
    <div className="squircle3048-board">
      <VariantToolbar
        title="공개 웹 시뮬레이터"
        ariaLabel="비교 대상"
        items={SCREEN_FILTER_ITEMS}
        value={filter}
        onValueChange={setFilter}
      />
      <div className="squircle3048-stack">
        {visibleVariants.map((variant) => {
          const displayOverride = variant.id === 'current' ? SIMULATOR_CURRENT_DISPLAY : undefined

          return (
            <SquircleVariantCard
              key={variant.id}
              variant={variant}
              bodyClassName="squircle3048-screen-body"
              displayOverride={displayOverride}
              onActivate={setHoveredVariant}
            >
              <SimulatorPreview />
            </SquircleVariantCard>
          )
        })}
      </div>
    </div>
  )
}

function SearchPreview(): React.JSX.Element {
  const query = { characterName: '캐릭터', serverId: 'all' }
  const results = (
    <div className="site-panel">
      <ListBox name={query.characterName}>
        <CharacterSearchCards
          result={{ status: 'success', value: squircleSearchCharacters }}
          characterPage="detail"
        />
      </ListBox>
    </div>
  )

  return (
    <StoryFrame path="/search">
      <StoryScreen>
        <CharacterSearchPanel query={query} results={results} />
      </StoryScreen>
    </StoryFrame>
  )
}

export function PublicWebSearchBoard({
  initialFilter = 'all'
}: {
  initialFilter?: ScreenFilter
}): React.JSX.Element {
  const [filter, setFilter] = useState<ScreenFilter>(initialFilter)
  const [hoveredVariant, setHoveredVariant] = useState<SquircleVariant | null>(null)
  const visibleVariants = variantsForScreenFilter(filter)
  const activePortalVariant = visibleVariants.length === 1 ? visibleVariants[0] : hoveredVariant

  usePortalVariantSync(activePortalVariant)

  return (
    <div className="squircle3048-board">
      <VariantToolbar
        title="공개 웹 캐릭터 검색"
        ariaLabel="비교 대상"
        items={SCREEN_FILTER_ITEMS}
        value={filter}
        onValueChange={setFilter}
      />
      <div className="squircle3048-stack">
        {visibleVariants.map((variant) => (
          <SquircleVariantCard
            key={variant.id}
            variant={variant}
            bodyClassName="squircle3048-screen-body"
            onActivate={setHoveredVariant}
          >
            <SearchPreview />
          </SquircleVariantCard>
        ))}
      </div>
    </div>
  )
}
