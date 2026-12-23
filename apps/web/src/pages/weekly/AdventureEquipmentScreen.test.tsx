// @vitest-environment jsdom
import { delay, HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  type AdventureEquipment,
  EQUIPMENT_SLOTS,
  type EquipmentCharacter
} from '#entities/adventure-guild'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { OATH_CATALOG_URL, oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestOwnedAdventure } from '#testing/test-support/TestOwnedAdventure'
import { TestRouter } from '#testing/test-support/test-router'
import { ADVENTURE_EQUIPMENT_URL } from './api/adventure.handlers'
import { AdventureEquipmentScreen } from './AdventureEquipmentScreen'
import { EquipmentSkeleton } from './EquipmentBoard'
import { DEFAULT_EQUIPMENT_ORDER, defaultEquipmentColumnLayout } from './equipment-layout'
import type { EquipmentSearch } from './equipment-search'

// 세트 id는 웹의 줄임말 표에 있는 게임 값이다.
const FAIRY = '4ee7bd5912cda6e2a24c1f36d5202b46'
const ONYX = '11f7d203a05ea6f13300c0facb39f11e'

let container: HTMLDivElement
let root: Root
let requests: string[]
let changes: EquipmentSearch[]

beforeEach(() => {
  localStorage.clear()
  requests = []
  changes = []
  server.use(oathCatalogHandlers.notUploaded)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  localStorage.clear()
})

function character(
  index: number,
  serverId: EquipmentCharacter['serverId'],
  fame: number,
  equipment: EquipmentCharacter['equipment'] = [],
  oaths: EquipmentCharacter['oaths'] = []
): EquipmentCharacter {
  return {
    serverId,
    characterId: `character-${index}`,
    characterName: `합성${index}`,
    adventureName: '합성 모험단',
    level: 115,
    jobId: 'job-1',
    jobGrowId: 'grow-1',
    jobName: '합성 직업',
    jobGrowName: '眞 합성 전직',
    fame,
    guildId: null,
    guildName: null,
    role: null,
    score: null,
    equipment,
    oaths
  }
}

function holding(setItemId: string, slot: string, rarity: string, count = 1) {
  return {
    setItemId,
    slot,
    rarity,
    itemId: `${slot}-${rarity}`,
    itemName: `${rarity} ${slot}`,
    count
  }
}

const lowFameHoldings = [holding(ONYX, '상의', '에픽')]
const highFameHoldings = [
  holding(ONYX, '상의', '에픽', 2),
  holding(ONYX, '상의', '태초', 2),
  holding(FAIRY, '하의', '레전더리')
]
const highFameOaths: EquipmentCharacter['oaths'] = [
  {
    setItemId: ONYX,
    kind: 'oath',
    rarity: '태초',
    itemId: 'oath-1',
    itemName: '합성 서약',
    count: 1
  },
  {
    setItemId: ONYX,
    kind: 'crystal',
    rarity: '에픽',
    itemId: 'crystal-1',
    itemName: '합성 결정',
    count: 3
  },
  {
    setItemId: ONYX,
    kind: 'crystal',
    rarity: '태초',
    itemId: 'crystal-2',
    itemName: '합성 태초 결정',
    count: 5
  },
  {
    setItemId: ONYX,
    kind: 'crystal',
    rarity: '레전더리',
    itemId: 'crystal-3',
    itemName: '합성 레전더리 결정',
    count: 9
  }
]
const cainCharacters = [
  character(1, 'cain', 100, lowFameHoldings),
  character(2, 'cain', 300, highFameHoldings, highFameOaths)
]
const sirocoCharacter = character(3, 'siroco', 200)

const equipment: AdventureEquipment = {
  adventureName: '합성 모험단',
  sets: [
    { setItemId: ONYX, setItemName: '칠흑의 정화 세트' },
    { setItemId: FAIRY, setItemName: '소울 페어리 세트' },
    { setItemId: 'unlisted-set', setItemName: '가나다 세트' }
  ],
  servers: [
    { serverId: 'cain', characters: cainCharacters },
    { serverId: 'siroco', characters: [] }
  ],
  selected: { serverId: 'cain', setItemId: ONYX }
}
const sirocoFairy: AdventureEquipment = {
  ...equipment,
  servers: [
    { serverId: 'cain', characters: [] },
    { serverId: 'siroco', characters: [sirocoCharacter] }
  ],
  selected: { serverId: 'siroco', setItemId: FAIRY }
}

