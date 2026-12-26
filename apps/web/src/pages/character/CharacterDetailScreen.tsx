import type { ReactNode } from 'react'
import { StateMessage } from '#shared/ui/StateMessage'
import { useCharacterDetail } from '#entities/character-detail'
import { useViewedCharacter } from './hooks/useViewedCharacter'
import type { CharacterTab } from './character-tabs'
import { CharacterSummary, CharacterSummarySkeleton } from './CharacterSummary'
import { CharacterTabs, CharacterTabsSkeleton } from './CharacterTabs'

export function CharacterDetailScreen({
  serverId,
  characterId,
  tab,
  onTabChange,
  simulator
}: {
  serverId: string
  characterId: string
  tab: CharacterTab
  simulator?: ReactNode
  onTabChange: (tab: CharacterTab) => void
}): React.JSX.Element {
  const result = useCharacterDetail(serverId, characterId)
  useViewedCharacter(result.status === 'success' ? result.detail : null)
  switch (result.status) {
    case 'loading':
      return (
        <div aria-busy="true" className="site-panels">
          <CharacterSummarySkeleton />
          <CharacterTabsSkeleton />
        </div>
      )
    case 'error':
      return (
        <div className="section box-border flex min-h-[577px] items-center justify-center">
          <StateMessage kind="error">{result.message}</StateMessage>
        </div>
      )
    case 'success':
      return (
        <div className="site-panels">
          <CharacterSummary detail={result.detail} />
          <CharacterTabs
            tab={tab}
            detail={result.detail}
            onTabChange={onTabChange}
            simulator={simulator}
          />
        </div>
      )
  }
}
