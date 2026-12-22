import type { CharacterSearchQuery } from '#entities/character'
import { TitleBox, TitleStat } from '#shared/ui/TitleBox'
import { characterSearchServerOptions } from '#shared/config/server-options'
import { CharacterSearchBox } from '#widgets/global-bar'
import { CharacterSearchResult } from './CharacterSearchResult'

export function CharacterSearchScreen({
  query
}: {
  query?: CharacterSearchQuery | undefined
}): React.JSX.Element {
  const server = characterSearchServerOptions.find(({ id }) => id === query?.serverId)
  const searchKey = query !== undefined ? `${query.serverId}/${query.characterName}` : 'empty'

  return (
    <div className="flex flex-col">
      <div className="mx-auto flex w-full max-w-[672px] flex-col">
        <TitleBox title="캐릭터 검색">
          {server != null && <TitleStat label="서버" value={server.label} numeric={false} />}
        </TitleBox>
        <div className="min-w-0 px-4 pt-4 pb-12">
          <CharacterSearchBox key={searchKey} size="large" initialQuery={query} />
        </div>
      </div>
      {query !== undefined && <CharacterSearchResult query={query} characterPage="detail" />}
    </div>
  )
}