type Reply = () => Response | Promise<Response>

function serve(reply: Reply): void {
  server.use(
    http.get(ADVENTURE_EQUIPMENT_URL, ({ request }) => {
      requests.push(new URL(request.url).search)

      return reply()
    })
  )
}

function json(body: AdventureEquipment): Reply {
  return () => HttpResponse.json(body)
}

function failure(): Response {
  return HttpResponse.json(
    { error: { code: 'INTERNAL_SERVER_ERROR', message: '합성 오류' } },
    { status: 500 }
  )
}

async function render(search: EquipmentSearch): Promise<void> {
  function change(next: EquipmentSearch): void {
    changes.push(next)
  }

  await act(async () =>
    root.render(
      <TestQueryClient>
        <TestOwnedAdventure>
          <TestRouter>
            <AdventureEquipmentScreen
              adventureName="합성 모험단"
              search={search}
              onSearchChange={change}
            />
          </TestRouter>
        </TestOwnedAdventure>
      </TestQueryClient>
    )
  )
}

function chips(group: string): [string | null, string | null][] {
  return [...container.querySelectorAll(`[role="group"][aria-label="${group}"] button`)].map(
    (chip) => [chip.textContent, chip.getAttribute('aria-pressed')]
  )
}

function chip(group: string, label: string): HTMLButtonElement {
  return [
    ...container.querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${group}"] button`)
  ].find((button) => button.textContent === label)!
}

function tableRows(section: string): string[][] {
  return [...container.querySelectorAll(`section[aria-label="${section}"] table tbody tr`)].map(
    (row) =>
      [...row.querySelectorAll('td')].map(
        (cell) =>
          cell.querySelector('[role="img"]')?.getAttribute('aria-label') ??
          cell.textContent?.trim() ??
          ''
      )
  )
}

function openPopup(): Element | null {
  return document.querySelector('[data-base-ui-portal] [data-open][data-base-ui-focusable]')
}

function tooltipRows(): string[] {
  const rows = openPopup()?.firstElementChild?.children ?? []

  return [...rows].map((row) => row.textContent ?? '')
}

function hover(element: Element): void {
  element.dispatchEvent(new MouseEvent('mouseenter'))
}

async function waitForTable(): Promise<void> {
  await vi.waitFor(() => expect(tableRows('장비').length).toBeGreaterThan(0))
}

const BLANKS = Array.from({ length: 10 }, () => '')

it('응답이 고른 서버와 세트의 칩을 켜고 세트 칩은 응답 순서대로 두며, 표에 없는 세트는 원래 이름으로 보이고, 그 서버 캐릭터를 명성 순으로 보이고, 칸에는 가장 높은 등급과 그 등급의 남은 개수를 보인다', async () => {
  serve(json(equipment))
  await render({})
  await waitForTable()

  expect(requests).toEqual([''])
  expect(chips('서버')).toEqual([
    ['카인', 'true'],
    ['시로코', 'false']
  ])
  expect(chips('세트')).toEqual([
    ['칠흑', 'true'],
    ['페어리', 'false'],
    ['가나다 세트', 'false']
  ])
  expect(tableRows('장비')).toEqual([
    ['합성2합성 전직', '태초 태초 상의', ...BLANKS],
    ['합성1합성 전직', '에픽 에픽 상의', ...BLANKS]
  ])

  const topRow = container.querySelector('section[aria-label="장비"] table tbody tr')!
  expect(topRow.querySelectorAll('td')[1]?.textContent).toBe('+1')

  expect(tableRows('서약')).toEqual([
    ['합성2합성 전직', '태초 합성 서약', '합성 태초 결정 5개', '합성 결정 3개'],
    ['합성1합성 전직', '', '', '']
  ])
})

