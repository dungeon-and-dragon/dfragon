import { StateMessage } from '#shared/ui/StateMessage'
import {
  type CharacterPage,
  type CharacterSearchQuery,
  isSearchableCharacterName,
  type SearchedCharacter
} from '#entities/character'
import { CharacterTable, type CharacterTableRow, SkeletonRow } from '#widgets/character-table'
import { ListBox } from '#shared/ui/ListBox'
import { useSearchedCharacters } from './api/useSearchedCharacters'

const LOADING_ROWS = 5
const NO_AFFILIATIONS = [] as const

export function CharacterSearchResult({
  query,
  characterPage
}: {
  query: CharacterSearchQuery
  characterPage: CharacterPage
}): React.JSX.Element {
  return (
    <div className="site-panel">
      {isSearchableCharacterName(query.characterName) ? (
        <SearchedCharacterList query={query} characterPage={characterPage} />
      ) : (
        <ListBox name={query.characterName}>
          <StateMessage kind="empty">검색할 수 없는 이름입니다.</StateMessage>
        </ListBox>
      )}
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
  const name = query.characterName

  switch (result.status) {
    case 'loading':
      return (
        <ListBox name={name}>
          <div aria-busy="true">
            <CharacterTable
              rows={[]}
              ranked={false}
              scorePlacement="column"
              affiliations={NO_AFFILIATIONS}
              adventureBesideName
              trailing={Array.from({ length: LOADING_ROWS }, (_, index) => (
                <SkeletonRow
                  key={index}
                  ranked={false}
                  scorePlacement="column"
                  affiliations={NO_AFFILIATIONS}
                />
              ))}
            />
          </div>
        </ListBox>
      )
    case 'error':
      return (
        <ListBox name={name}>
          <StateMessage kind="error">{result.message}</StateMessage>
        </ListBox>
      )
    case 'success':
      if (result.value.length === 0) {
        return (
          <ListBox name={name}>
            <StateMessage kind="empty">캐릭터를 찾지 못했습니다.</StateMessage>
          </ListBox>
        )
      }

      return (
        <ListBox name={name}>
          <CharacterTable
            rows={result.value.map(tableRow)}
            ranked={false}
            scorePlacement="column"
            affiliations={NO_AFFILIATIONS}
            adventureBesideName
            characterPage={characterPage}
          />
        </ListBox>
      )
  }
}

function tableRow(candidate: SearchedCharacter): CharacterTableRow {
  return { ...candidate, level: null, guildId: null, guildName: null, role: null }
}
