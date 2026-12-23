import type { ReactNode } from 'react'
import { OwnedAdventureAccess } from '#pages/weekly'

const fixture = {
  accountId: '1',
  adventureId: '31',
  adventureName: '모험단1',
  onError() {}
}

export function TestOwnedAdventure({ children }: { children: ReactNode }): React.JSX.Element {
  return <OwnedAdventureAccess value={fixture}>{children}</OwnedAdventureAccess>
}
