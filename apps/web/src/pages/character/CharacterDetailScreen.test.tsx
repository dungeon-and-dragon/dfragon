// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterDetailView } from '#entities/character'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { toneClassesOf } from '#testing/test-support/score-tone-class'
import type { CharacterTab } from './character-tabs'
import {
  apiFailure,
  characterUrl,
  loadingResponse
} from '#entities/character-detail/api/character-detail.handlers'
import { CharacterDetailScreen } from './CharacterDetailScreen'
import { TestRouter } from '#testing/test-support/test-router'
import { useRecentCharacterStore } from '#features/recent-characters'

type Card = NonNullable<CharacterDetailView['card']>
type Score = NonNullable<Card['score']>

const versions = { package: 'test', rulesRev: 'test', bundleId: 'test' }

function scoreOf(score: Partial<Score>): Score {
  return {
    calculator: 'equipment',
    value: null,
    skipped: null,
    approximate: null,
    versions,
    ...score
  }
}

const NOW = Date.parse('2026-11-09T05:38:00.000Z')

function detailOf({
  character,
  card = null,
  fetchedAt = '2026-11-09T05:08:00.000Z'
}: {
  character?: Partial<CharacterDetailView['character']>
  card?: Card | null
  fetchedAt?: string
} = {}): CharacterDetailView {
  return {
    character: {
      serverId: 'bakal',
      characterId: 'dealer-1',
      characterName: '커피',
      serverName: '바칼',
      level: 115,
      jobId: null,
      jobGrowId: null,
      jobName: '귀검사(남)',
      jobGrowName: '眞 버서커',
      fame: 125689,
      adventureName: '동네커피',
      guildId: 'guild-1',
      guildName: '필로시스',
      ...character
    },
    freshness: { lastSuccessfulFetchAt: fetchedAt },
    card,
    equipment: { equipment: [], setItemInfo: [] },
    creature: null,
    avatar: [],
    mistAssimilation: null,
    oath: null,
    skillStyle: null,
    buff: { equipment: null, avatar: null, creature: null },
    status: { status: [], buff: [] }
  }
}

const IDENTITY = { serverId: 'bakal', characterId: 'dealer-1' }
const DETAIL_URL = characterUrl(IDENTITY)
const REFRESH_URL = characterUrl(IDENTITY, '/refresh')

type Respond = () => HttpResponse<object> | Promise<void>

let container: HTMLDivElement
let root: Root
let requests: string[]

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  requests = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
})

function recorded(respond: Respond) {
  return ({ request }: { request: Request }) => {
    requests.push(`${request.method} ${request.url}`)

    return respond()
  }
}

function respondDetail(respond: Respond, refresh: Respond = loadingResponse): void {
  server.use(
    http.get(DETAIL_URL, recorded(respond)),
    http.post(REFRESH_URL, recorded(refresh)),
    oathCatalogHandlers.notUploaded
  )
}

async function render(
  respond: Respond,
  {
    tab = 'equipment',
    onTabChange = vi.fn(),
    refresh
  }: {
    tab?: CharacterTab
    onTabChange?: (tab: CharacterTab) => void
    refresh?: Respond
  } = {}
): Promise<void> {
  respondDetail(respond, refresh)
  await act(async () =>
    root.render(
      <TestRouter>
        <TestQueryClient>
          <CharacterDetailScreen
            serverId="bakal"
            characterId="dealer-1"
            tab={tab}
            onTabChange={onTabChange}
          />
        </TestQueryClient>
      </TestRouter>
    )
  )
}

async function renderLoaded(
  detail: CharacterDetailView,
  options?: Parameters<typeof render>[1]
): Promise<void> {
  await render(() => HttpResponse.json(detail), options)
  await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
}

const DETAIL_REQUEST = `GET ${DETAIL_URL}`
const REFRESH_REQUEST = `POST ${REFRESH_URL}`

function summary(): HTMLElement {
  return container.querySelector<HTMLElement>('section[aria-label="캐릭터 요약"]')!
}

function identityLines(): Element[] {
  return [...summary().querySelectorAll(':scope > :has(h1) > *')]
}

function textLines(): string[] {
  return identityLines().map((line) => line.textContent ?? '')
}

function statValue(label: string): HTMLElement {
  const labelElement = [...summary().querySelectorAll('span')].find(
    (span) => span.textContent === label
  )

  return labelElement!.nextElementSibling as HTMLElement
}

