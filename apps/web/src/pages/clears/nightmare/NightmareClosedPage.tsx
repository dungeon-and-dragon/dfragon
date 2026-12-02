import { StatsTabs } from '#widgets/stats-tabs'
import { NightmareRankingScreen } from './NightmareRankingScreen'

export function NightmareClosedPage(): React.JSX.Element {
  return (
    <div className="flex flex-col">
      <StatsTabs />
      <NightmareRankingScreen />
    </div>
  )
}
