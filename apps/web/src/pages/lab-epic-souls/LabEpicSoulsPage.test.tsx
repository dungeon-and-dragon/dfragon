// @vitest-environment jsdom
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { AccountSessionProvider } from '#entities/account'
import {
  adventureHandlers,
  publicAdventureHandlers,
  ownedCharactersUrl
} from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { storyAdventureCharacters, storyEpicSouls, storyRecoveries } from './api/epic-souls.fixture'
import { EPIC_SOUL_RECOVERY_URL, epicSoulsHandlers } from './api/epic-souls.handlers'
import { LabEpicSoulsPage } from './LabEpicSoulsPage'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(adventureHandlers.member, adventureHandlers.single)
  server.use(oathCatalogHandlers.notUploaded)
})

afterEach(async () => {
  server.events.removeAllListeners()
  await act(async () => root.unmount())
  container.remove()
  localStorage.removeItem('dfragon:lab:public-adventure-name')
  vi.unstubAllGlobals()
})

async function render(path = '/lab/epic-souls'): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter path={path}>
          <AccountSessionProvider>
            <LabEpicSoulsPage />
          </AccountSessionProvider>
        </TestRouter>
      </TestQueryClient>
    )
  )
}

function characterRows(): HTMLTableRowElement[] {
  return [...container.querySelectorAll<HTMLTableRowElement>('table > tbody > tr')].filter(
    (row) => row.querySelector('td[colspan], th') === null
  )
}

function rowText(row: HTMLTableRowElement): string[] {
  return [...row.cells].slice(1).map((cell) => cell.textContent ?? '')
}

function totalText(): string | null | undefined {
  const firstRow = container.querySelector('table > tbody > tr:first-child')

  expect(firstRow?.querySelector('th')?.textContent).toBe('합계')

  return firstRow?.querySelector('td.table-num')?.textContent
}

async function waitForRecoveries(): Promise<void> {
  await vi.waitFor(() => {
    expect(characterRows()).toHaveLength(6)
    expect(container.querySelector('.skeleton')).toBeNull()
  })
}

function refreshButton(label = '새로고침'): HTMLButtonElement | undefined {
  return [...container.querySelectorAll('button')].find((button) => button.textContent === label)
}

const recoveries = storyRecoveries()

it('공개 검색 결과에서 공개 캐릭터만 합산하고 새로고침한다', async () => {
  const refreshed: string[] = []
  server.use(
    adventureHandlers.guest,
    ...publicAdventureHandlers,
    epicSoulsHandlers.recoveries,
    http.post(EPIC_SOUL_RECOVERY_URL, ({ params }) => {
      refreshed.push(String(params.characterId))

      return HttpResponse.json(storyEpicSouls([], 2))
    })
  )
  localStorage.setItem('dfragon:lab:public-adventure-name', '모험단2')
  await render('/lab/epic-souls?adventureName=모험단1')
  await vi.waitFor(() => expect(totalText()).toBe('314'))
  expect(localStorage.getItem('dfragon:lab:public-adventure-name')).toBe('모험단1')
  expect(characterRows()).toHaveLength(4)
  const input = container.querySelector<HTMLInputElement>('input[aria-label="모험단 이름"]')!
  expect(input.value).toBe('모험단1')
  expect(input.closest('.site-panel')?.querySelector('h1')).toBeNull()
  expect(container.querySelector('.site-panel-fill')).toBeNull()
  await act(async () => refreshButton()!.click())
  await vi.waitFor(() => expect(totalText()).toBe('124'))
  expect(refreshed.toSorted()).toEqual([
    'story-character-1',
    'story-character-2',
    'story-character-3',
    'story-character-4'
  ])
})

it('공개 캐릭터의 회수 결과가 늦게 와도 응답 순서로 표시한다', async () => {
  const [first, second, third] = storyRankedCharacters(3)
  const names = () => characterRows().map((row) => row.cells[1]?.querySelector('a')?.textContent)
  const slowRecovery = Promise.withResolvers<void>()

  server.use(
    adventureHandlers.guest,
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: '모험단1',
        characters: [second, third, first]
      })
    ),
    ...publicAdventureHandlers,
    http.get(EPIC_SOUL_RECOVERY_URL, async ({ params }) => {
      if (params.characterId === third!.characterId) {
        await slowRecovery.promise
      }

      const index = [first, second, third].findIndex(
        (row) => row?.characterId === params.characterId
      )

      return HttpResponse.json(recoveries[index])
    })
  )
  await render('/lab/epic-souls?adventureName=모험단1')
  await vi.waitFor(() => expect(totalText()).toBe('247'))
  expect(names()).toEqual(['캐릭터2', '캐릭터3', '캐릭터1'])

  await act(async () => slowRecovery.resolve())
  await vi.waitFor(() => expect(totalText()).toBe('314'))
  expect(characterRows().map((row) => rowText(row)[4])).toEqual(['21', '67', '226'])
  expect(names()).toEqual(['캐릭터2', '캐릭터3', '캐릭터1'])
})

