// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  BrowserHostContext,
  ClientHostContext,
  ScreenCaptureProvider,
  WEB_CAPTURE_TEXTS,
  useSearchModeStore
} from '#features/capture-search'
import { createStoryMultisearchHost } from '#pages/multisearch/api/multisearch.fixture'
import { MultisearchBoard } from '#pages/multisearch/MultisearchPage'
import { mockMotionPreference } from '#testing/test-support/motion-preference'
import { MULTISEARCH_ONBOARDING_STORAGE_KEY } from './multisearch-onboarding-storage'
import { resetMultisearchManualEntry } from './multisearch-view-store'

let root: Root
let container: HTMLDivElement

function renderBoard(host = createStoryMultisearchHost()): Promise<void> {
  return act(async () => {
    root.render(
      <BrowserHostContext value={host}>
        <ClientHostContext value={host}>
          <ScreenCaptureProvider texts={WEB_CAPTURE_TEXTS}>
            <MultisearchBoard host={host} />
          </ScreenCaptureProvider>
        </ClientHostContext>
      </BrowserHostContext>
    )
  })
}

function onboardingDialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"]')
}

function findButton(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].find(
    (button) =>
      button.textContent?.trim() === label || button.getAttribute('aria-label')?.trim() === label
  )
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  localStorage.clear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  useSearchModeStore.setState({ searchMode: 'party' })
  resetMultisearchManualEntry()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('첫 방문에서는 예시 영상과 돋움 폰트 안내가 담긴 온보딩 모달을 자동으로 연다', async () => {
  await renderBoard()

  const dialog = onboardingDialog()
  expect(dialog).not.toBeNull()
  expect(dialog?.textContent).toContain('멀티서치 사용 방법')
  expect(dialog?.textContent).toContain('돋움')
  const video = dialog?.querySelector<HTMLVideoElement>('video')
  expect(video?.getAttribute('src')).toBe('/media/multisearch-guide.mp4')
  expect(video?.loop).toBe(true)
  expect(video?.muted).toBe(true)
})

it('시작하기를 누르면 열람 상태를 저장해 다음 방문부터는 자동으로 열지 않는다', async () => {
  await renderBoard()
  expect(onboardingDialog()).not.toBeNull()

  await act(async () => {
    findButton('시작하기')?.click()
  })

  expect(onboardingDialog()).toBeNull()
  expect(localStorage.getItem(MULTISEARCH_ONBOARDING_STORAGE_KEY)).toBe('1')

  await act(async () => root.unmount())
  root = createRoot(container)
  await renderBoard()

  expect(onboardingDialog()).toBeNull()
})

it('이미 본 상태에서도 헤더의 사용 방법 버튼으로 온보딩 모달을 다시 열 수 있다', async () => {
  localStorage.setItem(MULTISEARCH_ONBOARDING_STORAGE_KEY, '1')
  await renderBoard()
  expect(onboardingDialog()).toBeNull()

  await act(async () => {
    findButton('멀티서치 사용 방법')?.click()
  })

  expect(onboardingDialog()?.textContent).toContain('멀티서치 사용 방법')
})

it('localStorage 접근이 막힌 환경에서도 오류 없이 온보딩을 열고 닫는다', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError')
  })

  await renderBoard()
  expect(onboardingDialog()).not.toBeNull()

  await act(async () => {
    findButton('시작하기')?.click()
  })

  expect(onboardingDialog()).toBeNull()
})

