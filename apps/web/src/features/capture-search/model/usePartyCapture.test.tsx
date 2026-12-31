// @vitest-environment jsdom

import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterImage } from '#entities/character'
import { WEB_CAPTURE_TEXTS } from '#features/capture-search/lib/capture/capture-texts'
import {
  CAPTURE_ID,
  searchRow,
  searchSnapshot,
  searchSlot
} from '#features/capture-search/api/search.fixture'
import type {
  CharacterChoice,
  SearchCommandResult,
  SearchControl,
  SearchSlot,
  SearchSnapshot
} from '#features/capture-search/lib/search/search'
import * as diagnostics from '#shared/lib/diagnostics'
import { createTestClientHost } from '#features/capture-search/api/client-host.fixture'
import { ClientHostContext } from './client-host'
import { usePartyCapture } from './usePartyCapture'

vi.mock('#shared/lib/diagnostics/runtime-diagnostics', { spy: true })

const moduleMocks = vi.hoisted(() => {
  const capturePartyRecognitionInputs = vi.fn()
  const createPartyOcrWorker = vi.fn()

  return {
    capturePartyRecognitionInputs,
    createPartyOcrWorker
  }
})

vi.mock('#features/capture-search/lib/ocr/ocr', async (importOriginal) => {
  const ocr = {
    ...(await importOriginal<
      Pick<typeof import('#features/capture-search/lib/ocr/ocr'), 'createPartyOcrWorker'>
    >())
  }

  ocr.createPartyOcrWorker = moduleMocks.createPartyOcrWorker

  return ocr
})

vi.mock('#features/capture-search/lib/capture/party/party', async (importOriginal) => {
  const party = {
    ...(await importOriginal<
      Pick<
        typeof import('#features/capture-search/lib/capture/party/party'),
        'capturePartyRecognitionInputs'
      >
    >())
  }

  party.capturePartyRecognitionInputs = moduleMocks.capturePartyRecognitionInputs

  return party
})

type HookValue = ReturnType<typeof usePartyCapture>

const api = {
  notifyOcrCandidatesDetected: vi.fn(),
  selectCaptureSource: vi.fn(),
  readCaptureFrame: (...args: unknown[]) => readCaptureFrame(...args)
}

const search = { controlCharacterSearch: vi.fn(), onCharacterSearchChanged: vi.fn() }
const host = createTestClientHost({
  party: {
    ...search,
    notifyOcrCandidatesDetected: api.notifyOcrCandidatesDetected,
    selectCaptureSource: api.selectCaptureSource,
    readCaptureFrame: api.readCaptureFrame
  }
})
let currentSearch = searchSnapshot({ captureId: null, revision: 0 })
const readCaptureFrame = vi.fn()
let defaultWorker: ReturnType<typeof captureResources>['worker']

function HookHarness({ onRender }: { onRender: (value: HookValue) => void }): null {
  onRender(usePartyCapture({ texts: WEB_CAPTURE_TEXTS }))

  return null
}

async function renderPartyCaptureHook(strict = false): Promise<{
  getCurrent: () => HookValue
  unmount: () => Promise<void>
}> {
  const container = document.createElement('div')
  const root: Root = createRoot(container)
  let current: HookValue | undefined

  await act(async () => {
    const harness = (
      <ClientHostContext value={host}>
        <HookHarness onRender={(value) => (current = value)} />
      </ClientHostContext>
    )
    root.render(strict ? <StrictMode>{harness}</StrictMode> : harness)
  })

  return {
    getCurrent: () => {
      const value = current
      const hasCurrent = value != null
      if (!hasCurrent) {
        throw new Error('Hook did not render.')
      }

      return value
    },
    unmount: async () => {
      await act(async () => root.unmount())
    }
  }
}