it('소유자 명단에서 숨긴 캐릭터는 회수량을 조회하고 제거한 캐릭터는 제외한다', async () => {
  const roster = storyAdventureCharacters(2)
  const requests: string[] = []

  server.use(
    http.get(ownedCharactersUrl, () => {
      const characters = roster.characters.map((character, index) => {
        const visibility = index === 0 ? 'hidden' : 'removed'

        return { ...character, visible: false, visibility }
      })

      return HttpResponse.json({ ...roster, characters })
    }),
    http.get(EPIC_SOUL_RECOVERY_URL, ({ params }) => {
      requests.push(String(params.characterId))

      return HttpResponse.json(recoveries[0])
    })
  )

  await render()
  await vi.waitFor(() => expect(totalText()).toBe('226'))
  expect(requests).toEqual(['story-character-1'])
  expect(characterRows().map((row) => row.cells[1]?.querySelector('a')?.textContent)).toEqual([
    '캐릭터1'
  ])
})

it('내 모험단에 저장한 순서를 회수량 조회 후에도 유지한다', async () => {
  const roster = storyAdventureCharacters()
  server.use(
    http.get(ownedCharactersUrl, () =>
      HttpResponse.json({
        ...roster,
        customOrder: true,
        characters: roster.characters.toReversed()
      })
    ),
    epicSoulsHandlers.recoveries
  )
  await render()
  await waitForRecoveries()
  const names = characterRows().map((row) => row.cells[1]?.querySelector('a')?.textContent)
  expect(names).toEqual(['캐릭터6', '캐릭터5', '캐릭터4', '캐릭터3', '캐릭터2', '캐릭터1'])
})

it('연동한 모험단 하나를 자동 조회하고 검색 탭을 함께 표시한다', async () => {
  const requests: string[] = []
  server.use(
    http.get(ownedCharactersUrl, ({ params, request }) => {
      requests.push(`${request.headers.get('X-DFragon-Account-Id')}/${params.adventureId}`)

      return HttpResponse.json(storyAdventureCharacters())
    }),
    epicSoulsHandlers.recoveries
  )
  await render()
  await waitForRecoveries()

  expect(requests).toEqual(['1/31'])
  const tabs = container.querySelectorAll('[aria-label="모험단 선택"] [role="tab"]')
  expect([...tabs].map((tab) => tab.textContent)).toEqual(['모험단1', '검색'])
  expect(container.querySelector('form[role="search"]')).toBeNull()
  expect(refreshButton()?.closest('header')).toBeInstanceOf(HTMLElement)
  expect(totalText()).toBe('325')
})

