// @vitest-environment jsdom
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import { toBlob } from 'html-to-image'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { characterImageUrl } from '#entities/character'
import { useFavoriteCharacterStore } from '#features/favorite-character'
import { useRecentCharacterStore } from '#features/recent-characters'
import { server } from '#testing/test-support/msw-server'
import * as skillCodeApi from './api/skill-code'
import {
  decodedSkillCode as decoded,
  skillCodeCatalog as catalog,
  skillIds as ids
} from './api/skill-code.fixture'
import { SKILL_CODE_ONBOARDING_STORAGE_KEY } from './model/onboarding-storage'
import { SkillCodePage } from './SkillCodePage'

vi.mock('html-to-image', () => ({ toBlob: vi.fn().mockResolvedValue(null) }))

const RED = 'r'.repeat(20)
const BLUE = 'b'.repeat(800)
const DECODE = '*/api/skill-codes/decode'
const CHARACTER_SEARCH = '*/api/characters'
const EXACT_CHARACTER_DETAIL = '*/api/characters/cain/exact'
const OTHER_CHARACTER_DETAIL = '*/api/characters/cain/one'
const SELECTED_CHARACTER_DETAIL = '*/api/characters/bakal/two'
const SELECTED_CHARACTER_URL_PATTERN = '/characters/bakal/two$'

let container: HTMLDivElement
let root: Root
let client: QueryClient
const analytics = vi.fn()
let requests: string[]
let posted: unknown[]

function record({ request }: { request: Request }): void {
  requests.push(request.url)
}

beforeEach(async () => {
  localStorage.setItem(SKILL_CODE_ONBOARDING_STORAGE_KEY, '1')
  vi.stubGlobal('gtag', analytics.mockClear())
  vi.stubGlobal('dataLayer', [])
  requests = []
  posted = []
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.events.on('request:start', record)
  server.use(
    ...skillWindowHandlers([catalog]),
    http.post(DECODE, async ({ request }) => {
      const body = await request.json()
      posted.push(body)
      if (JSON.stringify(body) === JSON.stringify({ code: BLUE })) {
        return HttpResponse.json(
          decoded(13, {
            evolutions: ids.map((skillId) => ({ skillId, type: skillId === 1 ? 2 : 1 })),
            enhancements: [{ skillId: 2, type: 2 }]
          })
        )
      }

      return HttpResponse.json(decoded(10))
    })
  )
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <SkillCodePage />
      </QueryClientProvider>
    )
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  localStorage.clear()
  server.events.removeListener('request:start', record)
  Reflect.deleteProperty(navigator, 'clipboard')
  vi.unstubAllGlobals()
})

function field(side: number): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(
    `input[aria-label*="${side === 0 ? '빨강' : '파랑'}"]`
  )
  if (!input) {
    throw new Error(`입력칸 없음 ${side}`)
  }

  return input
}

function selectedCharacter(side: number): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>(
    `button[aria-label*="${side === 0 ? '빨강' : '파랑'}"][aria-label$="편집"]`
  )
  if (!button) {
    throw new Error(`선택한 캐릭터 없음 ${side}`)
  }

  return button
}

function characterSummary(side: number): HTMLElement {
  const description = selectedCharacter(side).getAttribute('aria-describedby')
  const summary = description && document.getElementById(description)
  if (!summary) {
    throw new Error(`캐릭터 요약 없음 ${side}`)
  }

  return summary
}

async function fill(side: number, text: string): Promise<void> {
  const input = field(side)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function submit(side: number, text: string): Promise<void> {
  await fill(side, text)
  await act(async () => field(side).form?.requestSubmit())
}

async function press(selector: string): Promise<void> {
  const button = container.querySelector<HTMLButtonElement>(selector)
  if (!button) {
    throw new Error(`버튼 없음 ${selector}`)
  }
  await act(async () => button.click())
}

async function waitForText(value: string): Promise<void> {
  await vi.waitFor(() => expect(container.textContent).toContain(value))
}

async function waitForJobName(name: string): Promise<void> {
  await vi.waitFor(() => expect(container.querySelector('strong')?.textContent).toBe(name))
}

function cell(id: number) {
  return container.querySelector(`[data-skill-id="${id}"]`)
}

function expectNoCodeExposure(): void {
  expect(
    container.querySelectorAll(
      'input[data-clarity-mask="true"], button[data-clarity-mask="true"][aria-label$="편집"]'
    )
  ).toHaveLength(2)
  const keys = client
    .getQueryCache()
    .getAll()
    .map(({ queryKey }) => queryKey)
  const sinks = JSON.stringify([
    keys,
    requests,
    location.href,
    localStorage,
    sessionStorage,
    analytics.mock.calls,
    Reflect.get(window, 'dataLayer'),
    container.textContent
  ])
  expect(sinks).not.toContain(RED)
  expect(sinks).not.toContain(BLUE)
}

it.each(['남', '여'])(
  '넨마스터(%s)는 각성 접두어와 기본 직업 없이 성별을 표시한다',
  async (gender) => {
    const jobName = `격투가(${gender})`
    const advancements = catalog.job.advancements.map((advancement) => ({
      ...advancement,
      name: '넨마스터',
      awakeningNames: ['각성', '2차 각성', '眞 넨마스터']
    }))
    server.use(
      ...skillWindowHandlers([{ ...catalog, job: { ...catalog.job, jobName, advancements } }])
    )

    await submit(0, RED)
    await waitForJobName(`넨마스터(${gender})`)
    expect(container.textContent).not.toContain(jobName)
  }
)

it('파랑부터 불러오고 비교, 단일 전환과 개별 지우기에서 코드와 레벨을 구분한다', async () => {
  const copy = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } })
  await fill(1, BLUE)
  expect(requests).toEqual([])
  await submit(1, ` ${BLUE} `)
  await waitForJobName('웨펀마스터')
  expect(cell(1)?.textContent).toBe('13')
  expect(cell(2)?.querySelector('.outline-signal [role="img"]')).not.toBeNull()
  expect(cell(2)?.querySelector('[data-skill-evolution], [data-skill-enhancement]')).toBeNull()
  expect(container.querySelector('button[aria-label$="PNG 다운로드"] .text-signal')).not.toBeNull()
  expectNoCodeExposure()
  await submit(0, RED)
  await waitForText('비교 PNG 다운로드')
  expect(container.textContent).not.toContain('초기화')
  expect(posted).toEqual([{ code: BLUE }, { code: RED }])
  expect(container.querySelector('button[aria-label$="PNG 다운로드"] .rounded-portrait')).toBeNull()
  expectNoCodeExposure()
  expect(cell(1)?.querySelector('[role="group"]')?.ariaLabel).toBe(
    '첫 번째 코드(빨강) 10레벨, 두 번째 코드(파랑) 13레벨'
  )
  expect(cell(1)?.hasAttribute('data-muted')).toBe(false)
  expect(cell(2)?.textContent).toBe('9')
  expect(cell(2)?.hasAttribute('data-muted')).toBe(false)
  expect(cell(3)?.hasAttribute('data-muted')).toBe(false)
  expect(container.querySelectorAll('section[aria-label="스킬 개화"] li')).toHaveLength(10)
  expect(container.querySelectorAll('section[aria-label="스킬 강화"] li')).toHaveLength(6)
  expect(
    container.querySelectorAll('section[aria-label="스킬 개화"] li.text-fg-danger')
  ).toHaveLength(1)
  expect(container.querySelectorAll('section[aria-label="스킬 개화"] li.text-signal')).toHaveLength(
    1
  )
  await press('button[aria-label*="빨강) 보기"]')
  expect(
    container.querySelector('button[aria-label$="PNG 다운로드"] .text-fg-danger')
  ).not.toBeNull()
  expect(cell(1)?.textContent).toBe('10')
  expect(cell(2)?.hasAttribute('data-muted')).toBe(false)
  await press('button[aria-label*="파랑) 복사"]')
  expect(copy).toHaveBeenCalledWith(BLUE)
  await press('button[aria-label*="빨강) 검색어 지우기"]')
  expect(cell(1)?.textContent).toBe('13')
  expect(field(0).value).toBe('')
  expect(field(1).value).toBe(BLUE)
  expectNoCodeExposure()
  await submit(1, RED)
  await vi.waitFor(() => expect(cell(1)?.textContent).toBe('10'))
  expect(
    container.querySelector('button[aria-label*="파랑) 복사"]')?.classList.contains('btn-primary')
  ).toBe(false)
  await press('button[aria-label*="파랑) 복사"]')
  expect(copy).toHaveBeenLastCalledWith(RED)
})