async function flushPromises(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

function captureResources(): {
  frame: CharacterImage
  worker: { recognize: ReturnType<typeof vi.fn>; terminate: ReturnType<typeof vi.fn> }
} {
  const frame = { width: 2, height: 1, rgba: new Uint8Array([1, 2, 3, 255, 4, 5, 6, 255]) }
  const worker = {
    recognize: vi.fn().mockResolvedValue(ocrResult('Alice')),
    terminate: vi.fn()
  }

  return { frame, worker }
}

beforeEach(() => {
  vi.resetAllMocks()
  Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
    configurable: true,
    value: true
  })
  currentSearch = searchSnapshot({ captureId: null, revision: 0 })
  search.onCharacterSearchChanged.mockReturnValue(() => {})
  search.controlCharacterSearch.mockImplementation(async (control: SearchControl) => {
    const isBegin = control.action === 'begin'
    const isCurrentEnd = control.action === 'end' && control.captureId === currentSearch.captureId
    const shouldChangeCapture = isBegin || isCurrentEnd
    if (shouldChangeCapture) {
      currentSearch = searchSnapshot({
        captureId: isBegin ? CAPTURE_ID : null,
        revision: currentSearch.revision + 1
      })
    }

    return { ok: true, snapshot: currentSearch }
  })

  api.notifyOcrCandidatesDetected.mockImplementation(async () => ({
    ok: true,
    snapshot: currentSearch
  }))
  api.selectCaptureSource.mockResolvedValue(null)
  moduleMocks.capturePartyRecognitionInputs.mockReturnValue([null, null, null, null])
  const resources = captureResources()
  readCaptureFrame.mockResolvedValue(resources.frame)
  defaultWorker = resources.worker
  moduleMocks.createPartyOcrWorker.mockResolvedValue(resources.worker)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('창 선택 실패는 복구 안내를 표시한다', async () => {
  const hook = await renderPartyCaptureHook()
  expect(hook.getCurrent().status).toBe('캡처할 게임 창을 선택해 주세요.')

  api.selectCaptureSource.mockRejectedValueOnce(new Error('synthetic internal detail'))
  await act(async () => hook.getCurrent().source.selectSource('synthetic-window'))
  expect(hook.getCurrent().status).toBe('게임 창을 선택하지 못했습니다. 창을 다시 선택해 주세요.')
  expect(hook.getCurrent().canStartCapture).toBe(false)
  await hook.unmount()
})

it('registers only the latest selection', async () => {
  const oldSelection = Promise.withResolvers<null>()
  const newSelection = Promise.withResolvers<null>()
  api.selectCaptureSource.mockImplementation((sourceId: string) => {
    const isOldSource = sourceId === 'old'
    if (isOldSource) {
      return oldSelection.promise
    }

    return newSelection.promise
  })

  const hook = await renderPartyCaptureHook()

  act(() => hook.getCurrent().source.selectSource('old'))
  act(() => hook.getCurrent().source.selectSource('new'))
  await act(async () => hook.getCurrent().startRound())

  expect(hook.getCurrent().status).toBe('게임 창 선택을 확인하고 있습니다.')

  oldSelection.resolve(null)
  await flushPromises()
  expect(hook.getCurrent().canStartCapture).toBe(false)

  newSelection.resolve(null)
  await flushPromises()
  expect(hook.getCurrent().source.selectedSourceId).toBe('new')
  expect(hook.getCurrent().phase).toBe('selected')
  expect(hook.getCurrent().canStartCapture).toBe(true)

  await hook.unmount()
})

it('전체 비우기는 진행 중인 게임 창 등록을 이어간다', async () => {
  const registration = Promise.withResolvers<null>()
  api.selectCaptureSource.mockReturnValueOnce(registration.promise)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  const round = hook.getCurrent().round

  await act(async () => hook.getCurrent().clearResults())

  expect(hook.getCurrent().phase).toBe('selecting')
  expect(hook.getCurrent().round).toBe(round + 1)
  await act(async () => registration.resolve(null))
  expect(hook.getCurrent().source.sourceReady).toBe(true)
  expect(hook.getCurrent().source.selectedSourceId).toBe('game')
  expect(api.selectCaptureSource).toHaveBeenCalledExactlyOnceWith('game')
  await hook.unmount()
})

function ocrResult(...names: string[]) {
  return {
    candidates: names.map((nickname, index) => ({ nickname, rank: index + 1, modelScore: 0.1 }))
  }
}

function setSlots(...slots: number[]) {
  const inputs = Array.from({ length: 4 }, (_, slot) => {
    if (!slots.includes(slot)) {
      return null
    }

    return {
      slot,
      nickname: document.createElement('canvas'),
      portrait: {
        image: { width: 1, height: 1, rgba: new Uint8Array([slot, 2, 3, 255]) },
        rasterScale: 1
      }
    }
  })
  moduleMocks.capturePartyRecognitionInputs.mockReturnValue(inputs)

  return inputs
}

function beginCalls() {
  return search.controlCharacterSearch.mock.calls.filter(([command]) => command.action === 'begin')
}

async function startRound(hook: { getCurrent: () => HookValue }) {
  await act(async () => hook.getCurrent().startRound())
}

async function emit(snapshot: SearchSnapshot) {
  currentSearch = snapshot
  await act(async () => search.onCharacterSearchChanged.mock.lastCall![0](snapshot))
}

function endCalls() {
  return search.controlCharacterSearch.mock.calls.filter(([command]) => command.action === 'end')
}

function beginNextCapture(captureId: string) {
  search.controlCharacterSearch.mockImplementationOnce(async (command: SearchControl) => {
    expect(command.action).toBe('begin')
    currentSearch = searchSnapshot({ captureId, revision: currentSearch.revision + 1 })

    return { ok: true, snapshot: currentSearch }
  })
}

const NEXT_CAPTURE_ID = '00000000-0000-4000-8000-000000000099'

function selectedSummary(serverId: string): NonNullable<SearchSlot['selected']> {
  return {
    ...searchRow,
    serverId,
    adventureName: null,
    jobName: null,
    jobGrowName: null,
    level: null,
    imageUrl: `https://img-api.neople.co.kr/df/servers/${serverId}/characters/synthetic-character?zoom=1`,
    guildId: null,
    guildName: null,
    equipmentScore: null,
    card: null
  }
}

function choice(serverId: string): CharacterChoice {
  return { ...searchRow, serverId, adventureName: null, jobName: null }
}

function withSlot(slot: SearchSlot): SearchSnapshot {
  const slots = currentSearch.slots.map((current) => (current.slot === slot.slot ? slot : current))

  return { ...currentSearch, revision: currentSearch.revision + 1, slots }
}

// Main은 서버 지정 조회를 받으면 그 슬롯을 새 요청으로 덮는다. 테스트는 결과까지 한 번에 돌려준다.
function acceptLookups(): void {
  const base = search.controlCharacterSearch.getMockImplementation()!
  search.controlCharacterSearch.mockImplementation(async (control: SearchControl) => {
    if (control.action !== 'lookup') {
      return base(control)
    }
    const serverId = control.serverId ?? searchRow.serverId
    currentSearch = withSlot(
      searchSlot({
        slot: control.slot,
        observationRevision: control.observationRevision,
        requestId: `00000000-0000-4000-8000-00000000020${control.slot}`,
        nickname: control.nickname,
        state: 'success',
        rows: [{ ...searchRow, serverId }],
        selected: selectedSummary(serverId),
        selectionMethod: 'manual'
      })
    )

    return { ok: true, snapshot: currentSearch }
  })
}

function ocrSlotWithChoices(slot: number): SearchSlot {
  return searchSlot({
    slot,
    state: 'success',
    rows: [searchRow],
    selected: selectedSummary('cain'),
    selectionMethod: 'portrait',
    choices: [choice('cain'), choice('siroco')]
  })
}

function expectClearedSearch(value: HookValue): void {
  expect(value.search.slots.map(({ state, selected }) => ({ state, selected }))).toEqual(
    Array.from({ length: 4 }, () => ({ state: 'idle', selected: undefined }))
  )
  expect(value.search.manualSlots).toEqual([false, false, false, false])
  expect(value.search.candidatePickers).toEqual([null, null, null, null])
}

it('창 선택은 창만 등록하고 캡처 뒤에 검색과 프레임 읽기를 시작한다', async () => {
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('dnf'))
  expect(api.selectCaptureSource).toHaveBeenCalledWith('dnf')
  expect(hook.getCurrent().phase).toBe('selected')
  expect(hook.getCurrent().status).toBe('캡처 버튼을 눌러 파티를 인식해 주세요.')
  expect(beginCalls()).toHaveLength(0)
  expect(readCaptureFrame).not.toHaveBeenCalled()
  await startRound(hook)
  expect(beginCalls()).toHaveLength(1)
  expect(readCaptureFrame).toHaveBeenCalledExactlyOnceWith(CAPTURE_ID)
  await hook.unmount()
})