it('태초, 에픽 결정은 등급마다 아이콘 하나 옆에 전체 개수를 +N으로 보인다', async () => {
  serve(json(equipment))
  await render({})
  await waitForTable()

  const crystalCells = container
    .querySelector('section[aria-label="서약"] table tbody tr')!
    .querySelectorAll('td')
  const primeval = crystalCells[2]!
  const epic = crystalCells[3]!

  expect(primeval.querySelectorAll('img')).toHaveLength(1)
  expect(primeval.textContent).toBe('+5')
  expect(epic.querySelectorAll('img')).toHaveLength(1)
  expect(epic.textContent).toBe('+3')
})

it('서약 본체 아이콘은 서약 카탈로그의 그림을 쓴다', async () => {
  const oath = {
    ...highFameOaths[0]!,
    rarity: '에픽',
    itemName: '세계를 태우는 용투 서약'
  }
  const top = character(2, 'cain', 300, [], [oath])
  server.use(oathCatalogHandlers.catalog(oathCatalogFixture.characterDetail))
  serve(json({ ...equipment, servers: [{ serverId: 'cain', characters: [top] }] }))
  await render({})

  await vi.waitFor(() =>
    expect(
      container
        .querySelector('section[aria-label="서약"] tbody [role="img"] img')
        ?.getAttribute('src')
    ).toBe('https://skilltab.test/oath-item/epic.webp')
  )
})

it('서약 그림을 먼저 받지 못해도 카탈로그가 늦게 오면 카탈로그 그림을 보인다', async () => {
  const oath = { ...highFameOaths[0]!, rarity: '에픽', itemName: '세계를 태우는 용투 서약' }
  const top = character(2, 'cain', 300, [], [oath])
  let release!: () => void
  const released = new Promise<void>((resolve) => {
    release = resolve
  })

  server.use(
    http.get(OATH_CATALOG_URL, async () => {
      await released

      return HttpResponse.json(oathCatalogFixture.characterDetail)
    })
  )
  serve(json({ ...equipment, servers: [{ serverId: 'cain', characters: [top] }] }))
  await render({})
  await waitForTable()

  const oathIcon = () =>
    container.querySelector('section[aria-label="서약"] tbody [role="img"] img')
  await act(async () => oathIcon()!.dispatchEvent(new Event('error')))
  expect(oathIcon()).toBeNull()

  await act(async () => release())
  await vi.waitFor(() =>
    expect(oathIcon()?.getAttribute('src')).toBe('https://skilltab.test/oath-item/epic.webp')
  )
})

it('목걸이, 팔찌, 반지 칸과 서약에 마우스를 올리면 태초, 에픽 개수를 따로 보이고, 다른 부위는 에픽만 보인다', async () => {
  const holdings = [
    holding(ONYX, '상의', '에픽', 2),
    holding(ONYX, '목걸이', '태초', 2),
    holding(ONYX, '목걸이', '에픽', 2)
  ]
  const top = character(2, 'cain', 300, holdings, highFameOaths)
  serve(json({ ...equipment, servers: [{ serverId: 'cain', characters: [top] }] }))
  await render({})
  await waitForTable()

  const icons = container
    .querySelector('section[aria-label="장비"] table tbody tr')!
    .querySelectorAll('[role="img"]')
  await act(async () => hover(icons[0]!))
  expect(tooltipRows()).toEqual(['에픽2개'])

  await act(async () => hover(icons[1]!))
  expect(tooltipRows()).toEqual(['태초2개', '에픽2개'])

  const oathRow = container.querySelector('section[aria-label="서약"] table tbody tr')!
  await act(async () => hover(oathRow.querySelector('[role="img"]')!))
  expect(tooltipRows()).toEqual(['태초1개', '에픽0개'])
})

it('차원 속의 이야기 세트와 테라 스카이 디스크 세트는 세트 칩에 보이지 않는다', async () => {
  const sets = [
    ...equipment.sets,
    { setItemId: 'b9403caf99c157682d1d468d899e9aaa', setItemName: '차원 속의 이야기 세트' },
    { setItemId: '031605873421be39c0e08035d9db4ae9', setItemName: '테라 스카이 디스크 세트' }
  ]
  serve(json({ ...equipment, sets }))
  await render({})
  await waitForTable()

  expect(chips('세트').map(([label]) => label)).toEqual(['칠흑', '페어리', '가나다 세트'])
})