async function expectInvalidCodeDialog(side: number, code: string): Promise<void> {
  await vi.waitFor(() => {
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain('잘못된 스킬 코드에요.')
    expect(dialog?.textContent).not.toContain(code)
  })
  expect(field(side).value).toBe('')
  expect(field(side).getAttribute('aria-invalid')).toBe('false')
  expect(container.querySelector('[role="alert"]')).toBeNull()
}

it.each([13, 19, 801])('%i자 코드는 요청 없이 팝업을 띄우고 입력칸을 비운다', async (length) => {
  const text = 's'.repeat(length)
  await submit(0, text)
  await expectInvalidCodeDialog(0, text)
  expect(requests).toEqual([])
})

it('정확히 일치한 한 명만 조회하고 해시가 없어도 이름을 코드로 다시 보내지 않는다', async () => {
  const name = '가'.repeat(11)
  function character(characterId: string, characterName: string) {
    const identity = { serverId: 'cain', characterId }

    return {
      ...identity,
      characterName,
      serverName: '카인',
      imageUrl: characterImageUrl(identity),
      fame: null,
      score: null
    }
  }
  const match = character('exact', name)
  server.use(
    http.get(CHARACTER_SEARCH, () =>
      HttpResponse.json({ rows: [character('other', name + '가'), match] })
    ),
    http.get(EXACT_CHARACTER_DETAIL, () =>
      HttpResponse.json({ character: match, skillStyle: null })
    )
  )
  await submit(0, ` ${name} `)
  await vi.waitFor(() =>
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('스킬 트리 코드 없음')
  )
  expect(requests.map((url) => new URL(url).pathname)).toEqual([
    '/api/characters',
    '/api/characters/cain/exact'
  ])
  expect(Object.fromEntries(new URL(requests[0]).searchParams)).toEqual({
    serverId: 'all',
    characterName: name,
    limit: '20'
  })
})

it('다른 전직은 거절하고 구버전에 빠진 개화만 비교에서 제외한다', async () => {
  await submit(0, RED)
  await waitForJobName('웨펀마스터')
  server.use(http.post(DECODE, () => HttpResponse.json(decoded(12, { growtype: 2 }))))
  await submit(1, BLUE)
  await waitForText('직업 또는 전직 불일치')
  expect(cell(1)?.textContent).toBe('10')
  expect(container.querySelectorAll('button[aria-label$="복사"]')).toHaveLength(1)
  server.use(
    http.post(DECODE, () => HttpResponse.json(decoded(12, { version: 2, evolutions: null })))
  )
  await submit(1, BLUE)
  await waitForText('구버전 코드, 비교 불가')
  expect(container.querySelector('section[aria-label="스킬 개화"] li')).toBeNull()
  expect(container.querySelectorAll('section[aria-label="스킬 강화"] li')).toHaveLength(10)
  expect(cell(1)?.querySelector('[role="group"]')?.ariaLabel).toContain('12레벨')
  expect(cell(2)?.hasAttribute('data-muted')).toBe(true)
})

it('스킬이 없는 캐릭터는 원문을 표시하지 않고 확인 후 같은 칸을 다시 쓴다', async () => {
  await submit(0, RED)
  await waitForJobName('웨펀마스터')
  const match = candidate('one', '검신')
  server.use(
    http.get(CHARACTER_SEARCH, () => HttpResponse.json({ rows: [match] })),
    http.get(OTHER_CHARACTER_DETAIL, () =>
      HttpResponse.json({ character: match, skillStyle: { hash: BLUE } })
    ),
    http.post(DECODE, () => HttpResponse.json(decoded(7, { skills: [] })), { once: true })
  )
  await submit(1, sharedName)
  const dialog = await vi.waitFor(() => {
    const popup = document.querySelector('[role="dialog"]')
    expect(popup?.textContent).toContain('잘못된 스킬 코드에요.')

    return popup
  })
  expect(dialog?.textContent).toContain('게임 안에서 스킬 코드를 복사해서 붙여넣어 주세요.')
  expect(dialog?.textContent).not.toContain(BLUE)
  expect(dialog?.textContent).not.toContain('네오플 API')
  expect(field(1).value).toBe('')
  expect(cell(1)?.textContent).toBe('10')
  const buttons = dialog?.querySelectorAll('button')
  expect(buttons).toHaveLength(1)
  expect(buttons?.[0]?.textContent).toBe('확인')
  await act(async () => buttons?.[0]?.click())
  await vi.waitFor(() => expect(document.body.contains(dialog)).toBe(false))
  expect(document.activeElement).toBe(field(1))
  expectNoCodeExposure()
  await submit(1, BLUE)
  await waitForText('비교 PNG 다운로드')
})

it('직접 입력한 코드에도 스킬이 없으면 원문 없이 게임 내 코드 복사를 안내한다', async () => {
  server.use(http.post(DECODE, () => HttpResponse.json(decoded(7, { skills: [] }))))
  await submit(0, RED)
  const dialog = () => document.querySelector('[role="dialog"]')
  await vi.waitFor(() =>
    expect(dialog()?.textContent).toContain('게임 안에서 스킬 코드를 복사해서 붙여넣어 주세요.')
  )
  expect(dialog()?.textContent).not.toContain('네오플 API')
  expect(dialog()?.textContent).not.toContain(RED)
  expect(field(0).value).toBe('')
  expect(cell(1)).toBeNull()
})