it('네 슬롯을 첫 프레임으로 한 번 처리하고 완료 뒤에는 추가 캡처하지 않는다', async () => {
  vi.useFakeTimers()
  const { frame, worker } = captureResources()
  readCaptureFrame.mockResolvedValue(frame)
  moduleMocks.createPartyOcrWorker.mockResolvedValue(worker)
  const inputs = setSlots(0, 1, 2, 3)
  worker.recognize.mockImplementation(async (crop) => {
    const slot = inputs.findIndex((input) => input?.nickname === crop)

    return ocrResult(` 이름${slot} `, '다른후보')
  })
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  expect(readCaptureFrame).toHaveBeenCalledExactlyOnceWith(CAPTURE_ID)
  expect(moduleMocks.capturePartyRecognitionInputs).toHaveBeenCalledExactlyOnceWith(frame)
  expect(worker.recognize.mock.calls.map(([crop]) => crop)).toEqual(
    inputs.map((input) => input!.nickname)
  )
  expect(api.notifyOcrCandidatesDetected.mock.calls.map(([input]) => input)).toEqual(
    inputs.map((input, slot) => ({
      captureId: CAPTURE_ID,
      slot,
      observationRevision: 1,
      nickname: `이름${slot}`,
      candidateNicknames: [`이름${slot}`],
      portrait: input!.portrait
    }))
  )
  expect(hook.getCurrent().nicknames).toEqual(['이름0', '이름1', '이름2', '이름3'])
  expect(hook.getCurrent().phase).toBe('complete')
  expect(hook.getCurrent().status).toBe(WEB_CAPTURE_TEXTS.complete)
  expect(worker.terminate).not.toHaveBeenCalled()
  currentSearch = searchSnapshot({
    revision: currentSearch.revision + 1,
    slots: [
      searchSlot({
        nickname: '이름0',
        state: 'failure',
        error: { code: 'SEARCH_TIMEOUT' }
      }),
      ...currentSearch.slots.slice(1)
    ]
  })
  await act(async () => search.onCharacterSearchChanged.mock.lastCall![0](currentSearch))
  expect(hook.getCurrent().search.slots[0].state).toBe('failure')
  await act(async () => vi.advanceTimersByTimeAsync(60_000))
  expect(readCaptureFrame).toHaveBeenCalledOnce()
  expect(worker.recognize).toHaveBeenCalledTimes(4)
  expect(search.controlCharacterSearch).not.toHaveBeenCalledWith({
    action: 'end',
    captureId: CAPTURE_ID
  })
  await startRound(hook)
  expect(readCaptureFrame).toHaveBeenCalledTimes(2)
  expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
  expect(worker.recognize).toHaveBeenCalledTimes(8)
  expect(moduleMocks.createPartyOcrWorker).toHaveBeenCalledOnce()
  await hook.unmount()
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('파티 프레임이 없는 프레임은 다시 읽지 않고 캡처를 기다린다', async () => {
  vi.useFakeTimers()
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  expect(hook.getCurrent().phase).toBe('unavailable')
  expect(hook.getCurrent().status).toBe(WEB_CAPTURE_TEXTS.partyFrameMissing)
  expect(api.notifyOcrCandidatesDetected).not.toHaveBeenCalled()
  expect(defaultWorker.recognize).not.toHaveBeenCalled()
  await act(async () => vi.advanceTimersByTimeAsync(60_000))
  expect(readCaptureFrame).toHaveBeenCalledOnce()
  setSlots(0)
  await startRound(hook)
  expect(beginCalls()).toHaveLength(2)
  expect(readCaptureFrame).toHaveBeenCalledTimes(2)
  expect(hook.getCurrent().phase).toBe('complete')
  expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
  await act(async () => hook.getCurrent().stopCapture())
  expect(endCalls()).toHaveLength(2)
  await hook.unmount()
})

it('일부 슬롯 미검출은 그 슬롯만 비우고 나머지는 한 번 통지한다', async () => {
  setSlots(0, 2, 3)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  expect(hook.getCurrent().nicknames).toEqual(['Alice', null, 'Alice', 'Alice'])
  expect(api.notifyOcrCandidatesDetected.mock.calls.map(([input]) => input.slot)).toEqual([0, 2, 3])
  await hook.unmount()
})

it('파티 회차는 자리 배치를 처음으로 되돌리고 인식하는 동안 맞바꾸지 않다가 인식을 마치면 다시 받는다', async () => {
  const late = Promise.withResolvers<ReturnType<typeof ocrResult>>()
  defaultWorker.recognize.mockReturnValueOnce(late.promise)
  setSlots(0)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  let swapped: boolean | undefined
  await act(async () => {
    swapped = hook.getCurrent().seats.swapSeats(0, 3)
  })
  expect(swapped).toBe(true)
  expect(hook.getCurrent().seats.seatOrder).toEqual([3, 1, 2, 0])

  await startRound(hook)
  await vi.waitFor(() => expect(defaultWorker.recognize).toHaveBeenCalledOnce())
  expect(hook.getCurrent().seats.seatOrder).toEqual([0, 1, 2, 3])
  expect(hook.getCurrent().seats.canMoveSeats).toBe(false)
  await act(async () => {
    swapped = hook.getCurrent().seats.swapSeats(0, 1)
  })
  expect(swapped).toBe(false)
  expect(hook.getCurrent().seats.seatOrder).toEqual([0, 1, 2, 3])

  await act(async () => late.resolve(ocrResult('Alice')))
  await vi.waitFor(() => expect(hook.getCurrent().seats.canMoveSeats).toBe(true))
  await act(async () => {
    swapped = hook.getCurrent().seats.swapSeats(0, 1)
  })
  expect(swapped).toBe(true)
  expect(hook.getCurrent().seats.seatOrder).toEqual([1, 0, 2, 3])
  await hook.unmount()
})

it.each([
  [[], '이유: 후보 없음, 원문: 없음'],
  [['', '정상'], '이유: 빈 문자열, 원문: ""'],
  [['  ', '정상'], '이유: 빈 문자열, 원문: "  "'],
  [['a'.repeat(13), '정상'], '이유: 최대 길이 초과, 원문: "aaaaaaaaaaaaa"'],
  [['\uD800', '정상'], '이유: 잘못된 Unicode, 원문: "\\ud800"']
])('잘못된 첫 후보 %j는 실패 통지와 Console 표시를 유지한다', async (names, message) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { worker } = captureResources()
  worker.recognize.mockResolvedValue(ocrResult(...names))
  moduleMocks.createPartyOcrWorker.mockResolvedValue(worker)
  setSlots(0)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  expect(api.notifyOcrCandidatesDetected).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ nickname: '', candidateNicknames: [''] })
  )
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(message))
  expect(hook.getCurrent().nicknames).toEqual([null, null, null, null])
  await hook.unmount()
})

