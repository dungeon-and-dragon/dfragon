// @vitest-environment jsdom
import { RouterProvider } from '@tanstack/react-router'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { OwnedAdventure } from '#entities/account'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import {
  storyAdventureActivity,
  storyAdventureEquipment,
  storyAdventureSeasonDays,
  storyAdventureTimeline,
  storyAdventureWeekly
} from '#pages/weekly/api/adventure.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { server } from '#testing/test-support/msw-server'
import { TODAY_GRADE_URL } from '#widgets/global-bar/api/today-grade.handlers'
import { getRouter } from './router'

vi.mock('#app/RootDocument', () => ({
  RootDocument: ({ children }: { children: React.ReactNode }) => children
}))

const profile = { id: '1', displayName: '프로필1', username: 'profile1', avatarUrl: null }
const accessHeader = 'X-DFragon-Account-Id'
const adventurePath = `${API_BASE_URL}/account/adventures`
const initialAdventure: OwnedAdventure = {
  adventureId: '31',
  adventureName: '모험단1',
  alias: null,
  color: 'blue',
  needsVerification: false,
  defaultVisible: true,
  defaultWeekly: true
}
const roster = storyAdventureWeekly.characters.slice(0, 2).map((row, index) => ({
  ...row,
  adventureName: initialAdventure.adventureName,
  visible: index === 0,
  weekly: index === 0
}))
const firstCharacter = roster[0]!
const excludedCharacter = roster[1]!
let container: HTMLDivElement
let root: Root
let account: typeof profile | null

beforeEach(() => {
  localStorage.clear()
  account = profile
  vi.stubGlobal('scrollTo', vi.fn())
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  server.use(
    http.get(TODAY_GRADE_URL, () =>
      HttpResponse.json({ percent: 85, expiresAt: new Date(Date.now() + 60_000).toISOString() })
    ),
    http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account })),
    oathCatalogHandlers.notUploaded
  )
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open(path: string): Promise<void> {
  window.history.replaceState(null, '', path)
  const router = getRouter()
  await act(async () => root.render(<RouterProvider router={router} />))
}

function main(): HTMLElement {
  return container.querySelector('main')!
}

async function shown(text: string): Promise<void> {
  await vi.waitFor(() => expect(main().textContent).toContain(text))
}

async function click(selector: string): Promise<void> {
  const element = await vi.waitFor(() => {
    const target = container.querySelector<HTMLElement>(selector)
    expect(target).not.toBeNull()

    return target!
  })
  await act(async () => element.click())
}

async function clickText(selector: string, text: string): Promise<void> {
  const element = await vi.waitFor(() => {
    const target = [...container.querySelectorAll<HTMLElement>(selector)].find(
      (element) => element.textContent?.trim() === text
    )
    expect(target).toBeDefined()

    return target!
  })
  await act(async () => element.click())
}

function fail(status: number): HttpResponse<object> {
  return HttpResponse.json({ error: { code: 'MOCK_FAILURE' } }, { status })
}