it.each([{ level: 105 }, { awakening: 2 }, { isArena: true }])(
  '제한된 코드 %j는 비교 없이 단일 보기만 전환한다',
  async (changes) => {
    await submit(0, RED)
    await waitForJobName('웨펀마스터')
    server.use(http.post(DECODE, () => HttpResponse.json(decoded(7, changes))))
    await submit(1, BLUE)
    await waitForText('비교 불가')
    expect(container.querySelector('[aria-label="보기 전환"]')?.children).toHaveLength(2)
    expect(cell(1)?.querySelector('[role="group"]')).toBeNull()
    await press('button[aria-label*="빨강) 보기"]')
    expect(cell(1)?.textContent).toBe('10')
  }
)

it('입력 교체와 개별 지우기가 진행 중인 요청을 취소해 늦은 결과를 버린다', async () => {
  const pending = Promise.withResolvers<Response>()
  const calls: AbortSignal[] = []
  server.use(
    http.post(DECODE, ({ request }) => {
      calls.push(request.signal)

      return pending.promise
    })
  )
  await submit(0, RED)
  await vi.waitFor(() => expect(calls).toHaveLength(1))
  expect(container.querySelector('[role="status"]')?.textContent).toBe('코드 불러오는 중')
  await submit(0, BLUE)
  await vi.waitFor(() => expect(calls).toHaveLength(2))
  expect(calls[0].aborted).toBe(true)
  await fill(1, RED)
  expect(container.textContent).not.toContain('초기화')
  await press('button[aria-label*="빨강) 검색어 지우기"]')
  expect(calls[1].aborted).toBe(true)
  await act(async () => pending.resolve(HttpResponse.json(decoded(10))))
  expect(field(0).value).toBe('')
  expect(field(1).value).toBe(RED)
  expect(container.querySelector('[role="status"]')).toBeNull()
  expect(container.textContent).not.toContain('스킬 트리 코드 없음')
  expect(container.querySelector('[aria-label="스킬 창"]')).toBeNull()
})

it('교체한 코드가 먼저 표시된 뒤 이전 요청이 완료돼도 새 레벨과 복사 대상을 유지한다', async () => {
  // 전송 취소를 지원하지 않는 응답도 화면에서 버리는지 확인한다.
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof skillCodeApi.loadInput>>>()
  const load = vi.spyOn(skillCodeApi, 'loadInput').mockReturnValueOnce(pending.promise)
  const copy = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } })
  try {
    await submit(0, RED)
    await submit(0, BLUE)
    await waitForJobName('웨펀마스터')
    expect(cell(1)?.textContent).toBe('13')
    await act(async () => {
      pending.resolve({
        status: 'loaded',
        text: RED,
        code: RED,
        decoded: decoded(10),
        character: undefined
      })
      await pending.promise
    })
    expect(field(0).value).toBe(BLUE)
    expect(cell(1)?.textContent).toBe('13')
    await press('button[aria-label*="빨강) 복사"]')
    expect(copy).toHaveBeenCalledExactlyOnceWith(BLUE)
  } finally {
    load.mockRestore()
  }
})

it('직업 ID에 원문이 섞인 응답은 카탈로그 요청과 캐시 등록 전에 거절한다', async () => {
  server.use(http.post(DECODE, () => HttpResponse.json(decoded(10, { jobId: `job-${RED}-id` }))))
  await submit(0, RED)
  await waitForText('스킬 창을 받지 못했습니다.')
  expectNoCodeExposure()
  expect(requests.map((url) => new URL(url).pathname)).toEqual(['/api/skill-codes/decode'])
  expect(container.querySelector('button[aria-label$="복사"]')).toBeNull()
})

const sharedName = '캐릭터'

function respondWithNamesakes(): void {
  const matches = [
    { serverId: 'cain', characterId: 'one', serverName: '카인', score: null },
    {
      serverId: 'bakal',
      characterId: 'two',
      serverName: '바칼',
      score: { calculator: 'buff', value: 12345 }
    }
  ].map((identity) => ({
    ...identity,
    characterName: sharedName,
    jobName: '귀검사(남)',
    jobGrowName: '검신',
    imageUrl: characterImageUrl(identity),
    fame: null
  }))
  server.use(
    http.get(CHARACTER_SEARCH, () => HttpResponse.json({ rows: matches })),
    http.get(OTHER_CHARACTER_DETAIL, () =>
      HttpResponse.json({ character: matches[0], skillStyle: { hash: BLUE } })
    ),
    http.get(SELECTED_CHARACTER_DETAIL, () =>
      HttpResponse.json({
        character: { ...matches[1], fame: 136927 },
        skillStyle: { hash: RED }
      })
    )
  )
}

const savedCharacter = {
  serverId: 'cain',
  characterId: 'one',
  characterName: sharedName,
  adventureName: null,
  guildId: null,
  guildName: null,
  level: 115,
  jobName: '귀검사(남)',
  jobGrowName: '검신',
  fame: null,
  role: null
} as const

function historyPopup(): HTMLElement | null {
  return document.querySelector('[aria-label="최근 본 캐릭터와 즐겨찾기"]')
}

async function openHistory(side: number): Promise<HTMLElement> {
  await act(async () => field(side).focus())

  return vi.waitFor(() => {
    const popup = historyPopup()
    if (!popup) {
      throw new Error('캐릭터 목록이 열리지 않았습니다.')
    }

    return popup
  })
}

function candidate(characterId: string, jobGrowName: string | null, characterName = sharedName) {
  const identity = { serverId: 'cain', characterId }

  return {
    ...identity,
    characterName,
    serverName: '카인',
    imageUrl: characterImageUrl(identity),
    fame: null,
    score: null,
    jobName: '귀검사(남)',
    jobGrowName
  }
}

const RANKINGS = '*/api/world-boss/rankings'
const ranker = {
  jobName: '귀검사(남)',
  jobGrowName: '웨펀마스터',
  rank: 7,
  score: 5000000,
  serverId: 'cain',
  characterId: 'a'.repeat(32),
  characterName: '랭커'
}

function rankingQueries(): URLSearchParams[] {
  return requests
    .filter((url) => url.includes('/world-boss/rankings'))
    .map((url) => new URL(url).searchParams)
}

async function openRankings(side: number): Promise<HTMLElement> {
  const popup = await openHistory(side)
  const [recent, rankings] = popup.querySelectorAll<HTMLButtonElement>('[role="tab"]')
  expect(recent.getAttribute('aria-selected')).toBe('true')
  expect(rankings.textContent).toBe('월드보스 Top 10')
  await act(async () => rankings.click())

  return popup
}

function expectRanker(popup: HTMLElement, rank: number, name: string): HTMLButtonElement {
  const button = popup.querySelector<HTMLButtonElement>('ol button:enabled')
  if (!button) {
    throw new Error('선택할 수 있는 랭커가 없습니다.')
  }
  const place = button.closest('li')?.querySelector('.world-boss-place')
  expect(place?.textContent?.trim()).toBe(`순위 ${rank}`)
  expect(button.textContent?.trim()).toBe(name)

  return button
}

