import { Link } from '@tanstack/react-router'
import { ROUTE_TAB_CLASS, RouteTabs } from '#shared/ui/RouteTabs'

const LAB_TABS = [
  { to: '/lab/enchants', label: '마법부여' },
  { to: '/lab/multisearch', label: '멀티서치' },
  { to: '/lab/epic-souls', label: '숨은 에소찾기' },
  { to: '/lab/auction-orbs', label: '경매 보주' }
] as const

export function LabTabs(): React.JSX.Element {
  return (
    <RouteTabs label="실험실 종류" className="px-1">
      {LAB_TABS.map(({ to, label }) => (
        <Link key={to} to={to} className={ROUTE_TAB_CLASS}>
          {label}
        </Link>
      ))}
    </RouteTabs>
  )
}