it.each(['idle', 'selecting', 'selectionFailed', 'stopped'] as const)(
  '%s에서 캡처는 무시한다',
  async (state) => {
    const pending = Promise.withResolvers<null>()
    const hook = await renderPartyCaptureHook()
    if (state === 'selecting') {
      api.selectCaptureSource.mockReturnValueOnce(pending.promise)
    }

    if (state === 'selectionFailed') {
      api.selectCaptureSource.mockRejectedValueOnce(new Error('selection failed'))
    }

    if (state !== 'idle') {
      await act(async () => hook.getCurrent().source.selectSource('game'))
    }

    if (state === 'stopped') {
      await act(async () => hook.getCurrent().stopCapture())
    }
    await startRound(hook)
    expect(beginCalls()).toHaveLength(0)
    expect(readCaptureFrame).not.toHaveBeenCalled()
    expect(hook.getCurrent().canStartCapture).toBe(false)
    pending.resolve(null)
    await flushPromises()
    if (state === 'stopped') {
      await act(async () => hook.getCurrent().source.selectSource('game'))
      expect(readCaptureFrame).not.toHaveBeenCalled()
      await startRound(hook)
      expect(beginCalls()).toHaveLength(1)
    }
    await hook.unmount()
  }
)

it.each([
  ['begin', WEB_CAPTURE_TEXTS.partyStartFailed, 'CAPTURE_START_FAILED'],
  ['frame', WEB_CAPTURE_TEXTS.disconnected, 'CAPTURE_READ_FAILED'],
  ['worker', WEB_CAPTURE_TEXTS.ocrPrepareFailed, 'OCR_FAILED'],
  ['ocr', WEB_CAPTURE_TEXTS.partyOcrFailed, 'OCR_FAILED']
] as const)(
  '%s 실패는 진단과 자원 정리를 유지하고 캡처로 재시작한다',
  async (stage, status, code) => {
    const report = vi.spyOn(diagnostics, 'reportRuntimeDiagnostic')
    const { worker } = captureResources()
    moduleMocks.createPartyOcrWorker.mockResolvedValue(worker)
    setSlots(0)
    if (stage === 'worker') {
      // 창 등록 때 미리 띄우기가 실패하면 회차가 다시 띄우므로 둘 다 실패해야 준비 실패로 끝난다.
      moduleMocks.createPartyOcrWorker
        .mockRejectedValueOnce(new Error('internal detail'))
        .mockRejectedValueOnce(new Error('internal detail'))
    }
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    if (stage === 'begin') {
      search.controlCharacterSearch.mockRejectedValueOnce(new Error('internal detail'))
    }

    if (stage === 'frame') {
      readCaptureFrame.mockRejectedValueOnce(new Error('internal detail'))
    }

    if (stage === 'ocr') {
      worker.recognize.mockRejectedValueOnce(new Error('internal detail'))
    }
    await startRound(hook)
    expect(hook.getCurrent().phase).toBe('failed')
    expect(hook.getCurrent().status).toBe(status)
    expect(report).toHaveBeenCalledWith(code)
    expect(endCalls()).toEqual(
      stage === 'begin' ? [] : [[{ action: 'end', captureId: CAPTURE_ID }]]
    )
    expect(hook.getCurrent().canStartCapture).toBe(true)
    if (stage === 'ocr') {
      expect(worker.terminate).toHaveBeenCalledOnce()
    }
    expect(beginCalls()).toHaveLength(1)
    await startRound(hook)
    expect(hook.getCurrent().phase).toBe('complete')
    expect(api.selectCaptureSource).toHaveBeenCalledExactlyOnceWith('game')
    await hook.unmount()
  }
)

it.each(['stop', 'source', 'unmount'] as const)(
  '%s 뒤 이전 OCR의 늦은 결과는 검색과 화면을 바꾸지 않고 worker를 정리한다',
  async (action) => {
    const previous = captureResources().worker
    const next = captureResources().worker
    const pending = Promise.withResolvers<ReturnType<typeof ocrResult>>()
    previous.recognize
      .mockResolvedValueOnce(ocrResult('첫결과'))
      .mockReturnValueOnce(pending.promise)
    moduleMocks.createPartyOcrWorker.mockResolvedValueOnce(previous).mockResolvedValue(next)
    setSlots(0, 1, 2, 3)
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    await startRound(hook)
    expect(hook.getCurrent().phase).toBe('recognizing')
    expect(api.notifyOcrCandidatesDetected).not.toHaveBeenCalled()
    const signal = moduleMocks.createPartyOcrWorker.mock.calls[0][0] as AbortSignal
    if (action === 'stop') {
      await act(async () => hook.getCurrent().stopCapture())
    }

    if (action === 'source') {
      await act(async () => hook.getCurrent().source.selectSource('other'))
    }

    if (action === 'unmount') {
      await hook.unmount()
    }
    expect(signal.aborted).toBe(true)
    expect(previous.terminate).toHaveBeenCalledOnce()
    expect(search.controlCharacterSearch).toHaveBeenCalledWith({
      action: 'end',
      captureId: CAPTURE_ID
    })
    const state = hook.getCurrent()
    await act(async () => pending.resolve(ocrResult('늦은이름')))
    expect(api.notifyOcrCandidatesDetected).not.toHaveBeenCalled()
    expect(hook.getCurrent().nicknames).toEqual([null, null, null, null])
    expect(hook.getCurrent().status).toBe(state.status)
    expect(previous.recognize).toHaveBeenCalledTimes(2)

    if (action === 'source') {
      expect(state.phase).toBe('selected')
      expect(readCaptureFrame).toHaveBeenCalledOnce()
      expect(moduleMocks.createPartyOcrWorker).toHaveBeenCalledTimes(2)
      expect(next.terminate).not.toHaveBeenCalled()
    }

    if (action !== 'unmount') {
      await hook.unmount()
    }
  }
)

it('인식 중 캡처는 같은 worker로 진행 중인 슬롯 뒤에 새 회차를 인식하고 이전 회차의 남은 슬롯은 건너뛴다', async () => {
  const { worker } = captureResources()
  const pending = Promise.withResolvers<ReturnType<typeof ocrResult>>()
  worker.recognize
    .mockResolvedValueOnce(ocrResult('첫결과'))
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValue(ocrResult('새이름'))
  moduleMocks.createPartyOcrWorker.mockResolvedValue(worker)
  setSlots(0, 1, 2, 3)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  expect(hook.getCurrent().phase).toBe('recognizing')

  await startRound(hook)
  expect(hook.getCurrent().phase).toBe('recognizing')
  expect(worker.recognize).toHaveBeenCalledTimes(2)
  await act(async () => pending.resolve(ocrResult('늦은이름')))

  expect(hook.getCurrent().phase).toBe('complete')
  expect(hook.getCurrent().nicknames).toEqual(['새이름', '새이름', '새이름', '새이름'])
  expect(api.notifyOcrCandidatesDetected.mock.calls.map(([input]) => input.nickname)).toEqual([
    '새이름',
    '새이름',
    '새이름',
    '새이름'
  ])
  expect(worker.recognize).toHaveBeenCalledTimes(6)
  expect(moduleMocks.createPartyOcrWorker).toHaveBeenCalledOnce()
  expect(worker.terminate).not.toHaveBeenCalled()
  await hook.unmount()
})