it.each([0, 1])(
  '빈 목록의 %i번 칸에서 전체 순위로 캐릭터를 고르면 반대쪽은 해당 전직 순위를 받는다',
  async (side) => {
    const match = candidate(ranker.characterId, '검신', ranker.characterName)
    const entries = [
      { ...ranker, characterId: null, characterName: '미연결', rank: 2 },
      { ...ranker, serverId: 'unknown', characterName: '서버없음', rank: 3 },
      ranker
    ]
    server.use(
      http.get(RANKINGS, ({ request }) =>
        HttpResponse.json({
          weekStart: '2026-12-24',
          entries: new URL(request.url).search
            ? [{ ...ranker, characterName: '전직랭커' }]
            : entries
        })
      ),
      http.get(`*/api/characters/cain/${ranker.characterId}`, () =>
        HttpResponse.json({ character: match, skillStyle: { hash: BLUE } })
      )
    )
    const popup = await openRankings(side)
    await vi.waitFor(() => expect(popup.querySelectorAll('ol li')).toHaveLength(3))
    expect(rankingQueries().map(String)).toEqual([''])
    expect(popup.querySelectorAll('ol button:disabled')).toHaveLength(2)
    expect(popup.querySelector('ol a')).toBeNull()
    const button = expectRanker(popup, 3, '랭커')
    await act(async () => button.click())
    await waitForJobName('웨펀마스터')
    expect(characterSummary(side).textContent).toContain('랭커')
    expect(field(1 - side).value).toBe('')
    expect(
      requests.filter((url) => url.includes('/characters')).map((url) => new URL(url).pathname)
    ).toEqual([`/api/characters/cain/${ranker.characterId}`])
    const other = await openRankings(1 - side)
    await vi.waitFor(() => expectRanker(other, 7, '전직랭커'))
    expect(Object.fromEntries(rankingQueries()[1])).toEqual({
      jobName: '귀검사(남)',
      jobGrowName: '웨펀마스터'
    })
    expectNoCodeExposure()
  }
)

it.each([0, 1])(
  '코드가 있는 %i번 칸을 지우면 반대쪽의 늦은 전직 순위가 전체 목록을 덮지 않는다',
  async (side) => {
    const pending = Promise.withResolvers<Response>()
    const started = Promise.withResolvers<AbortSignal>()
    server.use(
      http.get(RANKINGS, ({ request }) => {
        if (new URL(request.url).search) {
          started.resolve(request.signal)

          return pending.promise
        }

        return HttpResponse.json({ weekStart: '2026-12-24', entries: [ranker] })
      })
    )
    await submit(side, RED)
    await waitForJobName('웨펀마스터')
    const popup = await openRankings(1 - side)
    const signal = await started.promise
    expect(Object.fromEntries(rankingQueries()[0])).toEqual({
      jobName: '귀검사(남)',
      jobGrowName: '웨펀마스터'
    })
    expect(popup.querySelector('[aria-busy="true"]')).not.toBeNull()
    await fill(side, '')
    await vi.waitFor(() => expectRanker(popup, 1, '랭커'))
    expect(signal.aborted).toBe(true)
    expect(rankingQueries()[1].size).toBe(0)
    await act(async () => pending.resolve(HttpResponse.json({ weekStart: null, entries: [] })))
    expectRanker(popup, 1, '랭커')
    expectNoCodeExposure()
  }
)

it('저장 목록과 빈 월드보스 순위를 전환해도 즐겨찾기를 유지한다', async () => {
  await act(async () => {
    useRecentCharacterStore.getState().addRecentCharacter(savedCharacter)
    useFavoriteCharacterStore
      .getState()
      .addFavoriteCharacter({ ...savedCharacter, characterName: '즐겨찾기1' })
  })
  const popup = await openHistory(0)
  expect(rankingQueries()).toEqual([])
  const [recent, rankings] = popup.querySelectorAll<HTMLButtonElement>('[role="tab"]')
  await act(async () => rankings.click())
  await vi.waitFor(() => expect(popup.textContent).toContain('랭킹 데이터가 없습니다.'))
  expect(popup.textContent).toContain('즐겨찾기1')
  expect(popup.querySelector('[aria-label$="최근 목록에서 지우기"]')).toBeNull()
  await act(async () => recent.click())
  expect(popup.querySelector('[aria-label$="최근 목록에서 지우기"]')).not.toBeNull()
  expect(popup.textContent).toContain('즐겨찾기1')
})

it('순위 요청 실패 시 응답 본문을 노출하지 않고 최근 목록으로 돌아갈 수 있다', async () => {
  server.use(http.get(RANKINGS, () => new HttpResponse(RED, { status: 503 })))
  const popup = await openRankings(1)
  await vi.waitFor(() =>
    expect(popup.querySelector('[role="alert"]')?.textContent).toContain(
      '캐릭터 목록을 불러오지 못했습니다'
    )
  )
  expect(popup.textContent).not.toContain(RED)
  await act(async () => popup.querySelector<HTMLButtonElement>('[role="tab"]')?.click())
  expect(popup.textContent).toContain('최근 본 캐릭터가 없습니다.')
  expectNoCodeExposure()
})

it.each([0, 1])(
  '코드를 %i번 칸에 넣으면 반대쪽에서 같은 전직의 동명이인만 보여 준다',
  async (side) => {
    const rows = [
      candidate('other', '眞 버서커'),
      candidate('one', '웨펀마스터'),
      candidate('two', '검성'),
      candidate('three', '검신'),
      candidate('four', '眞웨펀마스터'),
      candidate('five', '진 웨펀마스터'),
      candidate('prefix', '검성', '캐릭터1'),
      candidate('unknown', null)
    ]
    server.use(http.get(CHARACTER_SEARCH, () => HttpResponse.json({ rows })))
    await submit(side, RED)
    await waitForJobName('웨펀마스터')
    await submit(1 - side, sharedName)
    const cards = () => document.querySelectorAll('[role="dialog"] li button')
    await vi.waitFor(() => expect(cards()).toHaveLength(5))
    const names = [...cards()].map((card) => card.textContent)
    for (const [index, name] of [
      '웨펀마스터',
      '검성',
      '검신',
      '웨펀마스터',
      '진 웨펀마스터'
    ].entries()) {
      expect(names[index]).toContain(name)
      expect(names[index]).not.toContain('캐릭터1')
    }
    expect(requests.filter((url) => url.includes('/characters/'))).toEqual([])
    await fill(side, '')
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
    await submit(1 - side, sharedName)
    await vi.waitFor(() => expect(cards()).toHaveLength(7))
    expect(cards()[0].textContent).toContain('버서커')
  }
)

it.each([sharedName, '캐릭터1'])(
  '다른 전직을 뺀 뒤 남은 %s 한 명만 자동으로 불러온다',
  async (name) => {
    const match = candidate('one', '검신', name)
    const rows = [candidate('other', '버서커'), match, candidate('unknown', null, '캐릭터2')]
    server.use(
      http.get(CHARACTER_SEARCH, () => HttpResponse.json({ rows })),
      http.get(OTHER_CHARACTER_DETAIL, () =>
        HttpResponse.json({ character: match, skillStyle: { hash: BLUE } })
      )
    )
    await submit(1, RED)
    await waitForJobName('웨펀마스터')
    await submit(0, sharedName)
    await waitForText('비교 PNG 다운로드')
    expect(characterSummary(0).textContent).toContain(name)
    expect(
      requests.filter((url) => url.includes('/characters/')).map((url) => new URL(url).pathname)
    ).toEqual(['/api/characters/cain/one'])
    expectNoCodeExposure()
  }
)

