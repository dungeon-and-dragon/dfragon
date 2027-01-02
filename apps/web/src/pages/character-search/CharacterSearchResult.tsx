import { Link, Navigate } from '@tanstack/react-router'
import {
  CHARACTER_PAGE_PATHS,
  type CharacterPage,
  type CharacterSearchQuery,
  displayJobName,
  isSearchableCharacterName,
  type SearchedCharacter
} from '#entities/character'
import { characterNameMatches } from '#features/character-search'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import { ListBox } from '#shared/ui/ListBox'
import { StateMessage } from '#shared/ui/StateMessage'
import { CharacterCardContent } from '#widgets/character-table'
import { useSearchedCharacters } from './api/useSearchedCharacters'
import './search-cards.css'

const LOADING_CARDS = 10
const SCORE_LABELS = { buff: '버프 점수', equipment: '장비 점수' } as const

export function CharacterSearchResult({
  query,
  characterPage
}: {
  query: CharacterSearchQuery
  characterPage: CharacterPage
}): React.JSX.Element {
  return (
    <div className="site-panel">
      <ListBox name={query.characterName}>
        {isSearchableCharacterName(query.characterName) ? (
          <SearchedCharacterList query={query} characterPage={characterPage} />
        ) : (
          <StateMessage kind="empty">검색할 수 없는 이름입니다.</StateMessage>
        )}
      </ListBox>
    </div>
  )
}

function SearchedCharacterList({
  query,
  characterPage
}: {
  query: CharacterSearchQuery
  characterPage: CharacterPage
}): React.JSX.Element {
  const result = useSearchedCharacters(query)
  if (characterPage === 'simulator' && result.status === 'success') {
    const matches = characterNameMatches(result.value, query.characterName)
    if (matches.status === 'single') {
      const { serverId, characterId } = matches.character

      return (
        <Navigate to={CHARACTER_PAGE_PATHS.simulator} params={{ serverId, characterId }} replace />
      )
    }
  }

  return <CharacterSearchCards result={result} characterPage={characterPage} />
}

export function CharacterSearchCards({
  characterPage,
  result
}: {
  characterPage: CharacterPage
  result: LoadedResult<readonly SearchedCharacter[]>
}): React.JSX.Element {
  if (result.status === 'error') {
    return <StateMessage kind="error">{result.message}</StateMessage>
  }

  if (result.status === 'success' && result.value.length === 0) {
    return <StateMessage kind="empty">캐릭터를 찾지 못했습니다.</StateMessage>
  }

  return (
    <div aria-busy={result.status === 'loading' || undefined}>
      <ul className="search-card-grid">
        {result.status === 'loading'
          ? Array.from({ length: LOADING_CARDS }, (_, index) => (
              <li key={index} aria-hidden="true">
                <SearchCardSkeleton />
              </li>
            ))
          : result.value.map((character) => (
              <li key={`${character.serverId}/${character.characterId}`}>
                <SearchCharacterCard character={character} characterPage={characterPage} />
              </li>
            ))}
      </ul>
    </div>
  )
}

function SearchCharacterCard({
  character,
  characterPage
}: {
  character: SearchedCharacter
  characterPage: CharacterPage
}): React.JSX.Element {
  const { serverId, characterId, score } = character

  return (
    <Link
      to={CHARACTER_PAGE_PATHS[characterPage]}
      params={{ serverId, characterId }}
      className="character-card focus-ring"
    >
      <CharacterCardContent
        character={character}
        job={displayJobName(character)}
        scoreLabel={score !== null ? SCORE_LABELS[score.calculator] : '점수'}
      />
    </Link>
  )
}

function SearchCardSkeleton(): React.JSX.Element {
  return (
    <div className="character-card search-card-skeleton">
      <div className="character-card-art">
        <div className="skeleton search-card-skeleton-figure" />
      </div>
      <div className="character-card-identity justify-items-center">
        <div className="skeleton search-card-skeleton-name" />
        <div className="character-card-meta">
          <div className="skeleton search-card-skeleton-badge" />
          <div className="skeleton search-card-skeleton-job" />
        </div>
      </div>
      <div className="character-card-metrics search-card-skeleton-metrics">
        <div className="search-card-skeleton-metric">
          <div className="skeleton search-card-skeleton-label" />
          <div className="skeleton search-card-skeleton-value" />
        </div>
        <div className="search-card-skeleton-metric">
          <div className="skeleton search-card-skeleton-label" />
          <div className="skeleton search-card-skeleton-value" />
        </div>
      </div>
    </div>
  )
}