it('프레임 준비 중 캡처는 회차를 교체하고 늦은 프레임을 폐기한다', async () => {
  const old = captureResources()
  const pendingFrame = Promise.withResolvers<CharacterImage>()
  setSlots(0)
  readCaptureFrame.mockReturnValueOnce(pendingFrame.promise)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  expect(hook.getCurrent().phase).toBe('recognizing')
  await startRound(hook)
  await act(async () => pendingFrame.resolve(old.frame))
  expect(hook.getCurrent().phase).toBe('complete')
  expect(api.notifyOcrCandidatesDetected).toHaveBeenCalledOnce()
  expect(defaultWorker.recognize).toHaveBeenCalledOnce()
  expect(
    search.controlCharacterSearch.mock.calls
      .map(([command]) => command.action)
      .filter((action) => action === 'begin' || action === 'end')
  ).toEqual(['begin', 'end', 'begin'])
  await hook.unmount()
})

it('worker 준비 중 캡처는 회차를 교체하고 새 회차가 준비 중인 worker를 이어 쓴다', async () => {
  const { worker } = captureResources()
  const pendingWorker = Promise.withResolvers<typeof worker>()
  setSlots(0)
  moduleMocks.createPartyOcrWorker.mockReturnValueOnce(pendingWorker.promise)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  expect(hook.getCurrent().phase).toBe('recognizing')
  await startRound(hook)
  await act(async () => pendingWorker.resolve(worker))
  expect(hook.getCurrent().phase).toBe('complete')
  expect(api.notifyOcrCandidatesDetected).toHaveBeenCalledOnce()
  expect(worker.recognize).toHaveBeenCalledOnce()
  expect(moduleMocks.createPartyOcrWorker).toHaveBeenCalledOnce()
  expect(worker.terminate).not.toHaveBeenCalled()
  expect(
    search.controlCharacterSearch.mock.calls
      .map(([command]) => command.action)
      .filter((action) => action === 'begin' || action === 'end')
  ).toEqual(['begin', 'end', 'begin'])
  await hook.unmount()
})

it('검색 시작 대기 중 캡처는 무시하고 begin 완료 뒤 같은 회차를 이어간다', async () => {
  setSlots(0)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  const begin = Promise.withResolvers<SearchCommandResult>()
  search.controlCharacterSearch.mockImplementationOnce((command: SearchControl) => {
    expect(command.action).toBe('begin')
    currentSearch = searchSnapshot({ revision: currentSearch.revision + 1 })

    return begin.promise
  })
  await startRound(hook)
  const round = hook.getCurrent().round
  expect(readCaptureFrame).not.toHaveBeenCalled()
  await startRound(hook)
  expect(beginCalls()).toHaveLength(1)
  expect(readCaptureFrame).not.toHaveBeenCalled()
  expect(hook.getCurrent().round).toBe(round)
  expect(hook.getCurrent().phase).toBe('recognizing')
  expect(hook.getCurrent().canStartCapture).toBe(false)
  await act(async () => begin.resolve({ ok: true, snapshot: currentSearch }))
  expect(readCaptureFrame).toHaveBeenCalledExactlyOnceWith(CAPTURE_ID)
  expect(hook.getCurrent().round).toBe(round)
  expect(hook.getCurrent().phase).toBe('complete')
  expect(search.controlCharacterSearch).not.toHaveBeenCalledWith({
    action: 'end',
    captureId: CAPTURE_ID
  })
  await hook.unmount()
})

it('검색 시작을 기다리며 전체 비우기를 하면 늦은 시작을 종료하고 대기 중 직접 조회를 버린다', async () => {
  const begin = Promise.withResolvers<SearchCommandResult>()
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  search.controlCharacterSearch.mockImplementationOnce((command: SearchControl) => {
    expect(command.action).toBe('begin')
    currentSearch = searchSnapshot({ revision: currentSearch.revision + 1 })

    return begin.promise
  })
  await startRound(hook)
  await act(async () => hook.getCurrent().search.lookupSlot(1, '이전이름', 'cain'))
  expect(hook.getCurrent().search.slots[1].state).toBe('pending')

  await act(async () => hook.getCurrent().clearResults())
  await act(async () => begin.resolve({ ok: true, snapshot: currentSearch }))

  expect(hook.getCurrent().phase).toBe('selected')
  expect(hook.getCurrent().source.sourceReady).toBe(true)
  expectClearedSearch(hook.getCurrent())
  expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
  expect(readCaptureFrame).not.toHaveBeenCalled()
  expect(search.controlCharacterSearch).not.toHaveBeenCalledWith(
    expect.objectContaining({ action: 'lookup' })
  )
  beginNextCapture(NEXT_CAPTURE_ID)
  await startRound(hook)
  expect(readCaptureFrame).toHaveBeenCalledExactlyOnceWith(NEXT_CAPTURE_ID)
  await hook.unmount()
})

it('완료 뒤 창 변경은 검색과 이름을 지우고 새 창만 등록한다', async () => {
  setSlots(0)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  await act(async () => hook.getCurrent().source.selectSource('other'))
  expect(hook.getCurrent().phase).toBe('selected')
  expect(hook.getCurrent().nicknames).toEqual([null, null, null, null])
  expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
  expect(readCaptureFrame).toHaveBeenCalledOnce()
  expect(api.selectCaptureSource).toHaveBeenLastCalledWith('other')
  await hook.unmount()
})

it('StrictMode 재마운트 뒤 선택, 회차와 종료 정리를 수행한다', async () => {
  setSlots(0)
  const hook = await renderPartyCaptureHook(true)
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await act(async () => hook.getCurrent().startRound())
  expect(hook.getCurrent().phase).toBe('complete')
  expect(readCaptureFrame).toHaveBeenCalledOnce()
  await hook.unmount()
  expect(api.selectCaptureSource).toHaveBeenLastCalledWith('')
})