it('세트 칩을 누르면 지금 서버와 고른 세트를 주소 값으로 넘긴다', async () => {
  serve(json(equipment))
  await render({})
  await waitForTable()

  await act(async () => chip('세트', '페어리').click())

  expect(changes).toEqual([{ server: 'cain', set: FAIRY }])
})

it('주소의 서버와 세트로 요청하고, 그 서버 캐릭터만 행으로 보인다', async () => {
  serve(json(sirocoFairy))
  await render({ server: 'siroco', set: FAIRY })
  await waitForTable()

  expect(requests).toEqual([`?server=siroco&set=${FAIRY}`])
  expect(chips('서버')).toEqual([
    ['카인', 'false'],
    ['시로코', 'true']
  ])
  expect(chips('세트')).toEqual([
    ['칠흑', 'false'],
    ['페어리', 'true'],
    ['가나다 세트', 'false']
  ])
  expect(tableRows('장비')).toEqual([['합성3합성 전직', '', ...BLANKS]])

  await act(async () => chip('서버', '카인').click())

  expect(changes).toEqual([{ server: 'cain', set: FAIRY }])
})

it('주소의 서버나 세트가 응답에 없으면 응답이 고른 서버와 세트의 칩을 켠다', async () => {
  serve(json(sirocoFairy))
  await render({ server: 'bakal', set: 'unknown-set' })
  await waitForTable()

  expect(chips('서버')).toEqual([
    ['카인', 'false'],
    ['시로코', 'true']
  ])
  expect(chips('세트')[1]).toEqual(['페어리', 'true'])
})

it('세트를 바꾸면 그 세트로 한 번 요청하고, 받는 동안 누른 칩을 켜고 앞선 표를 보인다', async () => {
  serve(json(equipment))
  await render({})
  await waitForTable()
  const onyxRows = tableRows('장비')

  let release!: () => void
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  const fairy: AdventureEquipment = {
    ...equipment,
    servers: [
      {
        serverId: 'cain',
        characters: [character(2, 'cain', 300, [holding(FAIRY, '하의', '에픽')])]
      },
      { serverId: 'siroco', characters: [] }
    ],
    selected: { serverId: 'cain', setItemId: FAIRY }
  }

  serve(async () => {
    await released

    return HttpResponse.json(fairy)
  })
  await render({ server: 'cain', set: FAIRY })

  await vi.waitFor(() => expect(requests).toHaveLength(2))
  expect(requests[1]).toBe(`?server=cain&set=${FAIRY}`)
  expect(chip('세트', '페어리').getAttribute('aria-pressed')).toBe('true')
  expect(tableRows('장비')).toEqual(onyxRows)

  await act(async () => release())
  await vi.waitFor(() =>
    expect(tableRows('장비')).toEqual([
      ['합성2합성 전직', '', '', '에픽 에픽 하의', ...BLANKS.slice(2)]
    ])
  )
  expect(requests).toHaveLength(2)
})

it('서버가 하나인 모험단은 서버 줄을 두지 않는다', async () => {
  serve(json({ ...equipment, servers: [equipment.servers[0]!] }))
  await render({})
  await waitForTable()

  expect(container.querySelector('[role="group"][aria-label="서버"]')).toBeNull()
  expect(chips('세트')).toHaveLength(3)
})

it('받는 중에는 장비 표에 빈 행 4개를 보인다', async () => {
  serve(async () => {
    await delay('infinite')

    return failure()
  })
  await render({})

  await vi.waitFor(() => expect(requests).toHaveLength(1))
  expect(
    container.querySelectorAll('section[aria-label="장비"] tbody tr[aria-hidden="true"]')
  ).toHaveLength(4)
  expect(container.querySelector('[role="group"]')).toBeNull()
})

it('받지 못하면 오류 문구와 다시 시도 버튼을 보이고, 누르면 다시 받아 표를 보인다', async () => {
  serve(failure)
  await render({})

  await vi.waitFor(() =>
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('장비를 받지 못했습니다.')
  )
  const retry = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === '다시 시도'
  )!

  serve(json(equipment))
  await act(async () => retry.click())
  await waitForTable()

  expect(container.querySelector('[role="alert"]')).toBeNull()
})

