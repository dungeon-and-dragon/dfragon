import { Link } from '@tanstack/react-router'
import type { ReactNode, Ref } from 'react'
import { ROUTE_TAB_CLASS, RouteTabs } from '#shared/ui/RouteTabs'

export function AdventureTabs({
  adventureName,
  actions,
  ref
}: {
  adventureName: string
  actions?: ReactNode
  ref: Ref<HTMLDivElement>
}): React.JSX.Element {
  return (
    <div
      ref={ref}
      className="section sticky top-(--site-sticky-top,0px) z-sticky flex flex-wrap items-center gap-x-4 bg-canvas py-0"
    >
      <RouteTabs label="모험단" className="min-w-0 grow px-1">
        <Link
          to="/adventures/$adventureName"
          params={{ adventureName }}
          activeOptions={{ exact: true, includeSearch: false }}
          className={ROUTE_TAB_CLASS}
        >
          활동
        </Link>
        <Link
          to="/adventures/$adventureName/equipment"
          params={{ adventureName }}
          activeOptions={{ exact: true, includeSearch: false }}
          className={ROUTE_TAB_CLASS}
        >
          장비
        </Link>
        <Link
          to="/adventures/$adventureName/timeline"
          params={{ adventureName }}
          activeOptions={{ exact: true, includeSearch: false }}
          className={ROUTE_TAB_CLASS}
        >
          타임라인
        </Link>
      </RouteTabs>
      {actions}
    </div>
  )
}
