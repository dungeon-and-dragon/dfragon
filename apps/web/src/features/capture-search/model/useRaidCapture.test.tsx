// @vitest-environment jsdom
import { act, useLayoutEffect, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useRaidCapture } from './useRaidCapture'
import { WEB_CAPTURE_TEXTS } from '#features/capture-search/lib/capture/capture-texts'
import type { RaidFrameResult } from '#features/capture-search/lib/capture/capture-types'
import type { RaidSlotRecognition } from '#features/capture-search/lib/capture/raid/raid-recognition'
import { emptySearchSlots } from '#features/capture-search/lib/capture/slots'
import { createSharedOcrWorker } from '#features/capture-search/lib/ocr/ocr-worker-recognition'
import { CAPTURE_ID, searchSnapshot } from '#features/capture-search/api/search.fixture'
import type { SearchApi, SearchSnapshot } from '#features/capture-search/lib/search/search'
import { createTestClientHost } from '#features/capture-search/api/client-host.fixture'
import { ClientHostContext, type RaidCaptureHost } from './client-host'

const raidMocks = vi.hoisted(() => ({ recognize: vi.fn() }))
vi.mock('#features/capture-search/lib/capture/raid/raid-recognition', () => ({
  recognizeRaidRows: raidMocks.recognize
}))
// 글자 인식 worker는 jsdom에서 띄울 수 없어 인식 결과만 테스트가 정한다.
vi.mock('#features/capture-search/lib/ocr/ocr', () => ({
  createPartyOcrWorker: async () => ({ recognize: vi.fn(), terminate: () => {} })
}))

const crop = { width: 86, height: 17, rgba: new Uint8Array(86 * 17 * 4) }
const frame: RaidFrameResult = {
  kind: 'rows',
  valueColumn: 'fame',
  rows: Array.from({ length: 12 }, (_, row) =>
    row === 0 ? { nickname: crop, job: crop, valueText: '12,345' } : null
  )
}
const recognized: RaidSlotRecognition[] = [
  { kind: 'recognized', nickname: '첫째공대원', slot: 0, jobText: '眞 크루세이더' },
  ...Array.from({ length: 11 }, (_, index) => ({ kind: 'missing' as const, slot: index + 1 }))
]
let value: ReturnType<typeof useRaidCapture>
let root: Root
let raid: RaidCaptureHost

function Harness(): null {
  const [ocrWorker] = useState(() => createSharedOcrWorker(WEB_CAPTURE_TEXTS.ocrPrepareFailed))
  const current = useRaidCapture({
    sourceId: 'game',
    sourceReady: true,
    recognizeWithOcr: ocrWorker.recognize,
    texts: WEB_CAPTURE_TEXTS
  })
  useLayoutEffect(() => {
    value = current
  })

  return null
}