function refreshButton(): HTMLButtonElement {
  return [...summary().querySelectorAll('button')].find((button) =>
    ['갱신', '받는 중'].includes(button.textContent ?? '')
  )!
}

function fetchedAt(): HTMLTimeElement {
  return summary().querySelector('time')!
}

function tabs(): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[role="tab"]')]
}

it('받는 동안에는 요약과 탭 줄 대신 뼈대만 둔다', async () => {
  await render(loadingResponse)

  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  expect(container.querySelectorAll('[aria-busy="true"] > [aria-hidden="true"]')).toHaveLength(2)
  expect(container.querySelector('h1')).toBeNull()
  expect(container.querySelector('[role="tablist"]')).toBeNull()
})

it('딜러 요약은 이름, 서버와 모험단과 길드, 전직과 레벨, 명성 색의 명성, 역할 색의 장비 점수를 보인다', async () => {
  const card: Card = { role: 'dealer', score: scoreOf({ value: 392332 }) }
  await renderLoaded(detailOf({ card }))

  expect(textLines()).toEqual(['커피장비 시뮬레이터', '바칼동네커피필로시스', '버서커Lv 115'])
  expect(summary().querySelector('img')?.getAttribute('src')).toBe(
    'https://img-api.neople.co.kr/df/servers/bakal/characters/dealer-1?zoom=1'
  )
  expect(statValue('명성').textContent).toBe('125,689')
  expect(toneClassesOf(statValue('명성'))).toEqual(['fame'])
  expect(statValue('장비 점수').firstChild?.textContent).toBe('392,332')
  expect(toneClassesOf(statValue('장비 점수'))).toEqual(['dealer'])
})

it('남성 크루세이더는 카드 역할을 전직에 붙여 보이고, 최근 본 캐릭터에도 역할을 남긴다', async () => {
  const maleCrusader = { jobName: '프리스트(남)', jobGrowName: '眞 크루세이더' }
  await renderLoaded(detailOf({ character: maleCrusader, card: { role: 'buffer', score: null } }))

  expect(textLines()[2]).toBe('크루세이더(남, 버퍼)Lv 115')
  expect(useRecentCharacterStore.getState().recentCharacters[0]).toMatchObject({
    characterId: 'dealer-1',
    role: 'buffer'
  })
})

it('캐릭터 상세 요약의 동명 전직 뒤에 성별을 붙인다', async () => {
  await renderLoaded(detailOf({ character: { jobName: '격투가(여)', jobGrowName: '眞 넨마스터' } }))

  expect(textLines()[2]).toBe('넨마스터(여)Lv 115')
})

it('모험단, 길드 이름은 그 페이지로 가는 링크다', async () => {
  server.use(
    http.get('*/api/public/adventures/by-character/bakal/dealer-1', () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: '동네커피',
        hasVisibleCharacters: true
      })
    )
  )
  await renderLoaded(detailOf())
  await vi.waitFor(() =>
    expect(summary().querySelector('a[href="/adventures/public/31"]')).not.toBeNull()
  )

  const links = [...summary().querySelectorAll('a')].map((link) => [
    link.textContent,
    link.getAttribute('href')
  ])
  expect(links).toEqual([
    ['장비 시뮬레이터', '/c/bakal/dealer-1/simulator'],
    ['동네커피', '/adventures/public/31'],
    ['필로시스', '/guilds/guild-1']
  ])
})

it('캐릭터 갱신 후 새 모험단의 공개 여부를 다시 조회한다', async () => {
  let refreshed = false
  let affiliationReads = 0
  server.use(
    http.get('*/api/public/adventures/by-character/bakal/dealer-1', () => {
      affiliationReads++
      if (refreshed) {
        return HttpResponse.json({
          adventureId: '32',
          adventureName: '새 모험단',
          hasVisibleCharacters: false
        })
      }

      return HttpResponse.json({
        adventureId: '31',
        adventureName: '동네커피',
        hasVisibleCharacters: true
      })
    })
  )
  await renderLoaded(detailOf(), {
    refresh: () => {
      refreshed = true

      return HttpResponse.json(detailOf({ character: { adventureName: '새 모험단' } }))
    }
  })
  await vi.waitFor(() =>
    expect(summary().querySelector('a[href="/adventures/public/31"]')).not.toBeNull()
  )
  await act(async () => refreshButton().click())
  await vi.waitFor(() => expect(affiliationReads).toBe(2))
  expect(summary().textContent).toContain('새 모험단')
  expect(summary().querySelector('a[href^="/adventures/"]')).toBeNull()
})

