import { RecapFrame } from './RecapFrame'
import { RecapPlayback } from './RecapPlayback'
import { RecapProgressScreen } from './RecapProgressScreen'
import { useAdventureRecap } from './api/useAdventureRecap'

export function RecapPage({ adventureName }: { adventureName: string }): React.JSX.Element {
  const { state, retry } = useAdventureRecap(adventureName)
  const recap = 'recap' in state ? state.recap : undefined

  return (
    <RecapFrame fullscreen>
      {state.status === 'ready' ? (
        <RecapPlayback recap={state.recap} />
      ) : (
        <RecapProgressScreen
          status={state.status}
          adventureName={recap?.adventureName ?? adventureName}
          characterCount={recap?.characterCount}
          seasons={recap?.seasons}
          onRetry={retry}
        />
      )}
    </RecapFrame>
  )
}