beforeEach(async () => {
  raidMocks.recognize.mockReset()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const captureIds = [CAPTURE_ID, '00000000-0000-4000-8000-000000000901']
  let snapshot: SearchSnapshot = searchSnapshot({ captureId: null, slots: emptySearchSlots(12) })
  raid = {
    controlCharacterSearch: vi.fn<SearchApi['controlCharacterSearch']>(async (command) => {
      if (command.action === 'begin') {
        snapshot = {
          captureId: captureIds.shift() ?? null,
          revision: snapshot.revision + 1,
          slots: emptySearchSlots(12)
        }
      } else if (command.action === 'end' && command.captureId === snapshot.captureId) {
        snapshot = {
          captureId: null,
          revision: snapshot.revision + 1,
          slots: emptySearchSlots(12)
        }
      }

      return { ok: true, snapshot }
    }),
    onCharacterSearchChanged: vi.fn<SearchApi['onCharacterSearchChanged']>(() => () => {}),
    notifyOcrCandidatesDetected: vi.fn(async () => ({ ok: true as const, snapshot })),
    readCaptureFrame: vi.fn(async () => frame)
  }
  root = createRoot(document.createElement('div'))
  await act(async () =>
    root.render(
      <ClientHostContext value={createTestClientHost({ raid })}>
        <Harness />
      </ClientHostContext>
    )
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

it('공대 회차가 인식하는 동안 자리 맞바꾸기 요청을 거절하고, 인식을 마치면 다시 받는다', async () => {
  const late = Promise.withResolvers<RaidSlotRecognition[]>()
  raidMocks.recognize.mockReturnValueOnce(late.promise)
  let swapped: boolean | undefined
  await act(async () => {
    swapped = value.seats.swapSeats(0, 1)
  })
  expect(swapped).toBe(true)
  expect(value.seats.seatOrder.slice(0, 2)).toEqual([1, 0])

  await act(async () => value.startRound())
  await vi.waitFor(() => expect(raidMocks.recognize).toHaveBeenCalledOnce())
  expect(value.seats.seatOrder.slice(0, 2)).toEqual([0, 1])
  expect(value.seats.canMoveSeats).toBe(false)
  await act(async () => {
    swapped = value.seats.swapSeats(0, 1)
  })
  expect(swapped).toBe(false)
  expect(value.seats.seatOrder.slice(0, 2)).toEqual([0, 1])

  await act(async () => late.resolve(recognized))
  await vi.waitFor(() => expect(value.seats.canMoveSeats).toBe(true))
  await act(async () => {
    swapped = value.seats.swapSeats(0, 1)
  })
  expect(swapped).toBe(true)
  expect(value.seats.seatOrder.slice(0, 2)).toEqual([1, 0])
  await act(async () => {
    swapped = value.seats.swapSeats(3, 3)
  })
  expect(swapped).toBe(false)
})

it('공대 회차 중 직접 조회한 슬롯은 공대 수명으로 조회하고 그 회차의 OCR 결과를 통지하지 않으며, 다음 회차는 다시 통지한다', async () => {
  const late = Promise.withResolvers<RaidSlotRecognition[]>()
  raidMocks.recognize.mockReturnValueOnce(late.promise).mockResolvedValueOnce(recognized)
  const control = vi.mocked(raid.controlCharacterSearch)
  const notifyOcr = vi.mocked(raid.notifyOcrCandidatesDetected)
  await act(async () => value.startRound())
  await vi.waitFor(() => expect(raidMocks.recognize).toHaveBeenCalledOnce())

  await act(async () => value.search.lookupSlot(0, '직접조회', 'cain'))
  expect(control).toHaveBeenLastCalledWith(
    expect.objectContaining({ action: 'lookup', slot: 0, nickname: '직접조회', serverId: 'cain' })
  )
  expect(control.mock.calls.filter(([command]) => command.action === 'begin')).toHaveLength(1)
  expect(value.search.slots).toHaveLength(12)
  expect(value.search.manualSlots[0]).toBe(true)
  await act(async () => late.resolve(recognized))
  await vi.waitFor(() => expect(value.phase).toBe('complete'))
  expect(notifyOcr).not.toHaveBeenCalled()

  await act(async () => value.startRound())
  await vi.waitFor(() => expect(notifyOcr).toHaveBeenCalledOnce())
  expect(notifyOcr).toHaveBeenCalledWith(
    expect.objectContaining({ slot: 0, nickname: '첫째공대원' })
  )
  expect(value.search.manualSlots.every((manual) => !manual)).toBe(true)
})

it('공대 전체 비우기는 완료 시각과 자리 순서를 초기화하고 다음 회차를 허용한다', async () => {
  raidMocks.recognize.mockResolvedValue(recognized)
  await act(async () => value.startRound())
  await vi.waitFor(() => expect(value.phase).toBe('complete'))
  await act(async () => {
    value.seats.swapSeats(0, 1)
  })
  const completed = value
  expect(completed.nicknames[0]).toBe('첫째공대원')
  expect(completed.lastCompletedAt).not.toBeNull()
  expect(completed.seats.seatOrder.slice(0, 2)).toEqual([1, 0])

  await act(async () => value.clearResults())

  expect(value.phase).toBe('idle')
  expect(value.status).toBe('캡처 버튼을 눌러 공대를 인식해 주세요.')
  expect(value.nicknames).toEqual(Array.from({ length: 12 }, () => null))
  expect(value.lastCompletedAt).toBeNull()
  expect(value.seats.seatOrder).toEqual(Array.from({ length: 12 }, (_, slot) => slot))
  expect(value.round).toBe(completed.round + 1)
  expect(value.startedRounds).toBe(completed.startedRounds)
  expect(value.canStartCapture).toBe(true)

  await act(async () => value.startRound())
  await vi.waitFor(() => expect(value.nicknames[0]).toBe('첫째공대원'))
})

it('공대 인식 중 전체 비우기는 현재 검색을 종료하고 늦은 OCR 결과를 버린다', async () => {
  const late = Promise.withResolvers<RaidSlotRecognition[]>()
  raidMocks.recognize.mockReturnValueOnce(late.promise)
  const control = vi.mocked(raid.controlCharacterSearch)
  await act(async () => value.startRound())
  await vi.waitFor(() => expect(raidMocks.recognize).toHaveBeenCalledOnce())
  await act(async () => value.search.lookupSlot(0, '직접조회', 'cain'))
  expect(value.search.manualSlots[0]).toBe(true)

  await act(async () => value.clearResults())
  await act(async () => late.resolve(recognized))

  expect(control).toHaveBeenLastCalledWith({ action: 'end', captureId: CAPTURE_ID })
  expect(raid.notifyOcrCandidatesDetected).not.toHaveBeenCalled()
  expect(value.search.ready).toBe(true)
  expect(value.search.slots).toEqual(emptySearchSlots(12))
  expect(value.search.manualSlots).toEqual(Array.from({ length: 12 }, () => false))
  expect(value.search.candidatePickers).toEqual(Array.from({ length: 12 }, () => null))
  expect(value.nicknames).toEqual(Array.from({ length: 12 }, () => null))
  expect(value.canStartCapture).toBe(true)
})
