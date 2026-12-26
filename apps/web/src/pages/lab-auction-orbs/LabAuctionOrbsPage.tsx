import { VerifiedAdventureGate } from '#widgets/verified-adventure'
import { LabAuctionOrbsScreen } from './LabAuctionOrbsScreen'

export function LabAuctionOrbsPage(): React.JSX.Element {
  return (
    <VerifiedAdventureGate>
      {(adventure) => <LabAuctionOrbsScreen {...adventure} />}
    </VerifiedAdventureGate>
  )
}
