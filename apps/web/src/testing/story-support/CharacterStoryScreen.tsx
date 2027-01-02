import { useState } from 'react'
import type { CharacterIdentity } from '#entities/character'
import { CharacterDetailScreen, type CharacterTab } from '#pages/character'
import { CharacterSimulatorScreen } from '#pages/character-simulator'

export function CharacterStoryScreen({
  character,
  initialTab
}: {
  character: CharacterIdentity
  initialTab: CharacterTab
}): React.JSX.Element {
  const [tab, setTab] = useState(initialTab)
  const { serverId, characterId } = character

  return (
    <CharacterDetailScreen
      serverId={serverId}
      characterId={characterId}
      tab={tab}
      onTabChange={setTab}
      simulator={<CharacterSimulatorScreen serverId={serverId} characterId={characterId} />}
    />
  )
}