it('캐릭터로 정한 전직과 일치하는 후보가 없으면 상세 조회 없이 빈 결과를 표시한다', async () => {
  const match = candidate('one', '검신')
  server.use(
    http.get(CHARACTER_SEARCH, () => HttpResponse.json({ rows: [match] })),
    http.get(OTHER_CHARACTER_DETAIL, () =>
      HttpResponse.json({ character: match, skillStyle: { hash: BLUE } })
    )
  )
  await submit(0, sharedName)
  await waitForJobName('웨펀마스터')
  server.use(
    http.get(CHARACTER_SEARCH, () => HttpResponse.json({ rows: [candidate('other', '버서커')] }))
  )
  await submit(1, sharedName)
  await waitForText('캐릭터를 찾지 못했습니다.')
  expect(requests.filter((url) => url.includes('/characters/'))).toHaveLength(1)
  expect(posted).toEqual([{ code: BLUE }])
})

it('반대쪽 코드가 먼저 도착하면 이전 이름 검색을 취소하고 입력을 보존한다', async () => {
  const pending = Promise.withResolvers<Response>()
  const started = Promise.withResolvers<AbortSignal>()
  server.use(
    http.get(CHARACTER_SEARCH, ({ request }) => {
      started.resolve(request.signal)

      return pending.promise
    })
  )
  await submit(1, sharedName)
  const signal = await started.promise
  await submit(0, RED)
  await waitForJobName('웨펀마스터')
  expect(signal.aborted).toBe(true)
  await act(async () =>
    pending.resolve(HttpResponse.json({ rows: [candidate('other', '버서커')] }))
  )
  expect(field(1).value).toBe(sharedName)
  expect(field(1).form?.querySelector('button')?.disabled).toBe(false)
  expect(requests.filter((url) => url.includes('/characters/'))).toHaveLength(0)
  expect(document.querySelector('[role="dialog"]')).toBeNull()
})

it('카탈로그가 늦거나 실패해도 이름과 저장 목록으로 다른 전직을 고를 수 없다', async () => {
  async function expectNameSearchBlocked(): Promise<void> {
    const form = field(1).form
    expect(form?.querySelector('button')?.disabled).toBe(true)
    expect(historyPopup()).toBeNull()
    await act(async () => form?.requestSubmit())
    expect(requests.some((url) => url.includes('/characters'))).toBe(false)
  }

  const pending = Promise.withResolvers<Response>()
  server.use(http.get('*/skilltab/skilltab.v3.json', () => pending.promise))
  await submit(0, RED)
  await vi.waitFor(() =>
    expect(container.querySelector('button[aria-label$="복사"]')).not.toBeNull()
  )
  await fill(1, sharedName)
  await act(async () => field(1).focus())
  await expectNameSearchBlocked()
  await act(async () => pending.resolve(new HttpResponse(null, { status: 404 })))
  await waitForText('스킬 창을 받지 못했습니다.')
  await expectNameSearchBlocked()
  await submit(1, BLUE)
  await vi.waitFor(() => expect(posted).toEqual([{ code: RED }, { code: BLUE }]))
  expect(requests.some((url) => url.includes('/characters'))).toBe(false)
})

it('저장 목록은 전직을 먼저 걸러 즐겨찾기 다섯 행을 채우고 기준을 지우면 원본 순서로 돌아온다', async () => {
  await act(async () => {
    for (let index = 1; index <= 6; index++) {
      const character = {
        ...savedCharacter,
        characterId: String(index),
        characterName: `캐릭터${index}`,
        jobGrowName: index === 6 ? '버서커' : '검성'
      }
      useRecentCharacterStore.getState().addRecentCharacter(character)
      useFavoriteCharacterStore.getState().addFavoriteCharacter(character)
    }
  })
  const recent = structuredClone(useRecentCharacterStore.getState().recentCharacters)
  const favorites = structuredClone(useFavoriteCharacterStore.getState().favoriteCharacters)
  await submit(1, RED)
  await waitForJobName('웨펀마스터')
  const popup = await openHistory(0)
  const characterNamePattern = /캐릭터\d+/u
  const names = () =>
    [...popup.querySelectorAll('section')].map((section) =>
      [...section.querySelectorAll('[data-search-history-item]')].map(
        (item) => item.textContent?.match(characterNamePattern)?.[0]
      )
    )
  const filtered = ['캐릭터5', '캐릭터4', '캐릭터3', '캐릭터2', '캐릭터1']
  expect(names()).toEqual([filtered, filtered])
  await fill(1, '')
  expect(names()).toEqual([
    ['캐릭터6', ...filtered],
    ['캐릭터6', ...filtered.slice(0, 4)]
  ])
  expect(useRecentCharacterStore.getState().recentCharacters).toEqual(recent)
  expect(useFavoriteCharacterStore.getState().favoriteCharacters).toEqual(favorites)
})

it('첫 카드가 화면 위로 벗어난 동안만 빨강과 파랑에 맞는 이름을 표시한다', async () => {
  let report: (bottom: number) => void
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        notify: (
          entries: { isIntersecting: boolean; boundingClientRect: { bottom: number } }[]
        ) => void
      ) {
        report = (bottom) =>
          notify([{ isIntersecting: bottom > 0, boundingClientRect: { bottom } }])
      }

      observe(): void {}

      disconnect(): void {}
    }
  )
  const red = candidate('exact', '검신', '캐릭터가')
  const blue = candidate('one', '검신', '캐릭터나')
  server.use(
    http.get(CHARACTER_SEARCH, () => HttpResponse.json({ rows: [red, blue] })),
    http.get(EXACT_CHARACTER_DETAIL, () =>
      HttpResponse.json({ character: red, skillStyle: { hash: RED } })
    ),
    http.get(OTHER_CHARACTER_DETAIL, () =>
      HttpResponse.json({ character: blue, skillStyle: { hash: BLUE } })
    )
  )
  await submit(0, red.characterName)
  await waitForJobName('웨펀마스터')
  await submit(1, blue.characterName)
  await waitForText('비교 PNG 다운로드')
  const redLabel = '첫 번째 코드(빨강) 캐릭터가'
  const blueLabel = '두 번째 코드(파랑) 캐릭터나'
  expect(container.textContent).not.toContain(redLabel)
  await act(async () => report(-1))
  expect(container.textContent).toContain(redLabel)
  expect(container.textContent).toContain(blueLabel)
  await act(async () => report(1))
  expect(container.textContent).not.toContain(redLabel)
  expect(container.textContent).not.toContain(blueLabel)
})

