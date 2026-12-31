// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DecodedSkillCode, SkillWindowCatalog } from '#entities/catalog'
import { storyWeaponMasterCatalog } from '#entities/catalog/api/skill-window.fixture'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { server } from '#testing/test-support/msw-server'
import { SKILL_CODE_ONBOARDING_STORAGE_KEY } from './model/onboarding-storage'
import { SkillCodePage } from './SkillCodePage'

const RED = 'r'.repeat(20)
const DECODE = '*/api/skill-codes/decode'
const ids = [1, 2, 3, 4, 5]
const catalog: SkillWindowCatalog = {
  ...storyWeaponMasterCatalog,
  totalSp: 150,
  job: {
    ...storyWeaponMasterCatalog.job,
    advancements: [
      {
        growtype: 1,
        name: '웨펀마스터',
        awakeningNames: ['검성', '검신', '眞 웨펀마스터'],
        slots: ids.map((skillId) => ({ skillId, col: skillId, row: 0, nextSkills: [] })),
        baseLevels: {},
        levelCaps: { 1: 60, 2: 60, 3: 60, 4: 60, 5: 60 }
      }
    ]
  }
}

function decoded(level: number): DecodedSkillCode {
  const picks = ids.map((skillId) => ({ skillId, type: 1 as const }))

  return {
    version: 6,
    jobCode: 1,
    jobId: catalog.job.jobId,
    growtype: 1,
    awakening: 3,
    level: 115,
    totalSp: 150,
    hasMasterContract: true,
    isArena: false,
    skills: [{ id: 1, level }],
    evolutions: picks,
    enhancements: picks,
    quickSlots: Array(14).fill(null),
    chains: null
  }
}

let container: HTMLDivElement
let root: Root
let client: QueryClient

async function renderPage(): Promise<void> {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <SkillCodePage />
      </QueryClientProvider>
    )
  )
}

beforeEach(() => {
  localStorage.clear()
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(
    ...skillWindowHandlers([catalog]),
    http.post(DECODE, () => HttpResponse.json(decoded(10)))
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  localStorage.clear()
  vi.restoreAllMocks()
})

it('빈 상태에서 캐릭터와 코드 입력 예시 영상을 추가 요청 없이 표시한다', async () => {
  const requests: string[] = []
  const record = ({ request }: { request: Request }): void => {
    requests.push(request.url)
  }
  server.events.on('request:start', record)

  try {
    await renderPage()

    expect(container.querySelector('[aria-label="스킬 비교 사용법"]')).not.toBeNull()
    const video = container.querySelector('video')
    expect(video?.getAttribute('src')).toBe('/media/skill-code-guide.mp4')
    expect(video?.getAttribute('poster')).toBe('/media/skill-code-preview.webp')
    expect(requests).toEqual([])
  } finally {
    server.events.removeListener('request:start', record)
  }
})

it('다시 보지 않음을 누르면 영상을 숨기고 다시 열어도 빈 상태를 유지한다', async () => {
  await renderPage()

  const dismiss = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === '다시 보지 않음'
  )
  expect(dismiss).toBeDefined()
  await act(async () => dismiss?.click())

  expect(localStorage.getItem(SKILL_CODE_ONBOARDING_STORAGE_KEY)).toBe('1')
  expect(container.querySelector('[aria-label="스킬 비교 사용법"]')).toBeNull()
  expect(container.querySelector('.site-panel-fill')).not.toBeNull()
  expect(container.textContent).not.toContain('스킬 트리 코드 없음')

  await act(async () => root.unmount())
  root = createRoot(container)
  await renderPage()

  expect(container.querySelector('[aria-label="스킬 비교 사용법"]')).toBeNull()
  expect(container.querySelector('.site-panel-fill')).not.toBeNull()
  expect(container.textContent).not.toContain('스킬 트리 코드 없음')
})

it('실제 코드를 불러오면 영상 대신 불러온 스킬 창을 표시한다', async () => {
  await renderPage()

  expect(container.querySelector('video')).not.toBeNull()

  const input = container.querySelectorAll('input')[0]
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, RED)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => input.form?.requestSubmit())

  await vi.waitFor(() => {
    expect(container.querySelector('video')).toBeNull()
    expect(container.querySelector('[aria-label="스킬 창"]')).not.toBeNull()
  })
})