it('전체 조회의 일부 실패에도 남은 모험단을 관리하고 계정 교체 뒤 이전 행과 선택을 사용하지 않는다', async () => {
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  const third = { ...initialAdventure, adventureId: '33', adventureName: '모험단3' }
  const rosterReads: string[] = []
  server.use(
    http.get(adventurePath, ({ request }) => {
      const id = request.headers.get(accessHeader)

      return HttpResponse.json({ adventures: id === '1' ? [initialAdventure, second] : [third] })
    }),
    http.get(`${adventurePath}/:adventureId/characters`, ({ params, request }) => {
      const id = String(params.adventureId)
      rosterReads.push(`${request.headers.get(accessHeader)}/${id}`)
      if (id === '32') {
        return fail(500)
      }
      const characters =
        id === '31' ? roster : [{ ...firstCharacter, characterName: '새계정캐릭터' }]

      return HttpResponse.json({ adventureName: '모험단', characters })
    }),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly))
  )

  await open('/adventures')
  await shown('모험단2 캐릭터를 조회하지 못했습니다.')
  await shown(firstCharacter.characterName)
  expect(main().querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe(
    '전체 보기'
  )

  await clickText('main button', '모험단별 그룹')
  await shown('모험단별 그룹')
  expect(main().querySelectorAll('details')).toHaveLength(2)
  await clickText('[role="tab"]', '모험단1')
  await shown('수정')
  const stored = localStorage.getItem('dfragon:adventures:preferences:1')
  expect(JSON.parse(stored ?? '{}')).toMatchObject({ adventureId: '31', view: 'grouped' })
  await clickText('.site-sidebar a', '모험단')
  await shown('수정')
  expect(main().querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe(
    '모험단1'
  )

  await clickText('main button', '수정')
  await shown('모험단 설정')
  const preferences = { adventureId: '33', view: 'combined', sort: 'ascending' }
  localStorage.setItem('dfragon:adventures:preferences:2', JSON.stringify(preferences))
  account = { ...profile, id: '2', displayName: '프로필2' }
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await shown('새계정캐릭터')
  expect([...main().querySelectorAll('tbody a')].map((link) => link.textContent)).not.toContain(
    firstCharacter.characterName
  )
  expect(main().querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe(
    '모험단3'
  )
  expect(main().textContent).not.toContain('모험단 설정')
  expect(JSON.parse(localStorage.getItem('dfragon:adventures:preferences:2') ?? '{}')).toEqual(
    preferences
  )
  expect(rosterReads).toContain('2/33')
  expect(rosterReads).not.toContain('2/31')
})

it('행 공개 변경과 일괄 숙제 설정이 독립적으로 저장된다', async () => {
  let characters = roster.map((row) => ({ ...row }))
  const changes: unknown[] = []
  let rejectChange = false
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({ adventureName: '모험단1', characters })
    ),
    http.get(`${adventurePath}/31/weekly`, () =>
      HttpResponse.json({
        ...storyAdventureWeekly,
        characters: characters.filter((row) => row.weekly)
      })
    ),
    http.post(`${adventurePath}/31/characters`, async ({ request }) => {
      const body = (await request.json()) as {
        accountId: string
        targets: { serverId: string; characterId: string }[]
        visible?: boolean
        weekly?: boolean
      }
      changes.push(body)
      if (rejectChange) {
        return fail(502)
      }
      const { targets, accountId: _, ...patch } = body
      characters = characters.map((row) => {
        if (
          targets.some(
            (target) => target.serverId === row.serverId && target.characterId === row.characterId
          )
        ) {
          return { ...row, ...patch }
        }

        return row
      })

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=%2231%22')
  await shown(excludedCharacter.characterName)
  expect(main().textContent).toContain('제외')
  await click(`main button[aria-label="${excludedCharacter.characterName} 공개하기"]`)
  await vi.waitFor(() =>
    expect(
      main().querySelector(`button[aria-label="${excludedCharacter.characterName} 숨기기"]`)
    ).not.toBeNull()
  )
  expect(characters[1]).toMatchObject({ visible: true, weekly: false })

  await clickText('main button', '수정')
  await click(`main [aria-label="${excludedCharacter.characterName} 선택"]`)
  await clickText('main button', '숙제 포함')
  await vi.waitFor(() =>
    expect(
      main().querySelector(`[aria-label="${excludedCharacter.characterName} 숙제 제외"]`)
    ).not.toBeNull()
  )
  expect(characters[1]).toMatchObject({ visible: true, weekly: true })

  await clickText('main button', '숨김')
  await vi.waitFor(() =>
    expect(
      main().querySelector(`button[aria-label="${excludedCharacter.characterName} 공개하기"]`)
    ).not.toBeNull()
  )
  expect(characters[1]).toMatchObject({ visible: false, weekly: true })
  const target = {
    serverId: excludedCharacter.serverId,
    characterId: excludedCharacter.characterId
  }
  expect(changes).toEqual([
    { accountId: '1', targets: [target], visible: true },
    { accountId: '1', targets: [target], weekly: true },
    { accountId: '1', targets: [target], visible: false }
  ])

  await click('main [aria-label="전체 선택"]')
  await clickText('main button', '숙제 제외')
  await vi.waitFor(() =>
    expect(
      main().querySelector(`[aria-label="${firstCharacter.characterName} 숙제 포함"]`)
    ).not.toBeNull()
  )
  expect(changes[3]).toEqual({
    accountId: '1',
    targets: [
      { serverId: firstCharacter.serverId, characterId: firstCharacter.characterId },
      target
    ],
    weekly: false
  })

  rejectChange = true
  await clickText('main button', '공개')
  await shown('요청을 처리하지 못했습니다.')
  expect(
    main().querySelector(`button[aria-label="${excludedCharacter.characterName} 공개하기"]`)
  ).not.toBeNull()
  expect(characters[1]).toMatchObject({ visible: false, weekly: false })
})

it.each([
  ['OWNED_ADVENTURE_NOT_FOUND', 404],
  ['ADVENTURE_REVERIFICATION_REQUIRED', 409]
] as const)(
  '관리 권한 재조회가 %s이면 기존 캐릭터를 지우고 최신 연동 목록을 사용한다',
  async (code, status) => {
    const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
    let denied = false
    let listReads = 0
    let changed = false
    server.use(
      http.get(adventurePath, () => {
        listReads++
        const first = { ...initialAdventure, needsVerification: changed && status === 409 }
        const adventures = changed && status === 404 ? [second] : [first, second]

        return HttpResponse.json({ adventures })
      }),
      http.get(`${adventurePath}/:adventureId/characters`, ({ params }) => {
        if (params.adventureId === '32') {
          return HttpResponse.json({ adventureName: '모험단2', characters: [] })
        }

        if (denied) {
          changed = true

          return HttpResponse.json({ error: { code } }, { status })
        }

        return HttpResponse.json({ adventureName: '모험단1', characters: roster })
      }),
      http.get(`${adventurePath}/:adventureId/weekly`, () =>
        HttpResponse.json(storyAdventureWeekly)
      )
    )

    await open('/adventures?adventureId=%2231%22')
    await shown(firstCharacter.characterName)
    denied = true
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
    await vi.waitFor(() => expect(changed).toBe(true))
    await vi.waitFor(() => expect(main().querySelector('tbody')).toBeNull())
    expect(listReads).toBeGreaterThan(1)
    if (status === 404) {
      expect(main().querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe(
        '전체 보기'
      )
      expect(
        [...main().querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim())
      ).not.toContain('모험단1')
      expect(
        JSON.parse(localStorage.getItem('dfragon:adventures:preferences:1') ?? '{}')
      ).toMatchObject({ adventureId: 'all' })
    } else {
      expect(
        main().querySelector('a[href^="/account/adventure-verification?"]')?.textContent?.trim()
      ).toBe('재인증')
    }
  }
)

it('이미 연동한 실제 이름은 발급을 막고 같은 계정의 별칭으로 입력을 바꾸면 발급할 수 있다', async () => {
  const requests: unknown[] = []
  const alias = '계정 별칭'
  server.use(
    http.get(adventurePath, () =>
      HttpResponse.json({ adventures: [{ ...initialAdventure, alias }] })
    ),
    http.post(`${API_BASE_URL}/account/adventure-verifications`, async ({ request }) => {
      requests.push(await request.json())

      return HttpResponse.json({
        challenge: {
          id: '6c0910e9-37c8-4399-b5a3-35bb0a6223e7',
          serverId: 'cain',
          jobName: '眞 웨펀마스터',
          fame: 136_647,
          slotId: 'JACKET',
          expiresAt: new Date(Date.now() + 90_000).toISOString(),
          remainingAttempts: 10,
          nextAttemptAt: null
        }
      })
    })
  )

  await open('/account/adventure-verification')
  await shown('1 / 10')
  const form = main().querySelector('form')!
  const input = form.querySelector('input')!
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!

  async function enterName(name: string): Promise<void> {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, name)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  await enterName(` ${initialAdventure.adventureName} `)
  expect(main().querySelector('[role="alert"]')?.textContent).toBe('이미 연동한 모험단입니다.')
  expect(submit.disabled).toBe(true)
  await act(async () => form.requestSubmit())
  expect(requests).toEqual([])

  await enterName(alias)
  expect(main().querySelector('[role="alert"]')).toBeNull()
  expect(submit.disabled).toBe(false)
  await act(async () => form.requestSubmit())
  await shown('캐릭터명 비공개')
  expect(requests).toEqual([{ accountId: '1', adventureName: alias }])
})

it('정상 연동된 모험단의 ID로 재인증 주소를 열어도 발급을 막는다', async () => {
  const issue = vi.fn(() => fail(500))
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.post(`${API_BASE_URL}/account/adventure-verifications`, issue)
  )

  await open('/account/adventure-verification?adventureId=%2231%22')
  await shown('이미 연동한 모험단입니다.')
  const form = main().querySelector('form')!
  expect(form.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true)
  await act(async () => form.requestSubmit())
  expect(issue).not.toHaveBeenCalled()
})

it('10개를 연동한 계정의 재인증은 모험단 이름 대신 선택한 소유 모험단 ID를 보낸다', async () => {
  const requests: unknown[] = []
  server.use(
    http.get(adventurePath, () =>
      HttpResponse.json({
        adventures: Array.from({ length: 10 }, (_, index) => ({
          ...initialAdventure,
          adventureId: String(31 + index),
          adventureName: `모험단${index + 1}`,
          needsVerification: index === 0
        }))
      })
    ),
    http.post(`${API_BASE_URL}/account/adventure-verifications`, async ({ request }) => {
      requests.push(await request.json())

      return HttpResponse.json({
        challenge: {
          id: '6c0910e9-37c8-4399-b5a3-35bb0a6223e7',
          serverId: 'cain',
          jobName: '眞 웨펀마스터',
          fame: 136_647,
          slotId: 'JACKET',
          expiresAt: new Date(Date.now() + 90_000).toISOString(),
          remainingAttempts: 10,
          nextAttemptAt: null
        }
      })
    })
  )

  await open('/account/adventure-verification?adventureId=%2231%22')
  await shown('모험단1')
  await clickText('main button', '인증 시작')
  await shown('캐릭터명 비공개')
  expect(requests).toEqual([{ accountId: '1', adventureId: '31' }])
})

it('소유 모험단 상세의 활동, 장비, 타임라인과 갱신은 소유자 ID 경로를 사용한다', async () => {
  const scoped: string[] = []
  const refresh: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/:section`, ({ params, request }) => {
      const section = String(params.section)
      scoped.push(`${section}/${request.headers.get(accessHeader)}`)
      switch (section) {
        case 'activity':
          return HttpResponse.json(storyAdventureActivity())
        case 'weekly':
          return HttpResponse.json(storyAdventureWeekly)
        case 'equipment':
          return HttpResponse.json(storyAdventureEquipment(null, null))
        case 'timeline':
          return HttpResponse.json(storyAdventureTimeline(null))
        case 'refresh':
          return HttpResponse.json({ pending: false })
        default:
          return fail(404)
      }
    }),
    http.get(`${adventurePath}/31/activity/seasons/:season/days`, ({ request, params }) => {
      scoped.push(`days/${request.headers.get(accessHeader)}`)

      return HttpResponse.json(storyAdventureSeasonDays(Number(params.season)))
    }),
    http.post(`${adventurePath}/31/refresh`, async ({ request }) => {
      refresh.push(await request.json())

      return HttpResponse.json({ accepted: true })
    })
  )

  await open('/adventures/owned/31')
  await vi.waitFor(() => expect(scoped).toContain('activity/1'))
  await vi.waitFor(() => expect(scoped).toContain('weekly/1'))
  await vi.waitFor(() => expect(scoped).toContain('days/1'))
  await clickText('main button', '갱신')
  await vi.waitFor(() => expect(scoped).toContain('refresh/1'))
  expect(refresh).toEqual([{ accountId: '1' }])

  await clickText('main nav a', '장비')
  await vi.waitFor(() => expect(scoped).toContain('equipment/1'))
  await clickText('main nav a', '타임라인')
  await vi.waitFor(() => expect(scoped).toContain('timeline/1'))
  expect(window.location.pathname).toBe('/adventures/owned/31/timeline')
})
it('별칭, 색상, 기본값과 드래그 순서를 저장하고 새로 열면 서버 값을 복구한다', async () => {
  let adventures = [
    { ...initialAdventure },
    { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  ]
  const settings: unknown[] = []
  const orders: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures })),
    http.get(`${adventurePath}/:adventureId/characters`, () =>
      HttpResponse.json({
        adventureName: '모험단',
        characters: roster
      })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/settings`, async ({ request }) => {
      const body = (await request.json()) as Partial<OwnedAdventure> & { accountId: string }
      settings.push(body)
      const { accountId: _, ...patch } = body
      adventures = adventures.map((adventure) =>
        adventure.adventureId === '31' ? { ...adventure, ...patch } : adventure
      )

      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${adventurePath}/order`, async ({ request }) => {
      const body = (await request.json()) as { accountId: string; adventureIds: string[] }
      orders.push(body)
      adventures = body.adventureIds.map(
        (adventureId) => adventures.find((adventure) => adventure.adventureId === adventureId)!
      )

      return new HttpResponse(null, { status: 204 })
    })
  )

  const settingsPath = '/adventures?adventureId=%2231%22&panel=settings'
  await open(settingsPath)
  await shown('모험단 설정')
  const input = main().querySelector<HTMLInputElement>('input[placeholder="모험단1"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      input,
      ' 계정 별칭 '
    )
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await clickText('main button', '저장')
  await vi.waitFor(() =>
    expect(main().querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()).toBe(
      '계정 별칭'
    )
  )
  await click('main input[type="radio"][aria-label="초록"]')
  await vi.waitFor(() =>
    expect(main().querySelector<HTMLInputElement>('input[aria-label="초록"]')?.checked).toBe(true)
  )
  await click('main fieldset label [role="switch"]')
  await vi.waitFor(() =>
    expect(
      main().querySelector('fieldset label [role="switch"]')?.getAttribute('aria-checked')
    ).toBe('false')
  )

  const source = main().querySelector('button[aria-label="모험단2 순서 변경"]')!
  const target = main().querySelector('button[aria-label="계정 별칭 순서 변경"]')!
  const drag = new Event('dragstart', { bubbles: true })
  const drop = new Event('drop', { bubbles: true })
  let draggedId = ''
  const data = {
    setData: (_: string, id: string) => {
      draggedId = id
    },
    getData: () => draggedId
  }
  Object.defineProperty(drag, 'dataTransfer', { value: data })
  Object.defineProperty(drop, 'dataTransfer', { value: data })
  await act(async () => {
    source.dispatchEvent(drag)
    target.dispatchEvent(drop)
  })
  await vi.waitFor(() => expect(orders).toEqual([{ accountId: '1', adventureIds: ['32', '31'] }]))
  expect(settings).toEqual([
    { accountId: '1', alias: '계정 별칭' },
    { accountId: '1', color: 'green' },
    { accountId: '1', defaultVisible: false }
  ])

  await act(async () => root.unmount())
  localStorage.clear()
  root = createRoot(container)
  await open(settingsPath)
  await shown('계정 별칭')
  expect(
    [...main().querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim())
  ).toEqual(['전체 보기', '모험단2', '계정 별칭'])
  expect(main().querySelector<HTMLInputElement>('input[aria-label="초록"]')?.checked).toBe(true)
  expect(main().querySelector('fieldset label [role="switch"]')?.getAttribute('aria-checked')).toBe(
    'false'
  )
})

it('모험단 수정에서 캐릭터 순서를 저장하고 개별, 그룹과 통합 기본 순서에 반영한다', async () => {
  const high = { ...firstCharacter, fame: 130_000 }
  const low = { ...excludedCharacter, fame: 90_000 }
  const middle = {
    ...high,
    characterId: 'character-middle',
    characterName: '중간 캐릭터',
    fame: 110_000
  }
  const other = {
    ...high,
    characterId: 'character-other',
    characterName: '다른 모험단 캐릭터',
    fame: 120_000
  }
  const second = { ...initialAdventure, adventureId: '32', adventureName: '모험단2' }
  let characters = [high, middle, low]
  let saved = false
  let rejected = true
  const saves: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure, second] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters,
        ...(saved && { customOrder: true })
      })
    ),
    http.get(`${adventurePath}/32/characters`, () =>
      HttpResponse.json({ adventureName: second.adventureName, characters: [other] })
    ),
    http.get(`${adventurePath}/:adventureId/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters/order`, async ({ request }) => {
      const body = (await request.json()) as {
        accountId: string
        characters: { serverId: string; characterId: string }[]
      }
      saves.push(body)
      if (rejected) {
        return fail(502)
      }
      characters = body.characters.map(
        ({ serverId, characterId }) =>
          characters.find((row) => row.serverId === serverId && row.characterId === characterId)!
      )
      saved = true

      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${API_BASE_URL}/public/adventures/31/characters`, () =>
      HttpResponse.json({
        adventureId: '31',
        adventureName: initialAdventure.adventureName,
        characters: [high]
      })
    )
  )

  function names(): (string | null)[] {
    return [...main().querySelectorAll('tbody tr a')].map((link) => link.textContent)
  }

  function expectNames(expected: { characterName: string }[]): void {
    expect(names()).toEqual(expected.map(({ characterName }) => characterName))
  }

  expect(localStorage.getItem('dfragon:adventures:preferences:1')).toBeNull()
  await open('/adventures?adventureId=%2231%22&panel=preview')
  await shown(high.characterName)
  expect(main().querySelector('dl')).toBeNull()
  expect(main().textContent).not.toContain('공개 미리보기')
  expect(main().textContent).not.toContain('주간 클리어')
  expectNames([high, middle, low])

  await clickText('main th button', '명성')
  await vi.waitFor(() => expectNames([low, middle, high]))
  await clickText('main button', '수정')
  await shown('순서 저장')
  expectNames([high, middle, low])
  await click(`main button[aria-label="${low.characterName} 위로"]`)
  expectNames([high, low, middle])
  expect(saves).toEqual([])

  const data = {
    value: '',
    setData(_type: string, value: string) {
      this.value = value
    },
    getData() {
      return this.value
    }
  }
  const handle = main().querySelector(`button[aria-label="${middle.characterName} 순서 변경"]`)!
  const target = main()
    .querySelector(`button[aria-label="${high.characterName} 순서 변경"]`)!
    .closest('tr')!
  const drag = Object.assign(new Event('dragstart', { bubbles: true }), { dataTransfer: data })
  const drop = Object.assign(new Event('drop', { bubbles: true }), { dataTransfer: data })
  await act(async () => {
    handle.dispatchEvent(drag)
    target.dispatchEvent(drop)
  })
  const expectedOrder = [middle, high, low]
  expectNames(expectedOrder)
  expect(saves).toEqual([])

  await clickText('main button', '순서 저장')
  await shown('요청을 처리하지 못했습니다.')
  expectNames(expectedOrder)
  expect(characters.map(({ characterName }) => characterName)).toEqual([
    high.characterName,
    middle.characterName,
    low.characterName
  ])

  rejected = false
  await clickText('main button', '순서 저장')
  await vi.waitFor(() => expect(saved).toBe(true))
  await clickText('main button', '관리로 돌아가기')
  await vi.waitFor(() => expectNames(expectedOrder))
  expect(main().querySelector('[aria-label="캐릭터 정렬"]')?.textContent).toBe('저장 순서')
  const submission = {
    accountId: '1',
    characters: expectedOrder.map(({ serverId, characterId }) => ({ serverId, characterId }))
  }
  expect(saves).toEqual([submission, submission])

  await act(async () => root.unmount())
  root = createRoot(container)
  await open('/adventures?adventureId=%2231%22')
  await vi.waitFor(() => expectNames(expectedOrder))
  await clickText('[role="tab"]', '전체 보기')
  await vi.waitFor(() => expectNames([middle, other, high, low]))
  await clickText('main th button', '명성')
  await vi.waitFor(() => expectNames([high, other, middle, low]))

  await click('main button[aria-label="캐릭터 정렬"]')
  const savedOption = await vi.waitFor(() => {
    const found = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (option) => option.textContent === '저장 순서'
    )
    expect(found).toBeDefined()

    return found!
  })
  await act(async () => savedOption.click())
  await clickText('main button', '모험단별 그룹')
  await vi.waitFor(() => expectNames([middle, high, low, other]))
})