it('두 칸에서 동명이인을 각각 즐겨찾기와 최근 목록에서 고르면 이름 검색 없이 해당 서버의 코드를 비교한다', async () => {
  respondWithNamesakes()
  await act(async () => {
    useRecentCharacterStore.getState().addRecentCharacter(savedCharacter)
    useFavoriteCharacterStore.getState().addFavoriteCharacter({
      ...savedCharacter,
      serverId: 'bakal',
      characterId: 'two'
    })
  })
  const second = await openHistory(1)
  expect(second.querySelector('a')).toBeNull()
  const [recentItem, favorite] = second.querySelectorAll<HTMLButtonElement>(
    '[data-search-history-item]'
  )
  for (const item of [recentItem, favorite]) {
    await act(async () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
      )
    )
    expect(document.activeElement).toBe(item)
  }
  expect(favorite.textContent).toContain('바칼')
  await act(async () => favorite.click())
  await waitForJobName('웨펀마스터')
  expect(field(0).value).toBe('')
  expect(characterSummary(1).textContent).toContain('바칼')
  expect(historyPopup()).toBeNull()
  expect(posted).toEqual([{ code: RED }])

  const first = await openHistory(0)
  await act(async () => field(0).blur())
  expect(historyPopup()).toBe(first)
  const recent = first.querySelector<HTMLButtonElement>('[data-search-history-item]')
  expect(recent?.textContent).toContain('카인')
  await act(async () => recent?.click())
  await waitForText('비교 PNG 다운로드')
  expect(characterSummary(0).textContent).toContain('카인')
  expect(characterSummary(1).textContent).toContain('바칼')
  expect(posted).toEqual([{ code: RED }, { code: BLUE }])
  expect(cell(1)?.querySelector('[role="group"]')?.ariaLabel).toBe(
    '첫 번째 코드(빨강) 13레벨, 두 번째 코드(파랑) 10레벨'
  )
  expect(
    requests
      .map((url) => new URL(url).pathname)
      .filter((path) => path.startsWith('/api/characters'))
  ).toEqual(['/api/characters/bakal/two', '/api/characters/cain/one'])
  expectNoCodeExposure()
})

it('두 칸 사이에 초점을 옮기면 현재 목록만 열고 Escape로 닫아도 입력을 유지한다', async () => {
  await fill(1, sharedName)
  const first = await openHistory(0)
  expect(first.textContent).toContain('최근 본 캐릭터가 없습니다.')
  await act(async () => field(1).focus())
  await vi.waitFor(() => expect(first.isConnected).toBe(false))
  expect(historyPopup()?.textContent).toContain('즐겨찾기한 캐릭터가 없습니다.')
  const escapeKey = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  await act(async () => field(1).dispatchEvent(escapeKey))
  expect(escapeKey.defaultPrevented).toBe(true)
  expect(historyPopup()).toBeNull()
  expect(field(1).value).toBe(sharedName)
  expect(requests).toEqual([])
})

it('즐겨찾기 변경과 최근 목록 삭제는 캐릭터를 불러오지 않고 직접 입력하면 목록을 닫는다', async () => {
  await act(async () => useRecentCharacterStore.getState().addRecentCharacter(savedCharacter))
  const popup = await openHistory(0)
  expect(popup.textContent).toContain('즐겨찾기한 캐릭터가 없습니다.')
  await act(async () =>
    popup.querySelector<HTMLButtonElement>('[aria-label="즐겨찾기에 더하기"]')?.click()
  )
  expect(useFavoriteCharacterStore.getState().favoriteCharacters).toHaveLength(1)
  await act(async () =>
    popup.querySelector<HTMLButtonElement>('[aria-label$="최근 목록에서 지우기"]')?.click()
  )
  expect(popup.textContent).toContain('최근 본 캐릭터가 없습니다.')
  expect(field(0).value).toBe('')
  expect(historyPopup()).toBe(popup)
  await fill(0, RED)
  await vi.waitFor(() => expect(historyPopup()).toBeNull())
  expect(requests).toEqual([])
  expectNoCodeExposure()
})

it('장비와 서약 아이콘이 같아도 각 세트 이름을 확인하고 선택을 유지한다', async () => {
  const match = candidate('exact', '검신')
  const equipment = '영원히 이어지는 황금향 세트'
  const oath = '이상이 담긴 황금 서약'
  const icon = 'https://skilltab.test/oath-set/16203.png'
  const sets = oathCatalogFixture.setStats.sets.map((set) =>
    set.setId === 16203 ? { ...set, icon } : set
  )
  server.use(
    oathCatalogHandlers.catalog({ ...oathCatalogFixture.setStats, sets }),
    http.get(CHARACTER_SEARCH, () => HttpResponse.json({ rows: [match] })),
    http.get(EXACT_CHARACTER_DETAIL, () =>
      HttpResponse.json({
        character: match,
        skillStyle: { hash: RED },
        equipment: {
          setItemInfo: [{ setItemId: '7f788a703a87d783079b41d0fe6448c9', setItemName: equipment }]
        },
        oath: { setInfo: { setId: 16203, setName: oath } }
      })
    )
  )
  await submit(0, sharedName)
  await waitForJobName('웨펀마스터')
  for (const [label, name] of [
    ['장비 세트', equipment],
    ['서약 세트', oath]
  ]) {
    const selector = `button[aria-label="${label}"]`
    await vi.waitFor(() =>
      expect(container.querySelector<HTMLImageElement>(`${selector} img`)?.src).toBe(icon)
    )
    expect(container.querySelector(selector)?.textContent).toBe('')
    await press(selector)
    await vi.waitFor(() => expect(document.body.textContent).toContain(name))
    expect(characterSummary(0).textContent).toContain(sharedName)
    await press(selector)
  }
  expect(posted).toEqual([{ code: RED }])
})

it('동명이인 카드에서 선택한 캐릭터만 상세 조회하고 코드를 복사한다', async () => {
  respondWithNamesakes()
  const copy = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } })
  await submit(1, sharedName)
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull())
  const cards = document.querySelectorAll<HTMLButtonElement>('[role="dialog"] li button')
  expect(cards).toHaveLength(2)
  expect(cards[1].textContent).toContain('버프 점수')
  expect(cards[1].textContent).toContain('12,345')
  expect(requests).toHaveLength(1)
  await act(async () => cards[1].click())
  await waitForJobName('웨펀마스터')
  const selected = characterSummary(1)
  const link = container.querySelector('a[href="/c/bakal/two"]')
  expect(link?.getAttribute('target')).toBe('_blank')
  expect(link?.closest('button')).toBeNull()
  expect(selected.textContent).toContain(sharedName)
  expect(selected.textContent).toContain('검신')
  expect(selected.textContent).toContain('바칼')
  expect(selected.textContent).toContain('136,927')
  expect(selected.querySelector('img')?.src).toBe(
    characterImageUrl({ serverId: 'bakal', characterId: 'two' })
  )
  expect(container.querySelector('button[aria-label$="파랑) 검색"]')).toBeNull()
  expect(posted).toEqual([{ code: RED }])
  expect(requests.filter((url) => url.includes('/characters/'))).toEqual([
    expect.stringMatching(SELECTED_CHARACTER_URL_PATTERN)
  ])
  await press('button[aria-label*="파랑) 복사"]')
  expect(copy).toHaveBeenCalledExactlyOnceWith(RED)
})