it.each(['resolve', 'reject'] as const)(
  'unmount 뒤 늦은 worker 준비 %s는 결과나 진단을 남기지 않는다',
  async (outcome) => {
    const report = vi.spyOn(diagnostics, 'reportRuntimeDiagnostic')
    const { worker } = captureResources()
    const pending = Promise.withResolvers<typeof worker>()
    moduleMocks.createPartyOcrWorker.mockReturnValueOnce(pending.promise)
    setSlots(0)
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    await startRound(hook)
    expect(moduleMocks.createPartyOcrWorker).toHaveBeenCalledOnce()
    await hook.unmount()
    await act(async () => {
      if (outcome === 'resolve') {
        pending.resolve(worker)
      } else {
        pending.reject(new Error('late worker failure'))
      }
    })
    expect(worker.terminate).toHaveBeenCalledTimes(outcome === 'resolve' ? 1 : 0)
    expect(worker.recognize).not.toHaveBeenCalled()
    expect(api.notifyOcrCandidatesDetected).not.toHaveBeenCalled()
    expect(report).not.toHaveBeenCalled()
  }
)

it.each(['failed', 'rejected'] as const)(
  '두 번째 슬롯 OCR 실패 시 뒤 슬롯이 %s여도 검색을 통지하지 않고 실패로 끝낸다',
  async (laterResult) => {
    const report = vi.spyOn(diagnostics, 'reportRuntimeDiagnostic')
    const { worker } = captureResources()
    worker.recognize
      .mockRejectedValue(new Error('Worker unavailable'))
      .mockResolvedValueOnce(ocrResult(' 원문 '))
      .mockRejectedValueOnce(new Error('Second slot failed'))
    if (laterResult === 'rejected') {
      worker.recognize.mockResolvedValueOnce(ocrResult('  '))
    }
    moduleMocks.createPartyOcrWorker.mockResolvedValue(worker)
    setSlots(0, 1, 2, 3)
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    await startRound(hook)

    expect(worker.recognize).toHaveBeenCalledTimes(4)
    expect(api.notifyOcrCandidatesDetected).not.toHaveBeenCalled()
    expect(report).toHaveBeenCalledExactlyOnceWith('OCR_FAILED')
    expect(hook.getCurrent().phase).toBe('failed')
    expect(hook.getCurrent().status).toBe(WEB_CAPTURE_TEXTS.partyOcrFailed)
    expect(hook.getCurrent().nicknames).toEqual([null, null, null, null])
    expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
    expect(worker.terminate).toHaveBeenCalledOnce()
    await hook.unmount()
  }
)

it('검색 event를 구독한 뒤 read하고 unmount에서 그 구독을 해제한다', async () => {
  const unsubscribe = vi.fn()
  search.onCharacterSearchChanged.mockReturnValue(unsubscribe)
  const hook = await renderPartyCaptureHook()
  expect(search.onCharacterSearchChanged).toHaveBeenCalledOnce()
  expect(search.controlCharacterSearch.mock.calls[0]).toEqual([{ action: 'read' }])
  expect(search.onCharacterSearchChanged.mock.invocationCallOrder[0]).toBeLessThan(
    search.controlCharacterSearch.mock.invocationCallOrder[0]
  )
  expect(unsubscribe).not.toHaveBeenCalled()
  await hook.unmount()
  expect(unsubscribe).toHaveBeenCalledOnce()
})

it.each(['pending', 'failed'] as const)(
  '검색 상태 동기화가 %s이면 창 선택 뒤 캡처에도 begin을 보내지 않는다',
  async (readState) => {
    const read = Promise.withResolvers<SearchCommandResult>()
    search.controlCharacterSearch.mockReturnValueOnce(read.promise)
    const hook = await renderPartyCaptureHook()
    if (readState === 'failed') {
      await act(async () => read.reject(new Error('Synthetic initial read failure')))
    }
    await act(async () => hook.getCurrent().source.selectSource('game'))
    await startRound(hook)
    expect(hook.getCurrent().phase).toBe('failed')
    expect(search.controlCharacterSearch).toHaveBeenCalledExactlyOnceWith({ action: 'read' })
    expect(readCaptureFrame).not.toHaveBeenCalled()
    expect(defaultWorker.recognize).not.toHaveBeenCalled()
    await hook.unmount()
  }
)

it.each(['stop', 'source', 'unmount'] as const)(
  '%s 뒤 늦은 begin 성공은 그 capture ID만 end하고 프레임 읽기를 시작하지 않는다',
  async (action) => {
    const begin = Promise.withResolvers<SearchCommandResult>()
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    search.controlCharacterSearch.mockReturnValueOnce(begin.promise)
    await startRound(hook)
    if (action === 'stop') {
      await act(async () => hook.getCurrent().stopCapture())
    }

    if (action === 'source') {
      await act(async () => hook.getCurrent().source.selectSource('other'))
    }

    if (action === 'unmount') {
      await hook.unmount()
    }
    await act(async () => begin.resolve({ ok: true, snapshot: searchSnapshot() }))
    expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
    expect(readCaptureFrame).not.toHaveBeenCalled()
    expect(defaultWorker.recognize).not.toHaveBeenCalled()
    if (action !== 'unmount') {
      await hook.unmount()
    }
  }
)

it.each(['ended', 'other capture'] as const)(
  'begin 응답보다 새로운 %s snapshot이 먼저 오면 늦은 ID로 프레임 읽기를 시작하지 않는다',
  async (transition) => {
    const begin = Promise.withResolvers<SearchCommandResult>()
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    search.controlCharacterSearch.mockReturnValueOnce(begin.promise)
    await startRound(hook)
    const captureId = transition === 'ended' ? null : NEXT_CAPTURE_ID
    await emit(searchSnapshot({ captureId, revision: 2 }))
    await act(async () =>
      begin.resolve({ ok: true, snapshot: searchSnapshot({ captureId: CAPTURE_ID, revision: 1 }) })
    )
    expect(readCaptureFrame).not.toHaveBeenCalled()
    expect(defaultWorker.recognize).not.toHaveBeenCalled()
    expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
    await hook.unmount()
  }
)

it.each(['older end', 'newer same capture'] as const)(
  '%s snapshot은 유효한 begin의 프레임 읽기를 취소하지 않는다',
  async (transition) => {
    const begin = Promise.withResolvers<SearchCommandResult>()
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    search.controlCharacterSearch.mockReturnValueOnce(begin.promise)
    await startRound(hook)
    const isOlderEnd = transition === 'older end'
    await emit(
      searchSnapshot({ captureId: isOlderEnd ? null : CAPTURE_ID, revision: isOlderEnd ? 1 : 3 })
    )
    await act(async () =>
      begin.resolve({ ok: true, snapshot: searchSnapshot({ captureId: CAPTURE_ID, revision: 2 }) })
    )
    expect(readCaptureFrame).toHaveBeenCalledExactlyOnceWith(CAPTURE_ID)
    expect(moduleMocks.createPartyOcrWorker).toHaveBeenCalledOnce()
    expect(endCalls()).toEqual([])
    await act(async () => hook.getCurrent().stopCapture())
    expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
    await hook.unmount()
  }
)

