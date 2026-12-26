import { Button, RefreshIcon } from '@dfragon/ui'
import type { VerifiedAdventure } from '#widgets/verified-adventure'
import { StateMessage } from '#shared/ui/StateMessage'
import { useEpicSoulRecoveries } from './api/useEpicSoulRecoveries'
import { EpicSoulTable } from './ui/EpicSoulTable'

const SKELETON_ROWS = 3

export function LabEpicSoulsScreen({
  adventureId,
  characters
}: VerifiedAdventure): React.JSX.Element {
  const { recoveries, refreshDisabled, refreshing, refreshFailed, refreshResults } =
    useEpicSoulRecoveries(adventureId, characters ?? [])

  if (!characters) {
    return (
      <div aria-busy="true" className="flex flex-col gap-2 p-4">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <span key={index} className="skeleton h-[20px]" />
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <div className="section flex flex-wrap items-center gap-3 px-4">
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={refreshDisabled}
          onClick={refreshResults}
        >
          <RefreshIcon
            className={`size-icon-sm ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
          />
          {refreshing ? '새로고침 중' : '새로고침'}
        </Button>
      </div>
      {refreshFailed > 0 && (
        <StateMessage kind="error">{`${refreshFailed}명 새로고침 실패`}</StateMessage>
      )}
      <EpicSoulTable key={adventureId} characters={characters} results={recoveries} />
    </div>
  )
}
