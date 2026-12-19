// @vitest-environment jsdom
import { http, HttpResponse } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useMyAdventureStore } from '#entities/adventure-guild'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { storyAdventureCharacters, storyEpicSouls, storyRecoveries } from './api/epic-souls.fixture'
import {
  ADVENTURE_CHARACTERS_URL,
  EPIC_SOUL_RECOVERY_URL,
  epicSoulsHandlers
} from './api/epic-souls.handlers'
import { LabEpicSoulsPage } from './LabEpicSoulsPage'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  useMyAdventureStore.setState({ adventureName: null })
  server.use(oathCatalogHandlers.notUploaded)
})

afterEach(async () => {
  server.events.removeAllListeners()
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function render(): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestRouter path="/lab/epic-souls">
          <LabEpicSoulsPage />
        </TestRouter>
      </TestQueryClient>
    )
  )
}

async function search(name = '모험단1'): Promise<void> {
  const form = container.querySelector<HTMLFormElement>('form')!
  const input = form.querySelector<HTMLInputElement>('input[aria-label="모험단"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => form.requestSubmit())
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
  await vi.waitFor(() => expect(container.querySelector('.skeleton')).toBeNull())
}

function refreshButton(label = '새로고침'): HTMLButtonElement | undefined {
  return [...container.querySelectorAll('button')].find((button) => button.textContent === label)
}

const recoveries = storyRecoveries()

it('검색 전에는 검색 폼만 두고 표를 그리지 않는다', async () => {
  await render()

  expect(container.querySelector('input[aria-label="모험단"]')).not.toBeNull()
  expect(container.querySelector('table')).toBeNull()
  expect(refreshButton()).toBeUndefined()
})

it('모험단 탭에서 저장한 모험단이 있으면 검색 폼에 넣고 검색 없이 그 모험단의 캐릭터를 그린다', async () => {
  useMyAdventureStore.setState({ adventureName: '모험단1' })
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveriesLoading)
  await render()

  await vi.waitFor(() => expect(characterRows()).toHaveLength(6))
  expect(container.querySelector<HTMLInputElement>('input[aria-label="모험단"]')!.value).toBe(
    '모험단1'
  )
})

it('검색한 모험단은 모험단 탭이 쓰는 저장 모험단으로 바꾼다', async () => {
  useMyAdventureStore.setState({ adventureName: '모험단1' })
  server.use(epicSoulsHandlers.noAdventure)
  await render()
  await search('모험단2')

  expect(useMyAdventureStore.getState().adventureName).toBe('모험단2')
})

it('캐릭터 줄은 목록을 받자마자 그리고, 회수 응답이 오기 전에는 에픽 소울 칸을 뼈대로 둔다', async () => {
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveriesLoading)
  await render()
  await search()

  await vi.waitFor(() => expect(characterRows()).toHaveLength(6))
  for (const row of characterRows()) {
    expect(row.cells[5]?.querySelector('.skeleton')).not.toBeNull()
  }
})

it('줄마다 검색 화면처럼 세트, 명성, 점수를 보이고 그 뒤에 에픽 소울을 둔다', async () => {
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await search()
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
  await search()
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
  await search()
  await waitForRecoveries()

  expect(characterRows().map((row) => rowText(row)[4])).toEqual(['226', '67', '21', '11', '0', '-'])
})

it('줄을 펼치면 에픽 부위마다 착용 장비와 조율, 에픽 소울을 보이고 무기는 계열 이름으로 부른다', async () => {
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await search()
  await waitForRecoveries()

  const toggle = container.querySelector<HTMLButtonElement>(
    'button[aria-label="캐릭터1 부위별 에픽 소울"]'
  )!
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
})

it('좁은 화면에서 펼친 칸은 세트, 명성, 점수 열을 빼고 캐릭터와 에픽 소울 두 열만 덮는다', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: true, media: query, onchange: null })
  )
  server.use(epicSoulsHandlers.characters, epicSoulsHandlers.recoveries)
  await render()
  await search()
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
  await search('없는모험단')

  await vi.waitFor(() => expect(container.textContent).toContain('모험단을 찾지 못했습니다.'))
  expect(container.querySelector('table')).toBeNull()
  expect(refreshButton()).toBeUndefined()
})

it('모험단 캐릭터 목록을 받지 못하면 받지 못했다고 보인다', async () => {
  server.use(epicSoulsHandlers.charactersFailure)
  await render()
  await search()

  await vi.waitFor(() =>
    expect(container.textContent).toContain('모험단 캐릭터를 받지 못했습니다.')
  )
})

it('저장 모험단을 처음 열고, 다시 검색하고, 페이지를 다시 열 때는 회수량을 GET으로만 읽는다', async () => {
  const { characters } = storyAdventureCharacters()
  const requests: { method: string; characterId: string }[] = []
  server.use(
    epicSoulsHandlers.characters,
    http.all(EPIC_SOUL_RECOVERY_URL, ({ params, request }) => {
      requests.push({ method: request.method, characterId: String(params.characterId) })

      return HttpResponse.json(null)
    })
  )
  useMyAdventureStore.setState({ adventureName: '모험단1' })
  await render()
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))

  await search()
  await vi.waitFor(() => expect(requests).toHaveLength(12))
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))

  await act(async () => root.render(null))
  await render()
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))

  expect(requests).toHaveLength(18)
  expect(new Set(requests.map(({ method }) => method))).toEqual(new Set(['GET']))
  for (const { characterId } of characters) {
    expect(requests.filter((request) => request.characterId === characterId)).toHaveLength(3)
  }
})

it('새로고침은 여섯 명씩 POST하고 성공한 값을 반영하며 실패한 캐릭터의 기존 값을 유지한다', async () => {
  const adventure = storyAdventureCharacters(7)
  const updatedRecovery = storyEpicSouls([{ slotId: 'RING', tune: 0 }], null)
  const firstBatch = Promise.withResolvers<void>()
  const started: string[] = []
  const bodies: string[] = []
  server.use(
    http.get(ADVENTURE_CHARACTERS_URL, () => HttpResponse.json(adventure)),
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
  await search()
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
    http.get(ADVENTURE_CHARACTERS_URL, ({ params }) => {
      const adventureName = String(params.adventureName)
      const character = adventureName === '모험단1' ? first : second

      return HttpResponse.json({ adventureName, characters: [{ ...character, adventureName }] })
    }),
    epicSoulsHandlers.recoveries,
    http.post(EPIC_SOUL_RECOVERY_URL, post)
  )

  await render()
  await search()
  await vi.waitFor(() => expect(refreshButton()?.disabled).toBe(false))
  await act(async () => refreshButton()!.click())
  await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1))

  await search('모험단2')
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