it('캐릭터 이름 줄에 장비 시뮬레이터 링크를 두고 끝에 즐겨찾기 별을 둔다', async () => {
  await renderLoaded(detailOf())

  const [nameLine] = identityLines()
  const simulator = nameLine.querySelector('a[href$="/simulator"]')
  const favorite = nameLine.querySelector('button[aria-label="즐겨찾기에 더하기"]')
  expect(nameLine.querySelector('h1')?.textContent).toBe('커피')
  expect(nameLine.lastElementChild).toBe(favorite)
  expect(favorite?.getAttribute('aria-pressed')).toBe('false')
  expect(simulator?.tagName).toBe('A')
  expect(simulator?.textContent).toBe('장비 시뮬레이터')
  expect(simulator?.getAttribute('href')).toBe('/c/bakal/dealer-1/simulator')
  expect(container.querySelector('[role="tablist"] a[href$="/simulator"]')).toBeNull()
  expect(container.querySelectorAll('a[href$="/simulator"]')).toHaveLength(1)
})

it('명성과 장비 점수 다음에 갱신 버튼과 갱신 시각을 한 그룹으로 둔다', async () => {
  await renderLoaded(detailOf({ card: { role: 'dealer', score: null } }))

  const refresh = summary().lastElementChild!
  const stats = refresh.previousElementSibling
  expect(stats?.contains(statValue('명성'))).toBe(true)
  expect(stats?.contains(statValue('장비 점수'))).toBe(true)
  expect([...refresh.children]).toEqual([refreshButton(), fetchedAt()])
  expect(refresh.textContent).toBe('갱신30분 전')
})

it('캐릭터 탭 바에는 스킬 퍼쿨 화면으로 가는 링크가 없다', async () => {
  await renderLoaded(detailOf())

  expect(container.querySelector('a[href$="/skill-rates"]')).toBeNull()
  expect([...container.querySelectorAll('a')].map((link) => link.textContent)).not.toContain(
    '스킬 퍼쿨'
  )
})

it('버퍼 요약은 버프 점수 라벨과 버퍼 색을 쓰고 근사값에 점선 밑줄을 긋는다', async () => {
  const card: Card = {
    role: 'buffer',
    score: scoreOf({
      calculator: 'buff',
      skipped: { kind: 'input_gate', message: '입력값 차이' },
      approximate: { value: 151199, source: 'input_gate_diagnostic', warning: '근사값' }
    })
  }
  await renderLoaded(detailOf({ card }))

  expect(statValue('버프 점수').textContent).toBe('151,199')
  expect(statValue('버프 점수').classList.contains('border-dotted')).toBe(true)
  expect(toneClassesOf(statValue('버프 점수'))).toEqual(['buffer'])
  expect(summary().textContent).not.toContain('장비 점수')
})

it('명성과 점수가 없으면 -를 두고, 길드가 없으면 서버 뒤에 모험단만 구분선 없이 둔다', async () => {
  await renderLoaded(
    detailOf({ character: { fame: null, guildName: null }, card: { role: 'dealer', score: null } })
  )

  expect(statValue('명성').textContent).toBe('-')
  expect(statValue('장비 점수').textContent).toBe('-')
  expect(textLines()[1]).toBe('바칼동네커피')
  expect(identityLines()[1].querySelectorAll('[aria-hidden="true"]')).toHaveLength(0)
})

it('탭 줄은 일곱 탭을 순서대로 두고 받은 tab을 고르며, 다른 탭을 누르면 다시 조회하지 않고 그 탭을 알린다', async () => {
  const onTabChange = vi.fn()
  await renderLoaded(detailOf(), { tab: 'oath', onTabChange })

  expect(tabs().map((tab) => tab.textContent)).toEqual([
    '장비',
    '서약',
    '스킬',
    '아바타',
    '버프 강화',
    '스탯',
    '이력'
  ])
  expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual([
    'false',
    'true',
    'false',
    'false',
    'false',
    'false',
    'false'
  ])
  expect(container.querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(1)

  await act(async () => tabs()[5].click())

  expect(onTabChange).toHaveBeenCalledExactlyOnceWith('status')
  expect(requests).toEqual([DETAIL_REQUEST])
})

it('조회에 실패하면 요약과 탭 없이 받은 오류 문구를 그대로 보인다', async () => {
  await render(() =>
    apiFailure(502, 'NEOPLE_API_ERROR', '캐릭터 정보 조회 중 오류가 발생했습니다.')
  )

  await vi.waitFor(() =>
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '캐릭터 정보 조회 중 오류가 발생했습니다.'
    )
  )
  expect(container.querySelector('section[aria-label="캐릭터 요약"]')).toBeNull()
  expect(container.querySelector('[role="tablist"]')).toBeNull()
})