it('상단에서 모험단 탭 목록 다음에 새로고침 버튼을 둔다', async () => {
  server.use(adventureHandlers.multiple, epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await waitForRecoveries()

  const tabs = container.querySelector('[role="tablist"][aria-label="모험단 선택"]')
  const refresh = refreshButton()!
  expect(tabs?.compareDocumentPosition(refresh)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
})

it('캐릭터 줄은 목록을 받자마자 그리고, 회수 응답이 오기 전에는 에픽 소울 칸을 뼈대로 둔다', async () => {
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveriesLoading)
  await render()

  await vi.waitFor(() => expect(characterRows()).toHaveLength(6))
  for (const row of characterRows()) {
    expect(row.cells[5]?.querySelector('.skeleton')).not.toBeNull()
  }
})

it('줄마다 검색 화면처럼 세트, 명성, 점수를 보이고 그 뒤에 에픽 소울을 둔다', async () => {
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await waitForRecoveries()

  const headings = [...container.querySelectorAll('table > thead th')].map(
    (cell) => cell.textContent
  )
  const [, set, fame, score] = rowText(characterRows()[0]!)

  expect(headings).toEqual(['펼치기', '캐릭터', '세트', '명성', '점수', '에픽 소울'])
  expect(set).toBe('황금향' + '용투 : 세계를 태우는 불꽃')
  expect(fame).toBe('136,647')
  expect(score).toContain('1,388,832')
})

it('한 캐릭터의 저장 장비가 없어도 다른 줄을 채우고, 맨 위 합계는 받은 줄의 에픽 소울을 더한다', async () => {
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await waitForRecoveries()

  const rows = characterRows()
  expect(rowText(rows[0]!)[4]).toBe(String(recoveries[0]!.total))
  expect(rowText(rows[4]!)[4]).toBe('0')
  expect(rows[4]!.querySelector('button')).toBeNull()
  expect(rowText(rows[5]!)[4]).toBe('-')
  // 저장 장비가 없는 넷째 캐릭터를 빼고 226 + 21 + 67 + 11 + 0이다.
  expect(totalText()).toBe('325')
})

it('에픽 소울이 많은 캐릭터부터 위에 두고, 저장 장비가 없는 캐릭터는 맨 아래에 둔다', async () => {
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await waitForRecoveries()

  expect(characterRows().map((row) => rowText(row)[4])).toEqual(['226', '67', '21', '11', '0', '-'])
})

it('줄을 펼치면 에픽 부위마다 착용 장비와 조율, 에픽 소울을 보이고 무기는 계열 이름으로 부른다', async () => {
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await waitForRecoveries()

  const toggle = container.querySelector<HTMLButtonElement>(
    'button[aria-label="캐릭터1 부위별 에픽 소울"]'
  )!
  const arrow = toggle.querySelector('svg.motion-chevron-tree')

  expect(arrow).not.toBeNull()
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  await act(async () => toggle.click())

  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  const slotRows = [...container.querySelectorAll<HTMLTableRowElement>('td[colspan] tbody tr')]
  const [weapon, jacket] = slotRows.map((row) =>
    [...row.cells].map((cell) => cell.textContent ?? '')
  )
  expect(slotRows).toHaveLength(recoveries[0]!.slots.length)
  expect(weapon).toEqual(['무기', '레거시III', '46'])
  expect(jacket).toEqual(['상의', '칠흑의 정화 상의III', '31'])
  expect(toggle.querySelector('svg[data-open]')).toBe(arrow)
  await act(async () => toggle.click())
  expect(toggle.querySelector('svg')).toBe(arrow)
  expect(arrow?.hasAttribute('data-open')).toBe(false)
  expect(container.querySelector('td[colspan]')).toBeNull()
})

it('좁은 화면에서 펼친 칸은 세트, 명성, 점수 열을 빼고 캐릭터와 에픽 소울 두 열만 덮는다', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: true, media: query, onchange: null })
  )
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await waitForRecoveries()

  const toggle = container.querySelector<HTMLButtonElement>(
    'button[aria-label="캐릭터1 부위별 에픽 소울"]'
  )!
  await act(async () => toggle.click())

  expect(container.querySelector<HTMLTableCellElement>('td[colspan]')?.colSpan).toBe(2)
})

it('모험단 캐릭터가 없으면 모험단을 찾지 못했다고 보인다', async () => {
  server.use(epicSoulsHandlers.noAdventure)
  await render()

  await vi.waitFor(() => expect(container.textContent).toContain('모험단을 찾지 못했습니다.'))
  expect(container.querySelector('table')).toBeNull()
  expect(refreshButton()).toBeUndefined()
})

it.each([
  ['캐릭터가 없어도', epicSoulsHandlers.noAdventure, '모험단을 찾지 못했습니다.'],
  [
    '캐릭터 조회에 실패해도',
    epicSoulsHandlers.charactersFailure,
    '모험단 캐릭터를 받지 못했습니다.'
  ]
] as const)(
  '모험단을 바꾼 뒤 %s 탭 포커스와 가로 스크롤 위치를 유지한다',
  async (_, handler, message) => {
    server.use(
      adventureHandlers.multiple,
      epicSoulsHandlers.characters,
      epicSoulsHandlers.recoveries
    )
    await render()
    await waitForRecoveries()

    const tabs = container.querySelector('[role="tablist"]')!
    const second = tabs.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1]!
    tabs.scrollLeft = 60
    server.use(handler)
    await act(async () => {
      second.focus()
      second.click()
    })

    await vi.waitFor(() => expect(container.textContent).toContain(message))
    expect(document.activeElement).toBe(second)
    expect(container.querySelector('[role="tablist"]')?.scrollLeft).toBe(60)
    expect(refreshButton()).toBeUndefined()
  }
)

