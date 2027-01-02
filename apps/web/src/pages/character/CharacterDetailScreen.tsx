import { useNavigate } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { SimulatorSlotsContext, useScrolledPast } from '#widgets/character-page-header'
import type { CharacterIdentity } from '#entities/character'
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
  simulator,
  onCharacterChange
}: {
  serverId: string
  characterId: string
  tab: CharacterTab
  simulator?: ReactNode
  onTabChange: (tab: CharacterTab) => void
  onCharacterChange?: (character: CharacterIdentity) => void
}): React.JSX.Element {
  const result = useCharacterDetail(serverId, characterId)
  const navigate = useNavigate()
  const [stats, setStats] = useState<HTMLElement | null>(null)
  const [actions, setActions] = useState<HTMLElement | null>(null)
  const [watchSummary, scrolled] = useScrolledPast()
  const simulating = tab === 'simulator'
  useViewedCharacter(result.status === 'success' ? result.detail : null)

  async function navigateToCharacter(character: CharacterIdentity): Promise<void> {
    await navigate({
      to: '/c/$serverId/$characterId',
      params: character,
      search: { tab: 'equipment' }
    })
  }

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
          <CharacterSummary
            detail={result.detail}
            watch={simulating ? watchSummary : undefined}
            simulatorStats={simulating ? <div className="contents" ref={setStats} /> : null}
            onCharacterChange={onCharacterChange ?? navigateToCharacter}
          />
          <CharacterTabs
            tab={tab}
            detail={result.detail}
            onTabChange={onTabChange}
            simulatorActions={simulating ? <div ref={setActions} className="shrink-0" /> : null}
            simulator={
              simulating && (
                <SimulatorSlotsContext value={{ stats, actions, scrolled }}>
                  {simulator}
                </SimulatorSlotsContext>
              )
            }
          />
        </div>
      )
  }
}
