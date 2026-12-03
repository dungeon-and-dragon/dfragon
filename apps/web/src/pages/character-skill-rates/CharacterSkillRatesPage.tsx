import { getRouteApi } from '@tanstack/react-router'
import { CharacterSkillRatesScreen } from './CharacterSkillRatesScreen'

const route = getRouteApi('/c/$serverId/$characterId_/skill-rates')

export function CharacterSkillRatesPage(): React.JSX.Element {
  const { serverId, characterId } = route.useParams()

  return <CharacterSkillRatesScreen serverId={serverId} characterId={characterId} />
}
