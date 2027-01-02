import { getRouteApi } from '@tanstack/react-router'
import { CharacterSimulatorScreen, CharacterSkillRatesScreen } from './CharacterSimulatorScreen'

const simulatorRoute = getRouteApi('/c/$serverId/$characterId/simulator')
const skillRatesRoute = getRouteApi('/c/$serverId/$characterId_/skill-rates')

// 값을 바꿀 때마다 기록을 쌓으면 뒤로 가기가 이전 화면 대신 직전 값으로 가므로 두 화면 모두 지금 기록을 바꾼다.
const SAVE_OPTIONS = { replace: true, resetScroll: false, ignoreBlocker: true } as const

export function CharacterSimulatorPage(): React.JSX.Element {
  const { serverId, characterId } = simulatorRoute.useParams()
  const savedChanges = simulatorRoute.useSearch({ select: (search) => search.changes })
  const navigate = simulatorRoute.useNavigate()

  async function saveChanges(changes: string | undefined): Promise<void> {
    await navigate({ search: { changes }, ...SAVE_OPTIONS })
  }

  return (
    <CharacterSimulatorScreen
      serverId={serverId}
      characterId={characterId}
      savedChanges={savedChanges}
      onChangesSave={saveChanges}
    />
  )
}

export function CharacterSkillRatesPage(): React.JSX.Element {
  const { serverId, characterId } = skillRatesRoute.useParams()
  const savedChanges = skillRatesRoute.useSearch({ select: (search) => search.changes })
  const navigate = skillRatesRoute.useNavigate()

  async function saveChanges(changes: string | undefined): Promise<void> {
    await navigate({ search: { changes }, ...SAVE_OPTIONS })
  }

  return (
    <CharacterSkillRatesScreen
      serverId={serverId}
      characterId={characterId}
      savedChanges={savedChanges}
      onChangesSave={saveChanges}
    />
  )
}