it('캐릭터가 없는 모험단은 서버, 세트 줄 없이 빈 상태 한 줄만 보인다', async () => {
  serve(json({ adventureName: '합성 모험단', sets: [], servers: [], selected: null }))
  await render({})

  await vi.waitFor(() =>
    expect(container.querySelector('section[aria-label="장비"] .state')?.textContent).toBe(
      '모험단 캐릭터가 없습니다.'
    )
  )
  expect(container.querySelector('[role="group"]')).toBeNull()
  expect(container.querySelector('section[aria-label="서약"]')).toBeNull()
})

function equipmentHeaderTexts(): string[] {
  return [...container.querySelectorAll('section[aria-label="장비"] thead th')].map(
    (th) => th.textContent?.trim() ?? ''
  )
}

function dispatchColumnDrag(fromEl: Element, toEl: Element): void {
  const store = new Map<string, string>()
  const dataTransfer = {
    effectAllowed: 'move',
    setData: (type: string, value: string) => {
      store.set(type, value)
    },
    getData: (type: string) => store.get(type) ?? ''
  }
  const dragStart = new Event('dragstart', { bubbles: true, cancelable: true })
  Object.defineProperty(dragStart, 'dataTransfer', { value: dataTransfer })
  const dragOver = new Event('dragover', { bubbles: true, cancelable: true })
  Object.defineProperty(dragOver, 'dataTransfer', { value: dataTransfer })
  const drop = new Event('drop', { bubbles: true, cancelable: true })
  Object.defineProperty(drop, 'dataTransfer', { value: dataTransfer })
  fromEl.dispatchEvent(dragStart)
  toEl.dispatchEvent(dragOver)
  toEl.dispatchEvent(drop)
}

async function openEquipmentColumnSettings(): Promise<HTMLElement> {
  const trigger = [
    ...container.querySelectorAll<HTMLButtonElement>('section[aria-label="장비"] button')
  ].find((button) => button.textContent?.trim() === '열 설정')!
  await act(async () => trigger.click())

  return vi.waitFor(() => {
    const popup = document.querySelector<HTMLElement>('[role="dialog"]')
    expect(popup).not.toBeNull()

    return popup!
  })
}

it('저장 설정의 기본 열 순서는 캐릭터 다음에 장비 슬롯 순서를 따른다', () => {
  expect(DEFAULT_EQUIPMENT_ORDER).toEqual(['character', ...EQUIPMENT_SLOTS])
})

it('장비 열 너비를 조절해도 표가 패널을 넘칠 때만 헤더 고정을 해제하고 가로 스크롤을 켠다', async ({
  onTestFinished
}) => {
  const measurements = new Map<Element, () => void>()
  class TableObserver extends ResizeObserver {
    constructor(readonly callback: ResizeObserverCallback) {
      super(callback)
    }

    override observe(target: Element) {
      measurements.set(target, () => this.callback([], this))
    }
  }

  vi.stubGlobal('ResizeObserver', TableObserver)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  serve(json(equipment))
  await render({})
  await waitForTable()
  const table = container.querySelector<HTMLTableElement>('section[aria-label="장비"] table')!
  const frame = table.parentElement!
  const head = table.querySelector('thead')!
  const handle = head.querySelector<HTMLButtonElement>('button[aria-label="캐릭터 열 너비 조절"]')!
  let panelWidth = 944
  Object.defineProperty(frame, 'clientWidth', { get: () => panelWidth })
  Object.defineProperty(table, 'offsetWidth', {
    get: () => Number.parseInt(table.style.minWidth, 10)
  })

  async function widen() {
    await act(async () => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })
  }

  await widen()
  expect(table.offsetWidth).toBe(944)
  expect(head.classList.contains('md:sticky')).toBe(true)
  expect(frame.classList.contains('table-scroll')).toBe(false)
  await widen()
  expect(table.offsetWidth).toBe(952)
  expect(head.classList.contains('md:sticky')).toBe(false)
  expect(frame.classList.contains('table-scroll')).toBe(true)

  panelWidth = 1000
  await act(async () => measurements.get(frame)!())
  expect(head.classList.contains('md:sticky')).toBe(true)
  expect(head.classList.contains('md:z-[3]')).toBe(true)
  expect(frame.classList.contains('table-scroll')).toBe(false)
  expect(frame.className).not.toContain('overflow-x-auto')
})

