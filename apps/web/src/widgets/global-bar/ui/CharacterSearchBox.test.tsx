// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useRecentAdventureStore } from '#features/adventure-search'
import { type FavoriteCharacter, useFavoriteCharacterStore } from '#features/favorite-character'
import { type RecentCharacter, useRecentCharacterStore } from '#features/recent-characters'
import type { CharacterPage } from '#entities/character'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { CharacterSearchBox } from './CharacterSearchBox'

let root: ReturnType<typeof createRoot>
let container: HTMLDivElement
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.replaceChildren()
  useRecentAdventureStore.setState({ recentAdventures: [] })
  useRecentCharacterStore.setState({ recentCharacters: [] })
  useFavoriteCharacterStore.setState({ favoriteCharacters: [] })
  localStorage.clear()
  vi.unstubAllGlobals()
})

async function renderSearchBox(
  size?: 'medium' | 'large',
  characterPage?: CharacterPage,
  openInNewTab = false
): Promise<void> {
  await act(async () =>
    root.render(
      <TestRouter>
        <TestQueryClient>
          <CharacterSearchBox
            size={size}
            characterPage={characterPage}
            openInNewTab={openInNewTab}
          />
        </TestQueryClient>
      </TestRouter>
    )
  )
}

function nameInput(): HTMLInputElement {
  return container.querySelector<HTMLInputElement>('input[type="search"]')!
}

function clearButton(): HTMLButtonElement | null {
  return container.querySelector<HTMLButtonElement>('button[aria-label="검색어 지우기"]')
}

async function typeName(name: string): Promise<void> {
  const input = nameInput()
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function chooseScope(label: string): Promise<void> {
  await act(async () =>
    container.querySelector<HTMLButtonElement>('button[aria-label="검색 대상"]')!.click()
  )
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
    (item) => item.textContent === label
  )!
  await act(async () => option.click())
}

it('이름 칸이 비어 있으면 지우기 버튼이 없고, 글자를 넣으면 이름 칸과 검색 버튼 사이에 보인다', async () => {
  await renderSearchBox()
  expect(clearButton()).toBeNull()

  await typeName('하늘')

  expect(
    [...container.querySelectorAll('button, input[type="search"]')].map((control) =>
      control.getAttribute('aria-label')
    )
  ).toEqual(['검색 대상', '캐릭터 이름', '검색어 지우기', '검색'])
  expect(clearButton()!.type).toBe('button')
})

it('입력한 이름과 별개로 서버나 모험단을 고른 동안만 검색 대상을 강조한다', async () => {
  await renderSearchBox('large')
  const scope = container.querySelector<HTMLButtonElement>('button[aria-label="검색 대상"]')!

  await typeName('하늘')
  expect(scope.dataset.filterActive).toBe('false')

  await chooseScope('카인')
  expect(scope.dataset.filterActive).toBe('true')

  await chooseScope('모험단')
  expect(scope.dataset.filterActive).toBe('true')

  await chooseScope('전체 서버')
  expect(scope.dataset.filterActive).toBe('false')
})

it('지우기 버튼을 누르면 이름만 비우고 초점을 이름 칸에 돌려주며, 고른 검색 대상은 그대로다', async () => {
  await renderSearchBox()
  await chooseScope('카인')
  await typeName('하늘')

  await act(async () => clearButton()!.click())

  expect(nameInput().value).toBe('')
  expect(document.activeElement).toBe(nameInput())
  expect(clearButton()).toBeNull()
  expect(container.querySelector('button[aria-label="검색 대상"]')?.textContent).toBe('카인')
})

it.each(['medium', 'large'] as const)(
  '%s 검색창은 모험단 이름 칸에서만 모험단의 최근 목록을 열고 선택한 이름을 채운다',
  async (size) => {
    useRecentAdventureStore.setState({ recentAdventures: ['모험단1'] })
    await renderSearchBox(size)
    await act(async () => nameInput().focus())
    expect(document.querySelector('[data-search-history-item]')).toBeNull()

    await chooseScope('모험단')
    await act(async () => nameInput().focus())
    const item = document.querySelector<HTMLButtonElement>('[data-search-history-item]')!
    expect(item.textContent).toBe('모험단1')
    expect(savedDropdown()).toBeNull()

    await act(async () => item.click())
    expect(nameInput().value).toBe('모험단1')
    expect(document.querySelector('[data-search-history-item]')).toBeNull()
  }
)