it('받은 지 1분이 지나면 갱신 버튼을 켜고 버튼 아래에 상대 시각, title에 절대 시각을 보인다', async () => {
  await renderLoaded(detailOf())

  expect(refreshButton().disabled).toBe(false)
  expect(refreshButton().textContent).toBe('갱신')
  expect(fetchedAt().textContent).toBe('30분 전')
  expect(fetchedAt().getAttribute('title')).toBe('11-09 14:08')
  expect(fetchedAt().getAttribute('datetime')).toBe('2026-11-09T05:08:00.000Z')
})

it('갱신을 누르면 강제 갱신을 한 번 요청하고, 성공하면 상세를 다시 조회하지 않고 새 값과 새 받은 시각으로 다시 그린다', async () => {
  const refreshed = detailOf({
    character: { characterName: '라떼', fame: 130000 },
    fetchedAt: new Date(NOW).toISOString()
  })
  await renderLoaded(detailOf(), { refresh: () => HttpResponse.json(refreshed) })

  await act(async () => refreshButton().click())

  await vi.waitFor(() => expect(summary().querySelector('h1')?.textContent).toBe('라떼'))
  expect(requests).toEqual([DETAIL_REQUEST, REFRESH_REQUEST])
  expect(statValue('명성').textContent).toBe('130,000')
  expect(fetchedAt().textContent).toBe('방금 전')
  expect(refreshButton().disabled).toBe(true)
  expect(useRecentCharacterStore.getState().recentCharacters[0]).toMatchObject({
    characterId: 'dealer-1',
    characterName: '라떼'
  })
})

it('받는 중에는 버튼이 꺼지고 받는 중으로 바뀌며, 뼈대 없이 기존 요약과 탭을 그대로 보인다', async () => {
  await renderLoaded(detailOf(), { refresh: loadingResponse })

  await act(async () => refreshButton().click())

  expect(refreshButton().disabled).toBe(true)
  expect(refreshButton().textContent).toBe('받는 중')
  expect(summary().getAttribute('aria-busy')).toBe('true')
  expect(summary().querySelector('h1')?.textContent).toBe('커피')
  expect(statValue('명성').textContent).toBe('125,689')
  expect(fetchedAt().textContent).toBe('30분 전')
  expect(container.querySelector('[role="tablist"]')).not.toBeNull()
  expect(container.querySelector('[role="status"]')).toBeNull()
})

it('강제 갱신이 실패하면 오류 문구 없이 기존 값을 그대로 두고 버튼을 다시 켠다', async () => {
  await renderLoaded(detailOf(), {
    refresh: () => apiFailure(502, 'NEOPLE_API_ERROR', '캐릭터 정보 조회 중 오류가 발생했습니다.')
  })

  await act(async () => refreshButton().click())

  await vi.waitFor(() => expect(refreshButton().disabled).toBe(false))
  expect(requests).toEqual([DETAIL_REQUEST, REFRESH_REQUEST])
  expect(refreshButton().textContent).toBe('갱신')
  expect(summary().getAttribute('aria-busy')).toBeNull()
  expect(container.querySelector('[role="alert"]')).toBeNull()
  expect(summary().querySelector('h1')?.textContent).toBe('커피')
  expect(fetchedAt().textContent).toBe('30분 전')
})

it('받은 지 1분 안이면 버튼이 꺼져 있고 방금 전으로 보이며, 1분이 지나면 다시 그리지 않아도 켜진다', async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  await renderLoaded(detailOf({ fetchedAt: new Date(NOW - 30_000).toISOString() }))
  await act(async () => vi.advanceTimersByTimeAsync(0))

  expect(refreshButton().disabled).toBe(true)
  expect(fetchedAt().textContent).toBe('방금 전')

  for (let second = 0; second < 30; second += 1) {
    await act(async () => vi.advanceTimersByTimeAsync(1000))
  }

  expect(refreshButton().disabled).toBe(false)
  expect(fetchedAt().textContent).toBe('1분 전')
})
