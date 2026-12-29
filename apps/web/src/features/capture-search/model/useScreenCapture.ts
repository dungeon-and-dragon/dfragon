import { getTopBarCaptureControls } from '#features/capture-search/lib/capture/capture-presentation'
import type { CaptureTexts } from '#features/capture-search/lib/capture/capture-texts'
import type { CapturePhase } from '#features/capture-search/lib/capture/capture-types'
import { clearAdventureSnapshots } from './useAdventureSnapshot'
import { usePartyCapture, type PartyCapture } from './usePartyCapture'
import { useRaidCapture, type RaidCapture } from './useRaidCapture'
import { useIsRaidMode } from './useSearchModeStore'
import { clearSlotCards } from './useSlotCardStore'

export type ScreenCapture = {
  partyCapture: PartyCapture
  raidCapture: RaidCapture
  controls: { phase: CapturePhase; status: string }
  texts: CaptureTexts
  startPastedRound: () => void
  clearAll: () => void
}

export function useScreenCapture(texts: CaptureTexts): ScreenCapture {
  const isRaidMode = useIsRaidMode()
  const partyCapture = usePartyCapture({ texts })
  const raidCapture = useRaidCapture({
    sourceId: partyCapture.source.selectedSourceId,
    sourceReady: partyCapture.source.sourceReady,
    recognizeWithOcr: partyCapture.recognizeWithOcr,
    texts
  })
  const controls = getTopBarCaptureControls({
    isRaidMode,
    party: {
      phase: partyCapture.phase,
      status: partyCapture.status,
      sourceReady: partyCapture.source.sourceReady,
      selectedSourceId: partyCapture.source.selectedSourceId,
      connectionFailed: partyCapture.search.connectionFailed
    },
    raid: { phase: raidCapture.phase, status: raidCapture.status },
    ocrReady: partyCapture.ocrReady,
    texts
  })
  const startPastedRound = isRaidMode ? raidCapture.startPastedRound : partyCapture.startPastedRound

  function clearAll(): void {
    partyCapture.clearResults()
    raidCapture.clearResults()
    clearAdventureSnapshots()
    clearSlotCards()
  }

  return { partyCapture, raidCapture, controls, texts, startPastedRound, clearAll }
}
