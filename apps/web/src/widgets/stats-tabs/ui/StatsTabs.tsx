import { Link } from '@tanstack/react-router'
import { ROUTE_TAB_CLASS, RouteTabs } from '#shared/ui/RouteTabs'

const STATS_TABS = [
  { to: '/stats/jobs', label: '직업' },
  { to: '/stats', label: '명성' },
  { to: '/clears', label: '클리어' },
  { to: '/stats/skills-before-after', label: '패치 후 스킬 변화' }
] as const

export function StatsTabs(): React.JSX.Element {
  return (
    <RouteTabs label="통계 종류" className="px-1">
      {STATS_TABS.map(({ to, label }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: to !== '/clears', includeSearch: false }}
          className={ROUTE_TAB_CLASS}
        >
          {label}
        </Link>
      ))}
    </RouteTabs>
  )
}
