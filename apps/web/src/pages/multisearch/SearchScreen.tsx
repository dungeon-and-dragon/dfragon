import type { ReactNode } from 'react'
import { useIsPartyMode, useIsRaidMode } from '#features/capture-search'
import { PartyPage } from './PartyPage'
import { RaidPage } from './RaidPage'

export function SearchScreen({
  captureSource,
  emptyStage
}: {
  captureSource: ReactNode
  emptyStage?: ReactNode
}): React.JSX.Element {
  const isPartyMode = useIsPartyMode()
  const isRaidMode = useIsRaidMode()

  return (
    <div className="flex shrink-0 flex-col has-[.multisearch-empty-stage]:flex-1 has-[table]:pb-1">
      {isPartyMode && <PartyPage captureSource={captureSource} emptyStage={emptyStage} />}
      {isRaidMode && <RaidPage captureSource={captureSource} emptyStage={emptyStage} />}
    </div>
  )
}