it('명단이 바뀌어 저장하지 못하면 편집한 순서에 현재 캐릭터만 반영해 다시 저장한다', async () => {
  const removed = { ...firstCharacter, characterId: 'removed', characterName: '삭제된 캐릭터' }
  const added = { ...firstCharacter, characterId: 'added', characterName: '추가된 캐릭터' }
  let characters = [firstCharacter, excludedCharacter, removed]
  let customOrder = false
  const saves: unknown[] = []
  server.use(
    http.get(adventurePath, () => HttpResponse.json({ adventures: [initialAdventure] })),
    http.get(`${adventurePath}/31/characters`, () =>
      HttpResponse.json({
        adventureName: initialAdventure.adventureName,
        characters,
        customOrder
      })
    ),
    http.get(`${adventurePath}/31/weekly`, () => HttpResponse.json(storyAdventureWeekly)),
    http.post(`${adventurePath}/31/characters/order`, async ({ request }) => {
      const body = await request.json()
      saves.push(body)
      if (saves.length === 1) {
        characters = [firstCharacter, excludedCharacter, added]

        return HttpResponse.json(
          {
            error: {
              code: 'INVALID_ADVENTURE_SELECTION',
              message: '모험단과 캐릭터 목록을 다시 확인해 주세요.'
            }
          },
          { status: 400 }
        )
      }
      characters = [excludedCharacter, firstCharacter, added]
      customOrder = true

      return new HttpResponse(null, { status: 204 })
    })
  )

  await open('/adventures?adventureId=%2231%22&panel=settings')
  await shown(removed.characterName)
  await click(`main button[aria-label="${excludedCharacter.characterName} 위로"]`)
  await clickText('main button', '순서 저장')
  await shown('모험단과 캐릭터 목록을 다시 확인해 주세요.')
  expect([...main().querySelectorAll('tbody tr a')].map((link) => link.textContent)).toEqual(
    [excludedCharacter, firstCharacter, added].map(({ characterName }) => characterName)
  )
  await clickText('main button', '순서 저장')
  await vi.waitFor(() => expect(customOrder).toBe(true))
  expect(saves).toEqual([
    {
      accountId: '1',
      characters: [excludedCharacter, firstCharacter, removed].map(({ serverId, characterId }) => ({
        serverId,
        characterId
      }))
    },
    {
      accountId: '1',
      characters: [excludedCharacter, firstCharacter, added].map(({ serverId, characterId }) => ({
        serverId,
        characterId
      }))
    }
  ])
})