it('검색 결과를 새 탭에 여는 검색창은 입력하거나 최근 목록에서 고른 모험단을 새 탭에 연다', async () => {
  const open = vi.fn()
  vi.stubGlobal('open', open)
  useRecentAdventureStore.setState({ recentAdventures: ['모험단1'] })
  await renderSearchBox('medium', 'detail', true)
  await chooseScope('모험단')
  await act(async () => nameInput().focus())
  const item = document.querySelector<HTMLButtonElement>('[data-search-history-item]')!

  await act(async () => item.click())
  expect(open).toHaveBeenLastCalledWith(
    `/?adventureName=${encodeURIComponent('모험단1')}`,
    '_blank',
    'noopener,noreferrer'
  )

  await typeName('모험단2')
  await act(async () =>
    container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click()
  )
  expect(open).toHaveBeenLastCalledWith(
    `/?adventureName=${encodeURIComponent('모험단2')}`,
    '_blank',
    'noopener,noreferrer'
  )
})

it('최근 본 캐릭터가 있으면 지우기 버튼으로 비운 뒤 빈 이름 칸처럼 최근 목록을 연다', async () => {
  useRecentCharacterStore.setState({
    recentCharacters: [
      {
        serverId: 'prey',
        characterId: 'recent-1',
        characterName: '하늘',
        adventureName: null,
        guildId: null,
        guildName: null,
        level: 115,
        jobName: null,
        jobGrowName: null,
        fame: 126965,
        role: null,
        viewedAt: 0
      }
    ]
  })
  await renderSearchBox()
  await typeName('하')
  expect(savedDropdown()).toBeNull()

  await act(async () => clearButton()!.click())

  await vi.waitFor(() => expect(savedDropdown()).not.toBeNull())
})

function recentCharacter(
  characterId: string,
  characterName: string,
  level: number
): RecentCharacter {
  return {
    serverId: 'prey',
    characterId,
    characterName,
    adventureName: null,
    guildId: null,
    guildName: null,
    level,
    jobName: '합성 직업',
    jobGrowName: null,
    fame: null,
    role: null,
    viewedAt: 0
  }
}

it('최근 본 캐릭터는 첫 줄에 이름, 직업명과 만렙이 아닐 때의 레벨을, 둘째 줄에 서버와 명성을 둔다', async () => {
  useRecentCharacterStore.setState({
    recentCharacters: [
      {
        ...recentCharacter('recent-1', '만렙', 115),
        jobName: '격투가(여)',
        jobGrowName: '眞 넨마스터'
      },
      recentCharacter('recent-2', '육성', 110)
    ]
  })
  await renderSearchBox()

  const popup = await openSavedDropdown()
  const lines = [...popup.querySelectorAll('li a')].map((item) =>
    [...(item.children[1]?.children ?? [])].map((line) => line.textContent)
  )
  expect(lines).toEqual([
    ['만렙넨마스터(여)', '프레이-'],
    ['육성합성 직업Lv 110', '프레이-']
  ])
})

function savedCharacter(characterId: string, characterName: string): FavoriteCharacter {
  return { ...recentCharacter(characterId, characterName, 115), savedAt: 0 }
}

function savedDropdown(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[aria-label="최근 본 캐릭터와 즐겨찾기"]')
}

async function openSavedDropdown(): Promise<HTMLElement> {
  await act(async () => nameInput().focus())

  return vi.waitFor(() => {
    const dropdown = savedDropdown()
    expect(dropdown).not.toBeNull()

    return dropdown!
  })
}

function section(dropdown: HTMLElement, title: string): HTMLElement {
  return [...dropdown.querySelectorAll<HTMLElement>('section')].find(
    (element) => element.querySelector('h3')?.textContent === title
  )!
}

function rowTexts(element: HTMLElement): (string | null)[] {
  return [...element.querySelectorAll('li a')].map((link) => link.textContent)
}

function rowsNamed(...names: string[]): unknown[] {
  return names.map((name) => expect.stringContaining(name))
}