it('모바일 카드는 상세 링크로 열고 지우기를 눌러야 새 캐릭터를 고를 수 있다', async () => {
  const matchMedia = window.matchMedia.bind(window)
  const media = vi
    .spyOn(window, 'matchMedia')
    .mockImplementation((query) =>
      Object.assign(matchMedia(query), { matches: query === '(width < 768px)' })
    )
  onTestFinished(() => media.mockRestore())
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <SkillCodePage key="mobile" />
      </QueryClientProvider>
    )
  )
  respondWithNamesakes()
  await act(async () => useRecentCharacterStore.getState().addRecentCharacter(savedCharacter))
  const popup = await openHistory(0)
  await act(async () =>
    popup.querySelector<HTMLButtonElement>('[data-search-history-item]')?.click()
  )
  await waitForJobName('웨펀마스터')
  const link = container.querySelector('a[href="/c/cain/one"]')
  expect(link?.getAttribute('target')).toBe('_blank')
  expect(link?.getAttribute('aria-label')).toContain(sharedName)
  expect(container.querySelector('button[aria-label$="편집"]')).toBeNull()
  expect(container.querySelector('input[aria-label*="빨강"]')).toBeNull()
  await press('button[aria-label*="빨강) 검색어 지우기"]')
  expect(field(0).value).toBe('')
  expect(document.activeElement).toBe(field(0))
  await vi.waitFor(() => expect(historyPopup()).not.toBeNull())
})

it('이름을 바꾸지 않고 나가면 카드로 돌아가고 지우면 빈 입력칸에 초점을 둔다', async () => {
  respondWithNamesakes()
  await act(async () => useRecentCharacterStore.getState().addRecentCharacter(savedCharacter))
  const popup = await openHistory(0)
  await act(async () =>
    popup.querySelector<HTMLButtonElement>('[data-search-history-item]')?.click()
  )
  await waitForJobName('웨펀마스터')
  await act(async () => selectedCharacter(0).click())
  await act(async () =>
    field(0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  )
  expect(document.activeElement).toBe(selectedCharacter(0))
  await act(async () => selectedCharacter(0).click())
  await act(async () => field(1).focus())
  expect(characterSummary(0).textContent).toContain('카인')
  await press('button[aria-label*="빨강) 검색어 지우기"]')
  expect(field(0).value).toBe('')
  expect(document.activeElement).toBe(field(0))
  await vi.waitFor(() => expect(historyPopup()).not.toBeNull())
  expect(posted).toEqual([{ code: BLUE }])
})

it('동명이인 재검색을 취소하면 서버와 비교, 복사 대상을 유지하고 다른 카드를 고르면 교체한다', async () => {
  respondWithNamesakes()
  const copy = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } })
  await submit(0, BLUE)
  await waitForJobName('웨펀마스터')
  await fill(1, sharedName)
  async function searchAgain(): Promise<NodeListOf<HTMLButtonElement>> {
    await act(async () => field(1).form?.requestSubmit())
    const cards = () => document.querySelectorAll<HTMLButtonElement>('[role="dialog"] li button')
    await vi.waitFor(() => expect(cards()).toHaveLength(2))

    return cards()
  }

  const first = await searchAgain()
  await act(async () => first[1].click())
  await waitForText('비교 PNG 다운로드')
  await act(async () => selectedCharacter(1).click())
  expect(document.activeElement).toBe(field(1))
  expect(field(1).value).toBe(sharedName)
  expect(field(1).selectionStart).toBe(0)
  expect(field(1).selectionEnd).toBe(sharedName.length)
  const second = await searchAgain()
  expect(second[1].getAttribute('aria-current')).toBe('true')
  expect(container.textContent).toContain('비교 PNG 다운로드')
  const close = document.querySelector<HTMLButtonElement>(
    '[role="dialog"] button[aria-label="닫기"]'
  )
  await act(async () => close?.click())
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull())
  expect(container.textContent).toContain('바칼')
  expect(cell(1)?.querySelector('[role="group"]')?.ariaLabel).toContain('10레벨')
  expect(posted).toEqual([{ code: BLUE }, { code: RED }])
  await press('button[aria-label*="파랑) 복사"]')
  expect(copy).toHaveBeenLastCalledWith(RED)
  await act(async () => selectedCharacter(1).click())
  const third = await searchAgain()
  await act(async () => third[0].click())
  await waitForText('카인')
  expect(container.textContent).toContain('비교 PNG 다운로드')
  expect(cell(1)?.textContent).toBe('13')
  await press('button[aria-label*="파랑) 복사"]')
  expect(copy).toHaveBeenLastCalledWith(BLUE)
  await act(async () => selectedCharacter(1).click())
  await fill(1, '다른이름')
  expect(container.textContent).not.toContain('카인')
  expect(container.querySelector('button[aria-label*="파랑) 복사"]')).toBeNull()
  expect(container.textContent).not.toContain('비교 PNG 다운로드')
})

it('디코드 오류 본문을 표시하거나 원문으로 캐릭터를 검색하지 않는다', async () => {
  server.use(
    http.post(DECODE, () => HttpResponse.json({ error: { message: RED } }, { status: 400 }))
  )
  await submit(0, RED)
  await expectInvalidCodeDialog(0, RED)
  expect(container.textContent).not.toContain(RED)
  expect(requests.map((url) => new URL(url).pathname)).toEqual(['/api/skill-codes/decode'])
})

it('디코드 서버 오류는 잘못된 코드로 처리하지 않고 다시 시도할 입력을 유지한다', async () => {
  server.use(http.post(DECODE, () => new HttpResponse(null, { status: 503 })))
  await submit(0, RED)
  await waitForText('스킬 창을 받지 못했습니다.')
  expect(field(0).value).toBe(RED)
  expect(document.querySelector('[role="dialog"]')).toBeNull()
})

function mockCapture(): void {
  vi.mocked(toBlob).mockClear()
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() }
  })
  Object.defineProperty(HTMLImageElement.prototype, 'decode', {
    configurable: true,
    value: () => Promise.resolve()
  })
  onTestFinished(() => {
    Reflect.deleteProperty(document, 'fonts')
    Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
  })
}

async function capturedResult(): Promise<HTMLElement> {
  mockCapture()
  await press('button[aria-label$="PNG 다운로드"]')
  await vi.waitFor(() => expect(toBlob).toHaveBeenCalledTimes(1))
  const [capture] = vi.mocked(toBlob).mock.calls[0]
  if (!(capture instanceof HTMLElement)) {
    throw new Error('스킬 창을 캡처하지 않았다')
  }

  return capture
}

