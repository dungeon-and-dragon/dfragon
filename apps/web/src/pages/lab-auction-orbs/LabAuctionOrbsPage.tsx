import { useState } from 'react'
import { VerifiedAdventureGate } from '#widgets/verified-adventure'
import type { OrbSelection } from './auction-orbs'
import { LabAuctionOrbsScreen } from './LabAuctionOrbsScreen'

export function LabAuctionOrbsPage(): React.JSX.Element {
  const [selection, selectOrb] = useState<OrbSelection | null>(null)

  return (
    <VerifiedAdventureGate raiseSearch>
      {(adventure) => (
        <LabAuctionOrbsScreen {...adventure} selection={selection} onSelect={selectOrb} />
      )}
    </VerifiedAdventureGate>
  )
}
