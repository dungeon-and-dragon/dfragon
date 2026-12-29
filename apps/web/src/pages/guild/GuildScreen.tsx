import { numberFormatter } from '@dfragon/lib/number-format'
import type { Guild } from '#entities/adventure-guild'
import type { StoredCharacter } from '#entities/ranking'
import { CharacterListBox } from './components/CharacterListBox'
import { TitleBox, TitleStat } from '#shared/ui/TitleBox'
import { useGuild } from './api/useGuild'
import type { LoadedResult } from '#shared/lib/useLoadedResult'

const DEFAULT_TITLE = '길드'
const integer = numberFormatter()

export function GuildScreen({ guildId }: { guildId: string }): React.JSX.Element {
  const result = useGuild(guildId)
  const members: LoadedResult<readonly StoredCharacter[]> =
    result.status === 'success' ? { status: 'success', value: result.value.members } : result

  return (
    <div className="flex flex-col">
      <TitleBox title={guildTitle(result)}>
        {result.status === 'success' && (
          <TitleStat label="길드원" value={integer.format(result.value.memberCount)} />
        )}
      </TitleBox>
      <CharacterListBox name="길드원" result={members} affiliation="adventure" paged />
    </div>
  )
}

function guildTitle(result: LoadedResult<Guild>): string {
  if (result.status !== 'success') {
    return DEFAULT_TITLE
  }

  if (result.value.guildName == null) {
    return DEFAULT_TITLE
  }

  return result.value.guildName
}
