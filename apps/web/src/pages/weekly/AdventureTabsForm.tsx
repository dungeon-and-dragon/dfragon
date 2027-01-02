import { useQueryClient } from '@tanstack/react-query'
import { Button, RefreshIcon } from '@dfragon/ui'
import { useOwnedAdventureAccess } from './api/adventure-access'
import { type RefreshTarget, useAdventureRefresh } from './api/useAdventureRefresh'

export function AdventureTabsForm({
  adventureName
}: {
  adventureName: string
}): React.JSX.Element | null {
  const access = useOwnedAdventureAccess()
  const client = useQueryClient()

  if (access === null) {
    return null
  }

  function onComplete(): Promise<void> {
    return client.invalidateQueries({ queryKey: ['adventure', adventureName] })
  }

  return (
    <div className="px-3 py-1">
      <AdventureRefreshButton targets={[{ ...access, onComplete }]} />
    </div>
  )
}

export function AdventureRefreshButton({
  targets,
  onRefreshComplete,
  unavailable = false
}: {
  targets: readonly RefreshTarget[]
  onRefreshComplete?: (characterCount: number) => void
  unavailable?: boolean
}): React.JSX.Element {
  const { refresh, loading, disabled, statusFailed, requestFailed } = useAdventureRefresh(
    targets,
    onRefreshComplete
  )
  const label = statusFailed ? '상태 다시 확인' : '갱신'
  const refreshLabel = requestFailed ? '갱신 다시 시도' : label

  return (
    <Button size="sm" loading={loading} disabled={disabled || unavailable} onClick={refresh}>
      <RefreshIcon aria-hidden="true" className="size-icon-sm" />
      {loading ? '받는 중' : refreshLabel}
    </Button>
  )
}
