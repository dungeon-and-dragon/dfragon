import { useBlocker } from '@tanstack/react-router'
import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from 'react'
import { isMultisearchPath } from '#shared/lib/navigation'
import { GameBar } from './components/GameBar'
import { MultisearchEmptyStage } from './components/MultisearchEmptyStage'
import {
  MultisearchGuideButton,
  MultisearchOnboardingDialog
} from './components/MultisearchOnboardingDialog'
import {
  markMultisearchOnboardingSeen,
  useMultisearchOnboardingSeen
} from './components/multisearch-onboarding-storage'
import { useMultisearchViewStore } from './components/multisearch-view-store'
import { ScreenShareChip } from './components/ScreenShareChip'
import {
  useBrowserHost,
  useScreenCaptureContext,
  useSearchModeStore,
  type AutoRoundSignal,
  type BrowserHost
} from '#features/capture-search'
import { SearchScreen } from './SearchScreen'

const SHARE_NOTICE_MS = 2_000
const ARROW_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
}

// 자리 맞바꾸기의 Alt+방향키는 브라우저의 뒤로, 앞으로 가기와 겹친다. 가장자리 자리처럼 맞바꿀 상대가 없어 카드가
// 처리하지 않은 키도 멀티서치에서는 페이지를 떠나지 않게 막는다.
function keepSeatMoveKeys(event: KeyboardEvent<HTMLDivElement>): void {
  if (event.altKey && ARROW_KEYS.has(event.key) && !isTextField(event.target)) {
    event.preventDefault()
  }
}

function PastedFrameRounds({ host }: { host: BrowserHost }): null {
  const { startPastedRound } = useScreenCaptureContext()
  const onPastedFrame = useEffectEvent(startPastedRound)

  useEffect(() => host.onPastedFrame(onPastedFrame), [host])

  return null
}

// 자동 인식은 웹의 화면을 바꾸지 않는다. 신호를 보낸 뒤 사용자가 화면을 바꿨거나 회차가 진행 중이면 시작하지 않는다.
function AutoRounds({ host }: { host: BrowserHost }): null {
  const { partyCapture, raidCapture, startPastedRound } = useScreenCaptureContext()
  const kind = useSearchModeStore((state) => state.searchMode)
  const phase = kind === 'party' ? partyCapture.phase : raidCapture.phase
  const roundRunning = phase === 'recognizing'
  const onAutoRound = useEffectEvent((signal: AutoRoundSignal): boolean => {
    if (signal.kind !== kind || roundRunning) {
      return false
    }
    startPastedRound()

    return true
  })

  useEffect(() => host.setWatchedScreen({ kind, roundRunning }), [host, kind, roundRunning])
  useEffect(() => host.onAutoRound(onAutoRound), [host])

  return null
}

// 표 상태는 라우터 위의 ScreenCaptureProvider와 store가 가지므로 멀티서치를 떠나며 unmount해도 남는다. 붙여넣기와
// 자동 인식 회차는 이 화면이 그려진 동안에만 구독한다.
export function MultisearchPage({
  autoOpenGuide = true
}: {
  autoOpenGuide?: boolean
} = {}): React.JSX.Element {
  const host = useBrowserHost()
  const { partyCapture, raidCapture } = useScreenCaptureContext()
  const capturing =
    partyCapture.source.sourceReady || partyCapture.recognizing || raidCapture.recognizing

  useBlocker({
    disabled: !capturing,
    enableBeforeUnload: true,
    shouldBlockFn: ({ action, next }) => {
      if (action === 'PUSH' || action === 'REPLACE' || isMultisearchPath(next.pathname)) {
        return false
      }

      return !window.confirm('멀티서치를 벗어나시겠습니까?')
    }
  })

  return <MultisearchBoard host={host} autoOpenGuide={autoOpenGuide} />
}

export function MultisearchBoard({
  host,
  initialGuideOpen,
  autoOpenGuide = true,
  initialManualEntry = false
}: {
  host: BrowserHost
  initialGuideOpen?: boolean
  autoOpenGuide?: boolean
  initialManualEntry?: boolean
}): React.JSX.Element {
  const { partyCapture } = useScreenCaptureContext()
  const [shareNoticeOpen, setShareNoticeOpen] = useState(false)
  const shareNoticeTimer = useRef<number | undefined>(undefined)
  const seen = useMultisearchOnboardingSeen()
  const [manualGuideOpen, setManualGuideOpen] = useState<boolean | undefined>(initialGuideOpen)
  const storedManualEntry = useMultisearchViewStore((state) => state.manualEntry)
  const openManualEntry = useMultisearchViewStore((state) => state.openManualEntry)
  const manualEntry = initialManualEntry || storedManualEntry
  const guideOpen = manualGuideOpen ?? (autoOpenGuide && !seen)

  useEffect(() => {
    return () => window.clearTimeout(shareNoticeTimer.current)
  }, [])

  function openGuide(): void {
    setManualGuideOpen(true)
  }

  function handleGuideOpenChange(nextOpen: boolean): void {
    setManualGuideOpen(nextOpen)
    if (!nextOpen) {
      markMultisearchOnboardingSeen()
    }
  }

  // getDisplayMedia는 사용자 제스처 안에서만 열리므로 클릭 처리에서 바로 요청한다.
  async function connectScreenShare(): Promise<void> {
    if (window.matchMedia('(width < 768px)').matches) {
      window.clearTimeout(shareNoticeTimer.current)
      setShareNoticeOpen(true)
      shareNoticeTimer.current = window.setTimeout(() => setShareNoticeOpen(false), SHARE_NOTICE_MS)

      return
    }

    const sourceId = await host.requestScreenShare()
    if (sourceId !== null) {
      partyCapture.source.selectSource(sourceId)
    }
  }

  const emptyStage = manualEntry ? undefined : (
    <MultisearchEmptyStage
      onShare={connectScreenShare}
      onOpenGuide={openGuide}
      onManualEntry={openManualEntry}
    />
  )

  return (
    <div onKeyDown={keepSeatMoveKeys} className="section">
      <PastedFrameRounds host={host} />
      <AutoRounds host={host} />
      {/* 좌석 표는 화면 상자 폭(양옆 세로 선 안쪽)보다 좁아지면 배치가 깨지므로, 좁은 창에서는 구획 안에서 가로로 스크롤한다. */}
      <div className="overflow-x-auto">
        <div className="flex min-w-[1078px] flex-col">
          <GameBar trailing={<MultisearchGuideButton onClick={openGuide} />} />
          <SearchScreen
            captureSource={<ScreenShareChip onShare={connectScreenShare} />}
            emptyStage={emptyStage}
          />
        </div>
      </div>
      <MultisearchOnboardingDialog open={guideOpen} onOpenChange={handleGuideOpenChange} />
      <div
        role="status"
        aria-hidden={!shareNoticeOpen}
        className="pointer-events-none fixed inset-x-4 bottom-0 z-popover flex justify-center pb-[calc(var(--spacing-6)+env(safe-area-inset-bottom))] transition-[translate,visibility] duration-state ease-standard aria-hidden:invisible aria-hidden:translate-y-full sm:hidden"
      >
        <span className="rounded-panel border border-line-strong bg-canvas px-4 py-3 text-center text-sm font-semibold text-fg shadow-popover">
          멀티서치는 PC에서만 이용할 수 있어요.
        </span>
      </div>
    </div>
  )
}
