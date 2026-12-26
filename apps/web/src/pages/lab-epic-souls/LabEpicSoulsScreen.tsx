import { Button, RefreshIcon } from '@dfragon/ui'
import type { VerifiedAdventure } from '#widgets/verified-adventure'
import { StateMessage } from '#shared/ui/StateMessage'
import { useEpicSoulRecoveries } from './api/useEpicSoulRecoveries'
import { EpicSoulTable } from './ui/EpicSoulTable'

const SKELETON_ROWS = 3

export function LabEpicSoulsScreen({
  adventureId,
  characters,
  tabs,
  preserveRosterOrder,
  rosterMessage
}: VerifiedAdventure): React.JSX.Element {
  const { recoveries, refreshDisabled, refreshing, refreshFailed, refreshResults } =
    useEpicSoulRecoveries(adventureId, characters ?? [])

  const refreshLabel = (
    <>
      <RefreshIcon
        className={`size-icon-sm ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
      />
      {refreshing ? '새로고침 중' : '새로고침'}
    </>
  )

  const header = (tabs || characters) && (
    <header className="flex min-h-row items-center justify-end gap-3 pr-4 shadow-[inset_0_-1px_0_var(--color-line)]">
      {tabs && <div className="min-w-0 flex-1">{tabs}</div>}
      {characters ? (
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={refreshDisabled}
          onClick={refreshResults}
        >
          {refreshLabel}
        </Button>
      ) : (
        <span aria-hidden="true" className="invisible btn btn-sm">
          {refreshLabel}
        </span>
      )}
    </header>
  )

  return (
    <div className="flex flex-col">
      {header}
      {rosterMessage ??
        (characters ? (
          <>
            {refreshFailed > 0 && (
              <StateMessage kind="error">{`${refreshFailed}명 새로고침 실패`}</StateMessage>
            )}
            <EpicSoulTable
              key={adventureId}
              characters={characters}
              results={recoveries}
              preserveRosterOrder={preserveRosterOrder}
            />
          </>
        ) : (
          <div aria-busy="true" className="flex flex-col gap-2 p-4">
            {Array.from({ length: SKELETON_ROWS }, (_, index) => (
              <span key={index} className="skeleton h-[20px]" />
            ))}
          </div>
        ))}
    </div>
  )
}
