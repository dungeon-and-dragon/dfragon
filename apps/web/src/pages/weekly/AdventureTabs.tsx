import { Link } from '@tanstack/react-router'
import type { ReactNode, Ref } from 'react'
import { ROUTE_TAB_CLASS, RouteTabs } from '#shared/ui/RouteTabs'
import { useOwnedAdventureAccess } from './api/adventure-access'

export function AdventureTabs({
  actions,
  ref
}: {
  actions?: ReactNode
  ref: Ref<HTMLDivElement>
}): React.JSX.Element | null {
  const access = useOwnedAdventureAccess()
  if (access === null) {
    return null
  }
  const params = { adventureId: access.adventureId }

  return (
    <div
      ref={ref}
      className="section sticky top-(--site-sticky-top,0px) z-sticky flex flex-wrap items-center gap-x-4 bg-canvas py-0"
    >
      <RouteTabs label="모험단" className="min-w-0 grow px-1">
        <Link
          to="/adventures/owned/$adventureId"
          params={params}
          activeOptions={{ exact: true, includeSearch: false }}
          className={ROUTE_TAB_CLASS}
        >
          활동
        </Link>
        <Link
          to="/adventures/owned/$adventureId/equipment"
          params={params}
          activeOptions={{ exact: true, includeSearch: false }}
          className={ROUTE_TAB_CLASS}
        >
          장비
        </Link>
        <Link
          to="/adventures/owned/$adventureId/timeline"
          params={params}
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