it('빈 상태에서는 예시 영상을 자동 재생하고 직접 입력하기를 누르면 표로 전환한다', async () => {
  localStorage.setItem(MULTISEARCH_ONBOARDING_STORAGE_KEY, '1')
  const host = createStoryMultisearchHost()
  const requestScreenShare = vi.fn().mockResolvedValue(null)

  await renderBoard({ ...host, requestScreenShare })

  const stage = container.querySelector('section[aria-label="멀티서치 시작"]')
  expect(stage).not.toBeNull()
  expect(stage?.textContent).toContain('캐릭터를 한 명씩 검색할 필요 없이')
  expect(stage?.textContent).toContain('한 번에 내 공대원을 검색하고 관리해요')
  const video = stage?.querySelector('video')
  expect(video?.getAttribute('aria-label')).toBe('멀티서치 사용 예시 영상')
  expect(video?.getAttribute('src')).toBe('/media/multisearch-guide.mp4')
  expect(video?.getAttribute('poster')).toBe('/media/multisearch-preview.webp')
  expect(video?.autoplay).toBe(true)
  expect(video?.loop).toBe(true)
  expect(video?.muted).toBe(true)
  expect(video?.playsInline).toBe(true)
  expect(video?.controls).toBe(false)
  expect(container.querySelectorAll('tr[aria-label*="번 자리"]')).toHaveLength(0)

  const stageButtons = [...(stage?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
  await act(async () => {
    stageButtons.find((button) => button.textContent?.includes('화면 공유'))?.click()
  })
  expect(requestScreenShare).toHaveBeenCalledOnce()

  await act(async () => {
    stageButtons.find((button) => button.textContent?.trim() === '사용 방법')?.click()
  })
  expect(onboardingDialog()?.textContent).toContain('멀티서치 사용 방법')

  await act(async () => {
    findButton('시작하기')?.click()
  })
  expect(onboardingDialog()).toBeNull()

  await act(async () => {
    stageButtons.find((button) => button.textContent?.trim() === '직접 입력하기')?.click()
  })
  expect(container.querySelector('section[aria-label="멀티서치 시작"]')).toBeNull()
  expect(container.querySelectorAll('tr[aria-label*="번 자리"]')).toHaveLength(4)
})

it('동작 줄이기를 켜면 시작 화면의 예시 영상을 자동 재생하지 않고 포스터를 보여 준다', async () => {
  localStorage.setItem(MULTISEARCH_ONBOARDING_STORAGE_KEY, '1')
  const setReducedMotion = mockMotionPreference()
  setReducedMotion(true)
  await renderBoard()

  const stage = container.querySelector('section[aria-label="멀티서치 시작"]')
  const video = stage?.querySelector('video')
  expect(video?.autoplay).toBe(false)
  expect(video?.controls).toBe(false)
  expect(video?.getAttribute('poster')).toBe('/media/multisearch-preview.webp')
})

it('모바일 화면 공유는 마지막으로 누른 뒤 2초 동안 PC 전용 안내만 표시한다', async () => {
  vi.useFakeTimers()
  localStorage.setItem(MULTISEARCH_ONBOARDING_STORAGE_KEY, '1')
  const matchMedia = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(matchMedia(query), { matches: query === '(width < 768px)' })
  )
  const requestScreenShare = vi.fn().mockResolvedValue(null)
  await renderBoard({ ...createStoryMultisearchHost(), requestScreenShare })
  expect(document.querySelector('[role="dialog"]')).toBeNull()

  const stage = container.querySelector('section[aria-label="멀티서치 시작"]')!
  const share = [...stage.querySelectorAll('button')].find(
    (button) => button.textContent === '화면 공유'
  )!
  const notice = '멀티서치는 PC에서만 이용할 수 있어요.'
  function visibleNotice() {
    return container.querySelector('[role="status"]:not([aria-hidden="true"])')?.textContent
  }

  expect(visibleNotice()).toBeUndefined()
  await act(async () => share.click())
  expect(visibleNotice()).toBe(notice)
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  await act(async () => vi.advanceTimersByTime(1_000))
  await act(async () => share.click())
  await act(async () => vi.advanceTimersByTime(1_000))
  expect(visibleNotice()).toBe(notice)
  await act(async () => vi.advanceTimersByTime(1_000))
  expect(visibleNotice()).toBeUndefined()

  await act(async () => findButton('직접 입력하기')!.click())
  expect(container.querySelector('table[aria-label="파티"]')).not.toBeNull()
  const headerShare = container.querySelector<HTMLButtonElement>(
    'button[aria-label^="화면 공유,"]'
  )!
  await act(async () => headerShare.click())
  expect(visibleNotice()).toBe(notice)
  await act(async () => vi.advanceTimersByTime(2_000))
  expect(visibleNotice()).toBeUndefined()
  expect(requestScreenShare).not.toHaveBeenCalled()
})
