import { VerifiedAdventureGate } from '#widgets/verified-adventure'
import { LabEpicSoulsScreen } from './LabEpicSoulsScreen'

export function LabEpicSoulsPage(): React.JSX.Element {
  return (
    <VerifiedAdventureGate>
      {(adventure) => <LabEpicSoulsScreen {...adventure} />}
    </VerifiedAdventureGate>
  )
}