it('장비 표에서 열 숨김, 버튼과 드래그 순서 변경, 너비 조절과 초기화가 동작하고 로딩 행 배치를 일치시킨다', async () => {
  const key = 'dfragon:table-preferences'
  const other = { version: 1, rankings: { columnVisibility: { score: false } } }
  const accountKey = 'dfragon:adventures:preferences:1'
  localStorage.setItem(accountKey, 'keep')
  localStorage.setItem(key, JSON.stringify(other))
  serve(json(equipment))
  await render({})
  await waitForTable()

  const initialHeaders = equipmentHeaderTexts()
  expect(initialHeaders).toHaveLength(12)
  expect(initialHeaders.slice(0, 4)).toEqual(['캐릭터', '상의', '머리어깨', '하의'])

  const table = container.querySelector<HTMLTableElement>('section[aria-label="장비"] table')!
  expect(table.style.minWidth).toBe('')
  expect(table.parentElement?.classList.contains('table-scroll')).toBe(false)
  expect(table.querySelector('thead th')?.getAttribute('data-pinned')).toBe('left')
  expect(
    [...table.querySelectorAll<HTMLTableColElement>('col')].map(
      (col) => col.style.width || col.className
    )
  ).toEqual(['w-[232px]', ...Array(11).fill('')])

  const popup = await openEquipmentColumnSettings()
  const bottomCheckbox = [...popup.querySelectorAll<HTMLElement>('label')]
    .find((label) => label.textContent?.trim() === '하의')!
    .querySelector<HTMLElement>('[role="checkbox"]')!
  await act(async () => bottomCheckbox.click())

  expect(equipmentHeaderTexts()).not.toContain('하의')
  expect(equipmentHeaderTexts()).toHaveLength(11)
  expect(tableRows('장비')[0]).toHaveLength(11)

  const movePantsLeft = popup.querySelector<HTMLButtonElement>(
    'button[aria-label="머리어깨 열 왼쪽으로 이동"]'
  )!
  await act(async () => movePantsLeft.click())
  expect(equipmentHeaderTexts().slice(0, 3)).toEqual(['캐릭터', '머리어깨', '상의'])
  expect(tableRows('장비')[0]?.slice(0, 3)).toEqual(['합성2합성 전직', '', '태초 태초 상의'])

  const closeTrigger = [
    ...container.querySelectorAll<HTMLButtonElement>('section[aria-label="장비"] button')
  ].find((button) => button.textContent?.trim() === '열 설정')!
  await act(async () => closeTrigger.click())

  const slotHeaders = container.querySelectorAll('section[aria-label="장비"] thead th')
  const shoulderGrip = slotHeaders[1]!.querySelector('.table-col-grip')!
  const topHeader = slotHeaders[2]!
  await act(async () => dispatchColumnDrag(shoulderGrip, topHeader))
  expect(equipmentHeaderTexts().slice(0, 3)).toEqual(['캐릭터', '상의', '머리어깨'])

  const characterResize = container.querySelector<HTMLButtonElement>(
    'section[aria-label="장비"] button[aria-label="캐릭터 열 너비 조절"]'
  )!
  await act(async () => {
    characterResize.focus()
    characterResize.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100 }))
  })
  await act(async () => {
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 120 }))
  })
  await act(async () => {
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 120 }))
  })
  expect(table.querySelector('col')?.style.width).toBe('252px')
  expect(table.style.minWidth).toBe('892px')
  expect(table.parentElement?.classList.contains('table-scroll')).toBe(false)
  for (let count = 0; count < 10; count += 1) {
    await act(async () => {
      characterResize.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
      )
    })
  }
  const firstCol = container.querySelector<HTMLElement>('section[aria-label="장비"] colgroup col')!
  expect(firstCol.style.width).toBe('280px')
  expect(document.activeElement).toBe(characterResize)

  await act(async () =>
    table.querySelector<HTMLButtonElement>('[aria-label="캐릭터 열 고정 해제"]')!.click()
  )
  const settings = await openEquipmentColumnSettings()
  await act(async () =>
    settings.querySelector<HTMLButtonElement>('[aria-label="머리어깨 열 왼쪽으로 이동"]')!.click()
  )
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
    ...other,
    equipment: {
      columnOrder: ['character', '머리어깨', '상의', ...initialHeaders.slice(3)],
      columnVisibility: { 하의: false },
      columnSizing: { character: 280 },
      columnPinning: { left: [], right: [] }
    }
  })

  const skeletonLayout = {
    ...defaultEquipmentColumnLayout(),
    columnVisibility: { 하의: false },
    columnOrder: ['character', '머리어깨', '상의', ...initialHeaders.slice(3)],
    columnSizing: { character: 200, 머리어깨: 80, 상의: 56 }
  }
  await act(async () =>
    root.render(
      <TestRouter>
        <EquipmentSkeleton layout={skeletonLayout} />
      </TestRouter>
    )
  )
  const skeletonHeaders = [...container.querySelectorAll('thead th')].map(
    (th) => th.textContent?.trim() ?? ''
  )
  const slots = [
    '머리어깨',
    '상의',
    '신발',
    '벨트',
    '목걸이',
    '팔찌',
    '반지',
    '보조장비',
    '마법석',
    '귀걸이'
  ]
  expect(skeletonHeaders).toEqual(['캐릭터', ...slots])
  const cols = [...container.querySelectorAll<HTMLTableColElement>('colgroup col')]
  expect(cols.map((col) => col.style.width)).toEqual([
    '200px',
    '80px',
    '56px',
    ...Array(8).fill('')
  ])
  const pinned = ['left', ...Array(10).fill(undefined)]
  expect(
    [...container.querySelectorAll<HTMLElement>('thead th')].map((th) => th.dataset.pinned)
  ).toEqual(pinned)
  const skeletonRows = container.querySelectorAll<HTMLTableRowElement>(
    'tbody tr[aria-hidden="true"]'
  )
  expect(skeletonRows).toHaveLength(4)
  for (const row of skeletonRows) {
    const cells = [...row.cells]
    expect(cells.map((cell) => cell.dataset.slot)).toEqual([undefined, ...slots])
    expect(cells.map((cell) => cell.dataset.pinned)).toEqual(pinned)
    expect(cells[0]?.querySelector('.portrait-sm')).not.toBeNull()
  }

  serve(json(equipment))
  await render({})
  await waitForTable()
  expect(equipmentHeaderTexts()).toEqual(['캐릭터', ...slots])
  expect(
    container.querySelector<HTMLTableColElement>('section[aria-label="장비"] col')?.style.width
  ).toBe('280px')
  expect(container.querySelector('section[aria-label="장비"] th[data-pinned]')).toBeNull()
  const resetPopup = await openEquipmentColumnSettings()
  const hideTop = [...resetPopup.querySelectorAll<HTMLElement>('label')]
    .find((label) => label.textContent?.trim() === '상의')!
    .querySelector<HTMLElement>('[role="checkbox"]')!
  await act(async () => hideTop.click())
  expect(equipmentHeaderTexts()).not.toContain('상의')

  const resetBtn = [
    ...container.querySelectorAll<HTMLButtonElement>('section[aria-label="장비"] button')
  ].find((button) => button.textContent?.trim() === '초기화')!
  await act(async () => resetBtn.click())
  expect(equipmentHeaderTexts()).toEqual(initialHeaders)
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(other)
  expect(localStorage.getItem(accountKey)).toBe('keep')

  const mobileLink = container.querySelector<HTMLAnchorElement>(
    'section[aria-label="장비"] ul a[href^="/c/"]'
  )
  expect(mobileLink?.getAttribute('href')).toBe('/c/cain/character-2')
  const mobileIcon = container.querySelector('section[aria-label="장비"] ul [role="img"]')!
  await act(async () => hover(mobileIcon))
  expect(tooltipRows()).toEqual(['에픽2개'])
})
