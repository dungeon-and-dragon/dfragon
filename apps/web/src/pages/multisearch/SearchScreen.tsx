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
    <div className="shrink-0 pb-1">
      <div className="flex flex-col">
        {isPartyMode && <PartyPage captureSource={captureSource} emptyStage={emptyStage} />}
        {isRaidMode && <RaidPage captureSource={captureSource} emptyStage={emptyStage} />}
      </div>
    </div>
  )
}