function favoriteButton(element: HTMLElement, characterName: string): HTMLButtonElement {
  const row = [...element.querySelectorAll('li')].find((item) =>
    item.textContent?.includes(characterName)
  )!

  return row.querySelector<HTMLButtonElement>('button[aria-label^="즐겨찾기"]')!
}

it.each(['medium', 'large'] as const)(
  '%s 검색창은 검색 결과를 새 탭에 열 때 최근 본 캐릭터와 즐겨찾기도 새 탭 링크로 표시한다',
  async (size) => {
    useRecentCharacterStore.setState({
      recentCharacters: [recentCharacter('recent-1', '하늘', 115)]
    })
    useFavoriteCharacterStore.setState({
      favoriteCharacters: [savedCharacter('favorite-1', '바다')]
    })
    await renderSearchBox(size, 'detail', true)

    const dropdown = await openSavedDropdown()
    const links = [...dropdown.querySelectorAll<HTMLAnchorElement>('li a')]

    expect(links.map((link) => [link.pathname, link.target, link.rel])).toEqual([
      ['/c/prey/recent-1', '_blank', 'noopener noreferrer'],
      ['/c/prey/favorite-1', '_blank', 'noopener noreferrer']
    ])
  }
)

it('작은 검색창은 저장된 캐릭터가 없으면 초점을 줘도 드롭다운을 열지 않는다', async () => {
  await renderSearchBox()

  await act(async () => nameInput().focus())

  expect(savedDropdown()).toBeNull()
})

it('작은 검색창 드롭다운은 최근 본 캐릭터 아래에 즐겨찾기를 최대 5줄 그리고, 즐겨찾기만 있으면 즐겨찾기 절만 연다', async () => {
  const favoriteCharacters = ['1', '2', '3', '4', '5', '6'].map((id) =>
    savedCharacter(`favorite-${id}`, `즐찾${id}`)
  )
  useFavoriteCharacterStore.setState({ favoriteCharacters })
  await renderSearchBox()

  const favoritesOnly = await openSavedDropdown()
  const favoriteSection = section(favoritesOnly, '즐겨찾기')

  expect([...favoritesOnly.querySelectorAll('h3')].map((title) => title.textContent)).toEqual([
    '즐겨찾기'
  ])
  expect(rowTexts(favoriteSection)).toEqual(rowsNamed('즐찾1', '즐찾2', '즐찾3', '즐찾4', '즐찾5'))

  await act(async () =>
    useRecentCharacterStore.setState({
      recentCharacters: [recentCharacter('recent-1', '하늘', 115)]
    })
  )

  expect([...favoritesOnly.querySelectorAll('h3')].map((title) => title.textContent)).toEqual([
    '최근 본 캐릭터',
    '즐겨찾기'
  ])
  expect(favoritesOnly.querySelector('li a')?.getAttribute('href')).toBe('/c/prey/recent-1')
})

it('작은 검색창에서 별을 눌러 즐겨찾기를 해제하면 그 줄이 빠지고 초점은 이름 칸으로 간다', async () => {
  useRecentCharacterStore.setState({ recentCharacters: [recentCharacter('recent-1', '하늘', 115)] })
  useFavoriteCharacterStore.setState({ favoriteCharacters: [savedCharacter('favorite-1', '바다')] })
  await renderSearchBox()
  const dropdown = await openSavedDropdown()
  const favoriteStar = favoriteButton(section(dropdown, '즐겨찾기'), '바다')
  expect(favoriteStar.getAttribute('aria-label')).toBe('즐겨찾기 해제')
  expect(favoriteStar.getAttribute('aria-pressed')).toBe('true')

  await act(async () => favoriteStar.focus())
  await act(async () => favoriteStar.click())

  expect(savedDropdown()).toBe(dropdown)
  expect([...dropdown.querySelectorAll('h3')].map((title) => title.textContent)).toEqual([
    '최근 본 캐릭터'
  ])
  expect(document.activeElement).toBe(nameInput())
  expect(useFavoriteCharacterStore.getState().favoriteCharacters).toEqual([])
})