it('모험단을 처음 열거나 페이지를 다시 열면 회수량을 GET으로만 읽는다', async () => {
  const { characters } = storyAdventureCharacters()
  const requests: { method: string; characterId: string }[] = []
  server.use(
    epicSoulsHandlers.characters,
    http.all(EPIC_SOUL_RECOVERY_URL, ({ params, request }) => {
      requests.push({ method: request.method, characterId: String(params.characterId) })

      return HttpResponse.json(null)
    })
  )
  await render()
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))

  await act(async () => root.render(null))
  await render()
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))

  expect(requests).toHaveLength(12)
  expect(new Set(requests.map(({ method }) => method))).toEqual(new Set(['GET']))
  for (const { characterId } of characters) {
    expect(requests.filter((request) => request.characterId === characterId)).toHaveLength(2)
  }
})

it('새로고침은 여섯 명씩 POST하고 성공한 값을 반영하며 실패한 캐릭터의 기존 값을 유지한다', async () => {
  const adventure = storyAdventureCharacters(7)
  const updatedRecovery = storyEpicSouls([{ slotId: 'RING', tune: 0 }], null)
  const firstBatch = Promise.withResolvers<void>()
  const started: string[] = []
  const bodies: string[] = []
  server.use(
    http.get(ownedCharactersUrl, () => HttpResponse.json(adventure)),
    epicSoulsHandlers.recoveries,
    http.post(EPIC_SOUL_RECOVERY_URL, async ({ params, request }) => {
      const characterId = String(params.characterId)
      bodies.push(await request.text())
      started.push(characterId)
      await firstBatch.promise

      if (characterId === 'story-character-2') {
        return HttpResponse.json({}, { status: 500 })
      }

      return HttpResponse.json(updatedRecovery)
    })
  )

  await render()
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))
  expect(started).toEqual([])
  expect(totalText()).toBe('325')

  const refresh = refreshButton()!
  await act(async () => {
    refresh.click()
    refresh.click()
  })
  await vi.waitFor(() => expect(started).toHaveLength(6))
  expect(refreshButton('새로고침 중')?.disabled).toBe(true)
  expect(totalText()).toBe('325')

  await act(async () => firstBatch.resolve())
  await vi.waitFor(() =>
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('1명 새로고침 실패')
  )
  expect(started.toSorted()).toEqual(adventure.characters.map(({ characterId }) => characterId))
  expect(bodies).toEqual(Array(7).fill(''))
  expect(characterRows().map((row) => rowText(row)[4])).toEqual([
    '21',
    '1',
    '1',
    '1',
    '1',
    '1',
    '1'
  ])
  expect(totalText()).toBe('27')
})

it('새로고침 도중 모험단을 바꿔도 이전 모험단의 결과나 실패 인원이 표시되지 않는다', async () => {
  const [first, second] = storyAdventureCharacters(2).characters
  const pendingRefresh = Promise.withResolvers<void>()
  const post = vi.fn(async () => {
    await pendingRefresh.promise

    return HttpResponse.json({}, { status: 500 })
  })
  server.use(
    adventureHandlers.multiple,
    http.get(ownedCharactersUrl, ({ params }) => {
      const adventureName = params.adventureId === '31' ? '모험단1' : '모험단2'
      const character = adventureName === '모험단1' ? first : second

      return HttpResponse.json({ adventureName, characters: [{ ...character, adventureName }] })
    }),
    epicSoulsHandlers.recoveries,
    http.post(EPIC_SOUL_RECOVERY_URL, post)
  )

  await render()
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))
  await act(async () => refreshButton()!.click())
  await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1))

  const tabs = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
  expect(tabs.map((tab) => tab.textContent)).toEqual(['모험단1', '모험단2', '검색'])
  expect(tabs[0].getAttribute('aria-selected')).toBe('true')
  await act(async () => tabs[1].click())
  expect(tabs[1].getAttribute('aria-selected')).toBe('true')
  await vi.waitFor(() => expect(totalText()).toBe('21'))
  expect(refreshButton()?.disabled).toBe(true)

  await act(async () => pendingRefresh.resolve())
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))
  expect(characterRows().map((row) => rowText(row)[0])).toEqual([
    expect.stringContaining('캐릭터2')
  ])
  expect(totalText()).toBe('21')
  expect(container.querySelector('[role="alert"]')).toBeNull()
  expect(post).toHaveBeenCalledTimes(1)
})
