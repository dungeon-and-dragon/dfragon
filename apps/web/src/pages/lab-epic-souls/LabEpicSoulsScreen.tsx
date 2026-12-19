import { Button, RefreshIcon } from '@dfragon/ui'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdventureNameForm, useAdventureCharacters } from '#features/adventure-search'
import { StateMessage } from '#shared/ui/StateMessage'
import { LabTabs } from '#widgets/lab-tabs'
import { useEpicSoulRecoveries } from './api/useEpicSoulRecoveries'
import { EpicSoulTable } from './ui/EpicSoulTable'

const SKELETON_ROWS = 3

export function LabEpicSoulsScreen({
  initialAdventureName = null,
  onAdventureOpen
}: {
  initialAdventureName?: string | null
  onAdventureOpen?: (adventureName: string) => void
}): React.JSX.Element {
  const cache = useQueryClient()
  const [adventureName, setAdventureName] = useState(initialAdventureName)
  const result = useAdventureCharacters(adventureName)
  const characters = result?.status === 'success' ? result.value.characters : []
  const { recoveries, refreshDisabled, refreshing, refreshFailed, refreshResults, refetchResults } =
    useEpicSoulRecoveries(adventureName, characters)

  function openAdventure(next: string): void {
    if (next === adventureName) {
      cache.invalidateQueries({ queryKey: ['adventure', next, 'characters'] })
      refetchResults()
    }

    setAdventureName(next)
    onAdventureOpen?.(next)
  }

  return (
    <div className="flex flex-col">
      <LabTabs />
      <div className="section flex flex-wrap items-center gap-3 px-4">
        <AdventureNameForm
          initialName={initialAdventureName ?? ''}
          onAdventureOpen={openAdventure}
          className="max-sm:min-w-0 max-sm:flex-1"
        />
        {characters.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={refreshDisabled}
            onClick={refreshResults}
          >
            <RefreshIcon
              className={`size-icon-sm ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            {refreshing ? '새로고침 중' : '새로고침'}
          </Button>
        )}
      </div>
      {refreshFailed > 0 && (
        <StateMessage kind="error">{`${refreshFailed}명 새로고침 실패`}</StateMessage>
      )}
      {result?.status === 'loading' && (
        <div aria-busy="true" className="flex flex-col gap-2 p-4">
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <span key={index} className="skeleton h-[20px]" />
          ))}
        </div>
      )}
      {result?.status === 'error' && (
        <p className="p-4 text-fg-muted">모험단 캐릭터를 받지 못했습니다.</p>
      )}
      {result?.status === 'success' && characters.length === 0 && (
        <p className="p-4 text-fg-muted">모험단을 찾지 못했습니다.</p>
      )}
      {characters.length > 0 && (
        <EpicSoulTable key={adventureName} characters={characters} results={recoveries} />
      )}
    </div>
  )
}