it('중지한 회차의 늦은 프레임 읽기 실패는 새 회차의 검색을 끝내지 않는다', async () => {
  setSlots(0)
  const oldFrame = Promise.withResolvers<CharacterImage>()
  readCaptureFrame.mockReturnValueOnce(oldFrame.promise)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  await act(async () => hook.getCurrent().stopCapture())
  await act(async () => hook.getCurrent().source.selectSource('game'))
  beginNextCapture(NEXT_CAPTURE_ID)
  await startRound(hook)
  expect(readCaptureFrame).toHaveBeenLastCalledWith(NEXT_CAPTURE_ID)
  await act(async () => oldFrame.reject(new Error('Synthetic old frame failure')))
  expect(endCalls()).toEqual([[{ action: 'end', captureId: CAPTURE_ID }]])
  expect(hook.getCurrent().phase).toBe('complete')
  await act(async () => hook.getCurrent().stopCapture())
  expect(endCalls()).toEqual([
    [{ action: 'end', captureId: CAPTURE_ID }],
    [{ action: 'end', captureId: NEXT_CAPTURE_ID }]
  ])
  await hook.unmount()
})

it('취소한 회차의 begin 응답이 유실된 뒤 read가 새 capture를 찾아도 그 ID를 end하지 않는다', async () => {
  const previous = Promise.withResolvers<SearchCommandResult>()
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  search.controlCharacterSearch.mockReturnValueOnce(previous.promise)
  await startRound(hook)
  await act(async () => hook.getCurrent().stopCapture())
  await act(async () => hook.getCurrent().source.selectSource('game'))
  beginNextCapture(NEXT_CAPTURE_ID)
  await startRound(hook)
  await emit(currentSearch)
  await act(async () => previous.reject(new Error('Synthetic old begin response loss')))
  expect(search.controlCharacterSearch).toHaveBeenLastCalledWith({ action: 'read' })
  expect(endCalls()).toEqual([])
  expect(readCaptureFrame).toHaveBeenCalledExactlyOnceWith(NEXT_CAPTURE_ID)
  await act(async () => hook.getCurrent().stopCapture())
  expect(endCalls()).toEqual([[{ action: 'end', captureId: NEXT_CAPTURE_ID }]])
  await hook.unmount()
})

it('OCR 통지 응답이 유실되면 read로만 확인하고 같은 통지를 다시 보내지 않는다', async () => {
  setSlots(0)
  const { worker } = captureResources()
  const recognition = Promise.withResolvers<ReturnType<typeof ocrResult>>()
  worker.recognize.mockReturnValueOnce(recognition.promise)
  moduleMocks.createPartyOcrWorker.mockResolvedValue(worker)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  const completed = searchSnapshot({
    revision: 10,
    slots: [
      searchSlot({ nickname: 'Alice', state: 'success', rows: [searchRow] }),
      ...searchSnapshot().slots.slice(1)
    ]
  })
  api.notifyOcrCandidatesDetected.mockRejectedValueOnce(new Error('Synthetic notification loss'))
  search.controlCharacterSearch.mockResolvedValueOnce({ ok: true, snapshot: completed })
  const before = search.controlCharacterSearch.mock.calls.length
  await act(async () => recognition.resolve(ocrResult('Alice')))
  expect(search.controlCharacterSearch.mock.calls.slice(before)).toEqual([[{ action: 'read' }]])
  expect(api.notifyOcrCandidatesDetected).toHaveBeenCalledOnce()
  expect(hook.getCurrent().search.slots[0]).toEqual(completed.slots[0])
  await hook.unmount()
})

it.each(['새 회차', '중지', '창 변경', '전체 비우기'] as const)(
  '회차를 마친 뒤 %s는 직접 조회한 카드와 누른 후보까지 파티 네 카드를 비운다',
  async (action) => {
    acceptLookups()
    setSlots(0)
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    await startRound(hook)
    await emit(withSlot(ocrSlotWithChoices(0)))
    await act(async () => hook.getCurrent().search.pickCandidate(0, 'siroco'))
    await act(async () => hook.getCurrent().search.lookupSlot(1, '직접이름', 'cain'))
    const before = hook.getCurrent().search
    expect(before.slots.map((slot) => slot.selected?.serverId ?? null)).toEqual([
      'siroco',
      'cain',
      null,
      null
    ])
    expect(before.manualSlots).toEqual([true, true, false, false])
    expect(before.candidatePickers[0]?.shownServerId).toBe('siroco')

    if (action === '새 회차') {
      readCaptureFrame.mockReturnValueOnce(new Promise(() => {}))
      await startRound(hook)
      expect(hook.getCurrent().phase).toBe('recognizing')
    } else if (action === '중지') {
      await act(async () => hook.getCurrent().stopCapture())
    } else if (action === '창 변경') {
      await act(async () => hook.getCurrent().source.selectSource('other'))
    } else {
      await act(async () => {
        hook.getCurrent().seats.swapSeats(0, 1)
      })
      const completed = hook.getCurrent()
      expect(completed.lastCompletedAt).not.toBeNull()
      expect(completed.seats.seatOrder).toEqual([1, 0, 2, 3])
      await act(async () => hook.getCurrent().clearResults())

      const cleared = hook.getCurrent()
      expect(cleared.source.selectedSourceId).toBe('game')
      expect(cleared.source.sourceReady).toBe(true)
      expect(cleared.search.ready).toBe(true)
      expect(cleared.nicknames).toEqual([null, null, null, null])
      expect(cleared.lastCompletedAt).toBeNull()
      expect(cleared.status).toBe('캡처 버튼을 눌러 파티를 인식해 주세요.')
      expect(cleared.round).toBe(completed.round + 1)
      expect(cleared.startedRounds).toBe(completed.startedRounds)
      expect(cleared.seats.seatOrder).toEqual([0, 1, 2, 3])
      expect(api.selectCaptureSource).toHaveBeenCalledExactlyOnceWith('game')
      expect(defaultWorker.terminate).not.toHaveBeenCalled()
    }

    expectClearedSearch(hook.getCurrent())
    if (action === '전체 비우기') {
      const lookup = '새이름'
      await act(async () => hook.getCurrent().search.lookupSlot(1, lookup, 'cain'))
      expect(hook.getCurrent().search.slots[1]).toMatchObject({
        state: 'success',
        nickname: lookup
      })
    }
    await hook.unmount()
  }
)