it('큰 검색창은 저장된 캐릭터가 없어도 초점을 주면 두 절에 빈 줄 하나씩을 연다', async () => {
  await renderSearchBox('large')

  const dropdown = await openSavedDropdown()

  expect(
    [...dropdown.querySelectorAll('section')].map((element) => [
      element.querySelector('h3')?.textContent,
      element.querySelector('p')?.textContent
    ])
  ).toEqual([
    ['최근 본 캐릭터', '최근 본 캐릭터가 없습니다.'],
    ['즐겨찾기', '즐겨찾기한 캐릭터가 없습니다.']
  ])
})

it('큰 검색창은 최근 본 캐릭터 10명과 즐겨찾기 5명을 저장 순서대로 보이고 네트워크 요청을 내지 않는다', async () => {
  const fetchSpy = vi.fn()
  vi.stubGlobal('fetch', fetchSpy)
  const recentCharacters = Array.from({ length: 10 }, (_, index) =>
    recentCharacter(`recent-${index + 1}`, `최근${index + 1}`, 115)
  )

  useRecentCharacterStore.setState({ recentCharacters })
  useFavoriteCharacterStore.setState({
    favoriteCharacters: ['1', '2', '3', '4', '5', '6'].map((id) =>
      savedCharacter(`favorite-${id}`, `즐찾${id}`)
    )
  })
  await renderSearchBox('large')

  const dropdown = await openSavedDropdown()

  expect(dropdown.querySelector('[role="tab"]')).toBeNull()
  const recent = section(dropdown, '최근 본 캐릭터')
  const recentLinks = [...recent.querySelectorAll('li a')]
  expect(rowTexts(recent)).toEqual(
    rowsNamed(
      '최근1',
      '최근2',
      '최근3',
      '최근4',
      '최근5',
      '최근6',
      '최근7',
      '최근8',
      '최근9',
      '최근10'
    )
  )
  expect(recentLinks.map((link) => link.getAttribute('href'))).toEqual(
    recentCharacters.map(({ characterId }) => `/c/prey/${characterId}`)
  )
  expect(rowTexts(section(dropdown, '즐겨찾기'))).toEqual(
    rowsNamed('즐찾1', '즐찾2', '즐찾3', '즐찾4', '즐찾5')
  )
  expect(fetchSpy).not.toHaveBeenCalled()
})

it('큰 검색창에서 아래 방향키로 최근 마지막 항목까지 이동하고 그 캐릭터를 목록에서 지울 수 있다', async () => {
  const recentCharacters = Array.from({ length: 10 }, (_, index) =>
    recentCharacter(`recent-${index + 1}`, `최근${index + 1}`, 115)
  )

  const favorite = savedCharacter('favorite-1', '바다')

  useRecentCharacterStore.setState({ recentCharacters })
  useFavoriteCharacterStore.setState({ favoriteCharacters: [favorite] })
  await renderSearchBox('large')
  const dropdown = await openSavedDropdown()

  for (const { characterId } of recentCharacters) {
    await act(async () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
      )
    )
    expect(document.activeElement?.getAttribute('href')).toBe(`/c/prey/${characterId}`)
  }

  const remove = document.activeElement
    ?.closest('li')
    ?.querySelector<HTMLButtonElement>('button[aria-label="최근10 최근 목록에서 지우기"]')

  expect(remove).toBeInstanceOf(HTMLButtonElement)
  await act(async () => remove!.focus())
  await act(async () => remove!.click())

  expect(document.activeElement).toBe(nameInput())
  expect(dropdown.querySelector('a[href="/c/prey/recent-10"]')).toBeNull()
  expect(useRecentCharacterStore.getState().recentCharacters).toEqual(recentCharacters.slice(0, 9))
  expect(rowTexts(section(dropdown, '즐겨찾기'))).toEqual(rowsNamed('바다'))
})