it.each([
  { kind: 'evolutions', title: '스킬 개화' },
  { kind: 'enhancements', title: '스킬 강화' }
] as const)(
  '비교 화면과 PNG에서 레벨이 같아도 $title 선택이 다르면 선명하게 표시한다',
  async ({ kind, title }) => {
    const common = decoded(10, {
      skills: ids.map((id) => ({ id, level: 10 })),
      evolutions: [],
      enhancements: []
    })
    const first = [1, 3, 4].map((skillId) => ({ skillId, type: 1 }))
    const second = [2, 3, 4].map((skillId) => ({ skillId, type: skillId === 3 ? 2 : 1 }))
    server.use(http.post(DECODE, () => HttpResponse.json({ ...common, [kind]: first })))
    await submit(0, RED)
    await waitForJobName('웨펀마스터')
    server.use(http.post(DECODE, () => HttpResponse.json({ ...common, [kind]: second })))
    await submit(1, BLUE)
    await waitForText('비교 PNG 다운로드')
    for (const result of [container, await capturedResult()]) {
      const grid = result.querySelector('[aria-label="스킬 창"]')
      expect(grid?.querySelector('[data-skill-evolution], [data-skill-enhancement]')).toBeNull()
      expect(result.querySelectorAll(`section[aria-label="${title}"] li img`)).toHaveLength(6)
      for (const id of ids) {
        const skill = grid?.querySelector(`[data-skill-id="${id}"]`)
        expect(skill?.textContent).toBe('10')
        expect(skill?.hasAttribute('data-muted')).toBe(id === 4 || id === 5)
        expect(skill?.querySelector('[role="img"]')?.classList.contains('grayscale')).toBe(false)
      }
    }
  }
)

it('비교 화면과 PNG에서 한쪽만 배운 스킬도 컬러로 표시하고 양쪽 레벨을 유지한다', async () => {
  const first = decoded(1, { evolutions: [], enhancements: [] })
  const second = {
    ...first,
    skills: [
      { id: 1, level: 0 },
      { id: 2, level: 9 },
      { id: 3, level: 1 }
    ]
  }
  server.use(http.post(DECODE, () => HttpResponse.json(first)))
  await submit(0, RED)
  await waitForJobName('웨펀마스터')
  expect(cell(3)?.querySelector('[role="img"]')?.classList.contains('grayscale')).toBe(true)
  server.use(http.post(DECODE, () => HttpResponse.json(second)))
  await submit(1, BLUE)
  await waitForText('비교 PNG 다운로드')
  for (const result of [container, await capturedResult()]) {
    for (const [id, red, blue] of [
      [1, '1', '0'],
      [3, '0', '1']
    ] as const) {
      const skill = result.querySelector(`[data-skill-id="${id}"]`)
      expect(skill?.querySelector('[role="img"]')?.classList.contains('grayscale')).toBe(false)
      expect(skill?.hasAttribute('data-muted')).toBe(false)
      expect(skill?.querySelector('.text-fg-danger')?.textContent).toBe(red)
      expect(skill?.querySelector('.text-signal')?.textContent).toBe(blue)
    }
    expect(result.querySelector('[data-skill-id="2"][data-muted]')?.textContent).toBe('9')
    expect(result.querySelector('[data-skill-id="4"] .grayscale')).not.toBeNull()
  }
  await press('button[aria-label*="파랑) 보기"]')
  expect(cell(1)?.querySelector('[role="img"]')?.classList.contains('grayscale')).toBe(true)
  expect(cell(1)?.textContent).toBe('')
})

it('보정 상한이 없는 칸만 비교 불가로 표시하고 다른 칸의 레벨 차이를 화면과 PNG에 유지한다', async () => {
  const advancement = catalog.job.advancements[0]
  const partial = { ...advancement, levelCaps: { 2: 60, 3: 60, 4: 60 } }
  server.use(
    ...skillWindowHandlers([{ ...catalog, job: { ...catalog.job, advancements: [partial] } }])
  )
  await submit(0, RED)
  await waitForJobName('웨펀마스터')
  expect(cell(1)?.textContent).toBe('10')
  server.use(
    http.post(DECODE, () =>
      HttpResponse.json(
        decoded(13, {
          skills: [
            { id: 1, level: 13 },
            { id: 2, level: 11 }
          ]
        })
      )
    )
  )
  await submit(1, BLUE)
  await waitForText('비교 PNG 다운로드')
  for (const result of [container, await capturedResult()]) {
    const unknown = result.querySelector('[data-skill-id="1"]')
    expect(unknown?.textContent).toBe('-')
    expect(unknown?.hasAttribute('data-muted')).toBe(false)
    expect(unknown?.querySelector('[aria-label="비교 불가"]')).not.toBeNull()
    const missing = result.querySelector('[data-skill-id="5"]')
    expect(missing?.textContent).toBe('-')
    expect(missing?.hasAttribute('data-muted')).toBe(false)
    expect(missing?.querySelector('[role="img"]')?.classList.contains('grayscale')).toBe(false)
    expect(result.querySelector('[data-skill-id="2"] [role="group"]')?.ariaLabel).toBe(
      '첫 번째 코드(빨강) 9레벨, 두 번째 코드(파랑) 11레벨'
    )
  }
  await press('button[aria-label*="파랑) 보기"]')
  expect(cell(1)?.textContent).toBe('13')
})

it('단일 보기에서 선택한 강화가 없다는 제목도 PNG에 남긴다', async () => {
  server.use(http.post(DECODE, () => HttpResponse.json(decoded(10, { enhancements: [] }))))
  await submit(0, RED)
  await waitForText('스킬 강화 없음')
  const capture = await capturedResult()
  expect([...capture.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
    '스킬 개화',
    '스킬 강화 없음'
  ])
})

it('비교 PNG 인코딩 실패 후 다시 저장하면 입력과 버튼을 제외한 비교 결과만 다운로드한다', async () => {
  await submit(0, RED)
  await waitForJobName('웨펀마스터')
  await submit(1, BLUE)
  await waitForText('비교 PNG 다운로드')
  mockCapture()
  const png = new Blob([], { type: 'image/png' })
  const blobUrl = 'blob:https://skilltab.test/comparison'
  const createObjectURL = vi.fn(() => blobUrl)
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL }))
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  const download = 'button[aria-label$="비교 PNG 다운로드"]'
  vi.useFakeTimers()
  try {
    await press(download)
    await waitForText('스킬 트리 이미지를 저장하지 못했습니다.')
    expect(click).not.toHaveBeenCalled()
    vi.mocked(toBlob).mockResolvedValueOnce(png)
    await press(download)
    await vi.waitFor(() => expect(click).toHaveBeenCalledTimes(1))
    expect(createObjectURL).toHaveBeenCalledExactlyOnceWith(png)
    expect(click.mock.contexts[0]).toMatchObject({ download: '스킬트리.png', href: blobUrl })
    expect(container.textContent).not.toContain('스킬 트리 이미지를 저장하지 못했습니다.')
    const [capture] = vi.mocked(toBlob).mock.calls[1]
    if (!(capture instanceof HTMLElement)) {
      throw new Error('스킬 창을 캡처하지 않았다')
    }
    expect(capture.querySelector('input, form, button, [role="button"]')).toBeNull()
    expect(capture.outerHTML).not.toContain(RED)
    expect(capture.outerHTML).not.toContain(BLUE)
    expect(capture.textContent).not.toContain('다운로드')
    expect(capture.querySelector('[data-skill-id="1"] [role="group"]')?.ariaLabel).toContain(
      '13레벨'
    )
    expect(capture.querySelectorAll('section[aria-label="스킬 개화"] li')).toHaveLength(10)
  } finally {
    vi.clearAllTimers()
    vi.useRealTimers()
    click.mockRestore()
  }
})