it('게임 창을 등록하면 그 전에 창 없이 직접 조회한 카드를 비운다', async () => {
  acceptLookups()
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().search.lookupSlot(1, '직접이름', 'cain'))
  expect(hook.getCurrent().search.slots[1]).toMatchObject({
    state: 'success',
    selectionMethod: 'manual'
  })
  expect(api.selectCaptureSource).not.toHaveBeenCalled()

  await act(async () => hook.getCurrent().source.selectSource('dnf'))

  expect(api.selectCaptureSource).toHaveBeenCalledWith('dnf')
  expectClearedSearch(hook.getCurrent())
  await hook.unmount()
})

it('회차가 실패하면 그 회차 중 직접 조회한 카드를 비운다', async () => {
  acceptLookups()
  setSlots(0)
  const frame = Promise.withResolvers<CharacterImage>()
  readCaptureFrame.mockReturnValueOnce(frame.promise)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  await act(async () => hook.getCurrent().search.lookupSlot(1, '직접이름', 'cain'))
  expect(hook.getCurrent().search.slots[1].state).toBe('success')
  expect(hook.getCurrent().search.manualSlots).toEqual([false, true, false, false])

  await act(async () => frame.reject(new Error('Synthetic frame failure')))

  expect(hook.getCurrent().phase).toBe('failed')
  expectClearedSearch(hook.getCurrent())
  await hook.unmount()
})

it('회차 중 직접 조회한 슬롯은 그 회차의 OCR 결과를 통지하지 않고 직접 조회 결과를 둔다', async () => {
  acceptLookups()
  setSlots(0, 1)
  const frame = Promise.withResolvers<CharacterImage>()
  readCaptureFrame.mockReturnValueOnce(frame.promise)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  await act(async () => hook.getCurrent().search.lookupSlot(0, '직접이름', 'siroco'))

  await act(async () => frame.resolve(captureResources().frame))

  expect(hook.getCurrent().phase).toBe('complete')
  expect(api.notifyOcrCandidatesDetected.mock.calls.map(([input]) => input.slot)).toEqual([1])
  expect(hook.getCurrent().search.slots[0]).toMatchObject({
    state: 'success',
    selectionMethod: 'manual',
    selected: { serverId: 'siroco' }
  })
  await hook.unmount()
})

it.each([
  [
    '거절',
    (begin: PromiseWithResolvers<SearchCommandResult>) =>
      begin.reject(new Error('Synthetic begin failure'))
  ],
  [
    '실패 응답',
    (begin: PromiseWithResolvers<SearchCommandResult>) =>
      begin.resolve({
        ok: false,
        error: { code: 'STALE_SEARCH' },
        snapshot: searchSnapshot({ captureId: null, revision: currentSearch.revision + 1 })
      })
  ]
] as const)(
  '회차 begin을 기다리는 동안 직접 조회한 뒤 begin이 %s로 끝나면 연결 실패 없이 회차 실패와 빈 카드를 보인다',
  async (_outcome, fail) => {
    acceptLookups()
    const begin = Promise.withResolvers<SearchCommandResult>()
    const hook = await renderPartyCaptureHook()
    await act(async () => hook.getCurrent().source.selectSource('game'))
    search.controlCharacterSearch.mockReturnValueOnce(begin.promise)
    await startRound(hook)
    await act(async () => hook.getCurrent().search.lookupSlot(1, '직접이름', 'cain'))
    expect(hook.getCurrent().search.slots[1].state).toBe('pending')

    await act(async () => fail(begin))
    await flushPromises()

    expect(hook.getCurrent().phase).toBe('failed')
    expect(hook.getCurrent().status).toBe(WEB_CAPTURE_TEXTS.partyStartFailed)
    expect(hook.getCurrent().search.connectionFailed).toBe(false)
    expectClearedSearch(hook.getCurrent())
    expect(
      search.controlCharacterSearch.mock.calls.map(([command]) => command.action)
    ).not.toContain('lookup')
    await hook.unmount()
  }
)

it('회차 중 main이 파티 수명을 무효화하면 캡처를 멈추고 늦은 프레임으로 인식하지 않는다', async () => {
  setSlots(0)
  const frame = Promise.withResolvers<CharacterImage>()
  readCaptureFrame.mockReturnValueOnce(frame.promise)
  const hook = await renderPartyCaptureHook()
  await act(async () => hook.getCurrent().source.selectSource('game'))
  await startRound(hook)
  expect(hook.getCurrent().phase).toBe('recognizing')

  await emit(searchSnapshot({ captureId: null, revision: currentSearch.revision + 1 }))

  expect(hook.getCurrent().status).toBe('캡처를 중지했습니다.')
  expect(hook.getCurrent().canStartCapture).toBe(false)
  await act(async () => frame.resolve(captureResources().frame))
  expect(defaultWorker.recognize).not.toHaveBeenCalled()
  expect(api.notifyOcrCandidatesDetected).not.toHaveBeenCalled()
  await hook.unmount()
})

it('붙여 넣은 회차는 창 등록 없이 프레임을 읽어 완료하고, 화면이 사라질 때 띄운 worker를 정리한다', async () => {
  const { frame, worker } = captureResources()
  readCaptureFrame.mockResolvedValue(frame)
  moduleMocks.createPartyOcrWorker.mockResolvedValue(worker)
  setSlots(0)
  worker.recognize.mockResolvedValue(ocrResult('이름0'))
  const hook = await renderPartyCaptureHook()

  await act(async () => hook.getCurrent().startPastedRound())
  for (let attempt = 0; attempt < 20 && hook.getCurrent().phase !== 'complete'; attempt += 1) {
    await flushPromises()
  }

  expect(hook.getCurrent().phase).toBe('complete')
  expect(readCaptureFrame).toHaveBeenCalledExactlyOnceWith(CAPTURE_ID)
  expect(hook.getCurrent().nicknames).toEqual(['이름0', null, null, null])
  expect(hook.getCurrent().startedRounds).toBe(1)
  expect(api.selectCaptureSource).not.toHaveBeenCalled()
  expect(hook.getCurrent().source.sourceReady).toBe(false)
  expect(hook.getCurrent().source.selectedSourceId).toBe('')
  expect(worker.terminate).not.toHaveBeenCalled()

  await hook.unmount()
  expect(worker.terminate).toHaveBeenCalledOnce()
})