it('최근 본 캐릭터의 별로 즐겨찾기에 추가하고 즐겨찾기에서 해제해도 드롭다운은 열린 채로 유지된다', async () => {
  useRecentCharacterStore.setState({ recentCharacters: [recentCharacter('recent-1', '하늘', 115)] })
  await renderSearchBox('large')
  const dropdown = await openSavedDropdown()
  const recentStar = favoriteButton(section(dropdown, '최근 본 캐릭터'), '하늘')
  expect(recentStar.getAttribute('aria-label')).toBe('즐겨찾기에 더하기')
  expect(recentStar.getAttribute('aria-pressed')).toBe('false')

  await act(async () => recentStar.focus())
  await act(async () => recentStar.click())

  expect(rowTexts(section(dropdown, '즐겨찾기'))).toEqual(rowsNamed('하늘'))
  const favoriteStar = favoriteButton(section(dropdown, '즐겨찾기'), '하늘')
  expect(favoriteStar.getAttribute('aria-label')).toBe('즐겨찾기 해제')
  expect(favoriteStar.getAttribute('aria-pressed')).toBe('true')
  expect(recentStar.getAttribute('aria-label')).toBe('즐겨찾기 해제')
  expect(recentStar.getAttribute('aria-pressed')).toBe('true')

  await act(async () => favoriteStar.focus())
  await act(async () => favoriteStar.click())

  expect(savedDropdown()).toBe(dropdown)
  expect(section(dropdown, '즐겨찾기').querySelector('p')?.textContent).toBe(
    '즐겨찾기한 캐릭터가 없습니다.'
  )
  expect(recentStar.getAttribute('aria-label')).toBe('즐겨찾기에 더하기')
  expect(recentStar.getAttribute('aria-pressed')).toBe('false')
  expect(document.activeElement).toBe(nameInput())
  expect(useFavoriteCharacterStore.getState().favoriteCharacters).toEqual([])
})

it('큰 검색창에서 아래 방향키를 누르면 첫 항목으로 가고, 다시 누르면 즐겨찾기 절로 넘어간다', async () => {
  useRecentCharacterStore.setState({ recentCharacters: [recentCharacter('recent-1', '하늘', 115)] })
  useFavoriteCharacterStore.setState({ favoriteCharacters: [savedCharacter('favorite-1', '바다')] })
  await renderSearchBox('large')
  const dropdown = await openSavedDropdown()
  const [recentLink, favoriteLink] = dropdown.querySelectorAll<HTMLAnchorElement>('li a')

  await act(async () =>
    nameInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
  )
  expect(document.activeElement).toBe(recentLink)

  await act(async () =>
    recentLink.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
  )
  expect(document.activeElement).toBe(favoriteLink)
})

it('큰 검색창에 한 글자를 쓰면 드롭다운이 닫히고 지우면 다시 열린다', async () => {
  await renderSearchBox('large')
  await openSavedDropdown()

  await typeName('하')
  await vi.waitFor(() => expect(savedDropdown()).toBeNull())

  await typeName('')
  await vi.waitFor(() => expect(savedDropdown()).not.toBeNull())
})

it('시뮬레이터로 보내는 검색창은 검색 대상에 모험단을 두지 않는다', async () => {
  await renderSearchBox('large', 'simulator')

  await act(async () =>
    container.querySelector<HTMLButtonElement>('button[aria-label="검색 대상"]')!.click()
  )

  const options = [...document.querySelectorAll('[role="option"]')].map((item) => item.textContent)
  expect(options[0]).toBe('전체')
  expect(options).not.toContain('모험단')
})

it('시뮬레이터로 보내는 큰 검색창의 최근 본 캐릭터와 즐겨찾기 항목은 그 캐릭터의 시뮬레이터로 간다', async () => {
  useRecentCharacterStore.setState({ recentCharacters: [recentCharacter('recent-1', '하늘', 115)] })
  useFavoriteCharacterStore.setState({ favoriteCharacters: [savedCharacter('favorite-1', '바다')] })
  await renderSearchBox('large', 'simulator')

  const dropdown = await openSavedDropdown()

  expect([...dropdown.querySelectorAll('li a')].map((link) => link.getAttribute('href'))).toEqual([
    '/c/prey/recent-1/simulator',
    '/c/prey/favorite-1/simulator'
  ])
})

it('시뮬레이터로 보내는 작은 검색창의 최근 본 캐릭터 항목은 그 캐릭터의 시뮬레이터로 간다', async () => {
  useRecentCharacterStore.setState({ recentCharacters: [recentCharacter('recent-1', '하늘', 115)] })
  await renderSearchBox('medium', 'simulator')

  const popup = await openSavedDropdown()
  expect(popup.querySelector('li a')?.getAttribute('href')).toBe('/c/prey/recent-1/simulator')
})
