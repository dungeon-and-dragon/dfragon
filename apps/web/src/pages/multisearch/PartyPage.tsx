import type { ReactNode } from 'react'
import { BoardHeader } from './components/BoardHeader'
import { BoardTitle } from './components/BoardTitle'
import { CaptureButton } from './components/CaptureButton'
import { ClipboardCopyButton } from '#shared/ui/ClipboardCopyButton'
import { LastCaptureTime } from './components/LastCaptureTime'
import { SnapshotToggle } from './components/SnapshotToggle'
import { useBoardHeaderPortal } from './hooks/useBoardHeaderPortal'
import { usePartySlotCards } from './hooks/usePartySlotCards'
import { filledSlotCount, useScreenCaptureContext } from '#features/capture-search'
import { PartyScreen } from './PartyScreen'

export function PartyPage({
  captureSource,
  emptyStage
}: {
  captureSource: ReactNode
  emptyStage?: ReactNode
}): React.JSX.Element {
  const { partyCapture: capture, clearAll } = useScreenCaptureContext()
  const { cards, snapshot, clipboardText } = usePartySlotCards(capture)
  const { renderBoardHeader } = useBoardHeaderPortal()
  const showEmptyStage =
    emptyStage !== undefined &&
    !capture.source.sourceReady &&
    capture.phase === 'idle' &&
    filledSlotCount(cards) === 0 &&
    !cards.some((card) => card.loading === true || (card.nickname ?? '') !== '')

  return (
    <div className="flex flex-col gap-4 has-[.multisearch-empty-stage]:flex-1">
      {renderBoardHeader(
        <BoardHeader
          onClearAll={clearAll}
          start={
            <>
              <BoardTitle
                label="파티"
                filled={filledSlotCount(cards)}
                total={cards.length}
                round={snapshot.round}
              />
            </>
          }
          end={
            <>
              <LastCaptureTime at={capture.lastCompletedAt} />
              {captureSource}
              <SnapshotToggle
                label="파티 모험단 순번 스냅샷"
                active={snapshot.active}
                disabled={!snapshot.active && filledSlotCount(cards) === 0}
                onTake={snapshot.take}
                onClear={snapshot.clear}
              />
              <ClipboardCopyButton text={clipboardText} />
              <CaptureButton
                target="파티"
                disabled={!capture.canStartCapture}
                onClick={capture.startRound}
              />
            </>
          }
        />
      )}
      {showEmptyStage ? (
        emptyStage
      ) : (
        <PartyScreen
          resetKey={String(capture.round)}
          slots={cards}
          seats={capture.seats}
          actions={{
            lookupSlot: capture.search.lookupSlot,
            pickCandidate: capture.search.pickCandidate,
            changeSnapshotAdventure: snapshot.changeAdventure
          }}
        />
      )}
    </div>
  )
}
