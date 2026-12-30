// @vitest-environment jsdom
import { useIsFetching } from '@tanstack/react-query'
import { toBlob } from 'html-to-image'
import { HttpResponse, http } from 'msw'
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterDetailView, MaleCrusaderRole } from '#entities/character'
import type { GameTextLines, SkillWindowCatalog } from '#entities/catalog'
import type { SkillStats } from '#entities/ranking'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { loadingResponse } from '#entities/character-detail/api/character-detail.handlers'
import {
  SKILL_WINDOW_INDEX_URL,
  skillWindowHandlers
} from '#entities/catalog/api/skill-window.handlers'
import {
  STATS_SETTINGS_URL,
  statsSettingsHandler
} from '#entities/ranking/api/stats-settings.handlers'
import { SKILL_STATS_URL } from '#entities/ranking/api/skill-stats.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { SkillTab } from './SkillTab'

vi.mock('html-to-image', () => ({
  toBlob: vi.fn().mockResolvedValue(null)
}))

const MARKS = {
  evolution: [
    'https://skilltab.test/marks/evolution-1.png',
    'https://skilltab.test/marks/evolution-2.png'
  ],
  enhancement: [
    'https://skilltab.test/marks/enhancement-1.png',
    'https://skilltab.test/marks/enhancement-2.png'
  ]
} satisfies SkillWindowCatalog['marks']

function gameText(text: string): GameTextLines {
  return [[{ text, tone: 'default' }]]
}

// 저장소 fixture(프리스트(여) 眞 이단심판관)의 스킬 이름으로 만든 합성 배치다.
const CATALOG: SkillWindowCatalog = {
  marks: MARKS,
  job: {
    jobId: 'at_priest',
    jobName: '프리스트(여)',
    sprite: 'https://skilltab.test/sprites/at_priest.png',
    advancements: [
      {
        growtype: 2,
        name: '이단심판관',
        awakeningNames: ['헬베루스', '인페르노', '眞 이단심판관'],
        slots: [
          { skillId: 1, col: 0, row: 0, nextSkills: [] },
          { skillId: 2, col: 3, row: 1, nextSkills: [] },
          { skillId: 6, col: 2, row: 0, nextSkills: [] }
        ]
      }
    ],
    skills: {
      1: {
        name: '기본기 숙련',
        kind: 'passive',
        requiredLevel: 1,
        maxLevel: 115,
        icon: { x: 0, y: 0 },
        stage: false
      },
      2: {
        name: '배우지 않은 스킬',
        kind: 'active',
        requiredLevel: 1,
        maxLevel: 10,
        icon: { x: 28, y: 0 },
        stage: false
      },
      6: {
        name: '스킬 체인',
        kind: 'active',
        requiredLevel: 1,
        maxLevel: 1,
        icon: { x: 140, y: 0 },
        stage: false
      }
    }
  }
}

const PRIEST = CATALOG.job
const [INQUISITOR] = PRIEST.advancements
if (INQUISITOR === undefined) {
  throw new Error('합성 배치에 직업이 없다')
}

const HOLY_FIRE_DAMAGE = gameText('공격력 증가')
const HOLY_FIRE_RANGE = gameText('범위 증가')

// 개화, 강화할 수 있는 스킬을 더한 배치다. fixture에서 세례의 불길은 개화 Ⅰ, 참수는 개화 Ⅱ와 강화 데미지 증가를 골랐고,
// 성화는 아무것도 고르지 않았다.
const CATALOG_WITH_UPGRADES: SkillWindowCatalog = {
  ...CATALOG,
  job: {
    ...PRIEST,
    advancements: [
      {
        ...INQUISITOR,
        slots: [
          ...INQUISITOR.slots,
          { skillId: 3, col: 1, row: 7, nextSkills: [] },
          { skillId: 4, col: 2, row: 9, nextSkills: [] },
          { skillId: 5, col: 3, row: 6, nextSkills: [] }
        ]
      }
    ],
    skills: {
      ...PRIEST.skills,
      3: {
        name: '세례의 불길',
        kind: 'active',
        requiredLevel: 35,
        maxLevel: 60,
        icon: { x: 56, y: 0 },
        stage: false,
        evolution: [
          {
            name: '정화의 세례',
            basicExplain: gameText('범위 증가'),
            explain: [[{ text: '[세례의 불길]', tone: 'default' }], ...gameText('범위 30% 증가')]
          },
          {
            name: '심판의 세례',
            basicExplain: gameText('시전 시간 감소'),
            explain: gameText('시전 시간 감소')
          }
        ]
      },
      4: {
        name: '참수',
        kind: 'active',
        requiredLevel: 45,
        maxLevel: 60,
        icon: { x: 84, y: 0 },
        stage: false,
        evolution: [
          {
            name: '단죄',
            basicExplain: gameText('공격력 증가'),
            explain: gameText('공격력 증가')
          },
          {
            name: '처형',
            basicExplain: gameText('딜레이 캔슬'),
            explain: gameText('딜레이 캔슬')
          }
        ],
        enhancement: {
          1: { explain: gameText('데미지 증가') },
          2: { explain: gameText('데미지 증가, 쿨타임 감소') }
        }
      },
      5: {
        name: '성화',
        kind: 'active',
        requiredLevel: 25,
        maxLevel: 60,
        icon: { x: 112, y: 0 },
        stage: false,
        evolution: [
          {
            name: '강한 성화',
            basicExplain: HOLY_FIRE_DAMAGE,
            explain: HOLY_FIRE_DAMAGE
          },
          {
            name: '넓은 성화',
            basicExplain: HOLY_FIRE_RANGE,
            explain: HOLY_FIRE_RANGE
          }
        ],
        enhancement: {
          1: { explain: gameText('데미지 증가') },
          2: { explain: gameText('데미지 증가, 쿨타임 감소') }
        }
      }
    }
  }
}

let container: HTMLDivElement
let root: Root
let requested: URL[]
let fetching: number

function recordRequest({ request }: { request: Request }): void {
  requested.push(new URL(request.url))
}

beforeEach(() => {
  vi.mocked(toBlob).mockClear()
  requested = []
  fetching = 0
  server.events.on('request:start', recordRequest)
  server.use(
    ...skillWindowHandlers([]),
    statsSettingsHandler(),
    http.get(SKILL_STATS_URL, loadingResponse)
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  server.events.removeListener('request:start', recordRequest)
})

function respondSkillWindow(...catalogs: SkillWindowCatalog[]): void {
  server.use(...skillWindowHandlers(catalogs))
}

function respondSkillStats(stats: SkillStats): void {
  server.use(http.get(SKILL_STATS_URL, () => HttpResponse.json(stats)))
}

function skillStatsQueries(): Record<string, string>[] {
  return requested
    .filter((url) => url.href.startsWith(SKILL_STATS_URL))
    .map((url) => Object.fromEntries(url.searchParams))
}

function CountFetching(): null {
  const count = useIsFetching()
  useEffect(() => {
    fetching = count
  })

  return null
}

async function render(detail: CharacterDetailView): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <SkillTab detail={detail} />
        <CountFetching />
      </TestQueryClient>
    )
  )
  await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
}

// 스킬 채택률은 스킬 창을 받은 뒤에야 요청하므로, 그 요청을 보낸 뒤 진행 중인 조회가 없을 때 응답이 화면에 반영됐다고 본다.
async function waitSkillStats(count: number): Promise<void> {
  await vi.waitFor(() => {
    expect(skillStatsQueries()).toHaveLength(count)
    expect(fetching).toBe(0)
  })
}

function spriteAt(position: string): unknown {
  return expect.stringMatching(
    new RegExp(`url\\("https://skilltab\\.test/sprites/at_priest\\.png"\\).*${position}`)
  )
}

function iconTexts(): string[][] {
  return [...container.querySelectorAll('[role="group"][aria-label="스킬 창"] [role="img"]')].map(
    (image) => [
      image.getAttribute('aria-label') ?? '',
      image.getAttribute('style') ?? '',
      image.parentElement?.nextElementSibling?.textContent ?? ''
    ]
  )
}

function downloadButtons(): HTMLButtonElement[] {
  return [...container.querySelectorAll('button')].filter(
    (button) => button.textContent === 'PNG 다운로드'
  )
}

function detailWithoutCode(): CharacterDetailView {
  const detail = characterDetailFixture('dealer')
  if (detail.skillStyle === null) {
    throw new Error('딜러 fixture에 스킬 스타일이 없다')
  }

  return { ...detail, skillStyle: { ...detail.skillStyle, hash: null } }
}

function topActions(): Element {
  const actions = container.firstElementChild?.firstElementChild
  if (actions == null) {
    throw new Error('스킬 창 상단이 없다')
  }

  expect(actions.classList).toContain('@min-[62rem]:hidden')
  expect(actions.nextElementSibling?.classList).toContain('@max-[62rem]:grid-cols-1')

  return actions
}

it('1열에서는 스킬 창 위에 코드와 두 버튼을 두고 2열에서는 코드 구획과 트리 아래 버튼을 쓴다', async () => {
  respondSkillWindow(CATALOG)
  const detail = characterDetailFixture('dealer')
  await render(detail)

  const actions = topActions()
  expect(actions.parentElement?.classList).toContain('@container')
  expect(actions.nextElementSibling?.querySelector('[aria-label="스킬 창"]')).toBeTruthy()
  expect(actions.querySelector('code')?.classList).toContain('max-[600px]:hidden')
  expect(actions.querySelector('code')?.textContent).toBe(detail.skillStyle?.hash)
  expect([...actions.querySelectorAll('button')].map((button) => button.textContent)).toEqual([
    '코드 복사',
    'PNG 다운로드'
  ])
  const sections = container.querySelectorAll('section[aria-label="스킬 트리 코드"]')
  expect(sections).toHaveLength(1)
  expect(sections[0]?.classList).toContain('@max-[62rem]:hidden')
  expect(sections[0]?.nextElementSibling?.getAttribute('aria-label')).toBe('스킬 체인')
  const buttons = downloadButtons()
  expect(buttons).toHaveLength(2)
  expect(buttons[1]?.parentElement?.classList).toContain('@max-[62rem]:hidden')
})

it('스킬 창이 없으면 상단에서 코드만 복사한다', async () => {
  const detail = characterDetailFixture('dealer')
  await render(detail)
  const actions = topActions()
  expect(actions.querySelectorAll('button')).toHaveLength(1)
  const copy = actions.querySelector('button')
  expect(copy?.textContent).toBe('코드 복사')
  const writeText = vi.fn<Clipboard['writeText']>().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  try {
    await act(async () => copy?.click())
    expect(writeText).toHaveBeenCalledExactlyOnceWith(detail.skillStyle?.hash)
  } finally {
    Reflect.deleteProperty(navigator, 'clipboard')
  }
})

it('코드가 없으면 상단에 PNG 다운로드만 둔다', async () => {
  respondSkillWindow(CATALOG)
  await render(detailWithoutCode())

  expect(topActions().textContent).toBe('PNG 다운로드')
  expect(container.querySelector('code')).toBeNull()
  expect(container.querySelector('section[aria-label="스킬 트리 코드"]')).toBeNull()
})

it('코드와 스킬 창이 모두 없으면 상단 바 없이 목록부터 보인다', async () => {
  await render(detailWithoutCode())

  const columns = container.firstElementChild
  expect(columns?.childElementCount).toBe(1)
  expect(columns?.firstElementChild?.classList).toContain('@max-[62rem]:grid-cols-1')
  expect(columns?.querySelector('[aria-label="배운 스킬"]')).toBeTruthy()
})

it('스킬 창 데이터가 있는 전직은 배치에 아이콘을 두고 배운 스킬에만 레벨을 보인다', async () => {
  respondSkillWindow(MALE_CRUSADER_CATALOG, CATALOG)
  await render(characterDetailFixture('dealer'))

  expect(
    requested.filter(({ pathname }) => pathname.startsWith('/skilltab/')).map(({ href }) => href)
  ).toEqual([SKILL_WINDOW_INDEX_URL, new URL('jobs/at_priest.json', SKILL_WINDOW_INDEX_URL).href])
  expect(iconTexts()).toEqual([
    ['기본기 숙련', spriteAt('0px 0px'), '115'],
    ['배우지 않은 스킬', spriteAt('-28px 0px'), '']
  ])
  expect(container.querySelector('[aria-label="배운 스킬"]')).toBeNull()
})

async function captureDownload(button = downloadButtons()[0]): Promise<HTMLElement> {
  const fontsReady = Promise.resolve()
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: fontsReady }
  })
  Object.defineProperty(HTMLImageElement.prototype, 'decode', {
    configurable: true,
    value: () => Promise.resolve()
  })
  try {
    expect(button).toBeDefined()
    await act(async () => button?.click())
    await vi.waitFor(() => expect(toBlob).toHaveBeenCalledTimes(1))
    const call = vi.mocked(toBlob).mock.calls[0]
    if (call === undefined) {
      throw new Error('PNG를 캡처하지 않았다')
    }
    const [capture, options] = call
    if (!(capture instanceof HTMLElement)) {
      throw new Error('HTML 스킬 창을 캡처하지 않았다')
    }
    expect(options).toMatchObject({ pixelRatio: 1, stabilizationAttempts: 3 })
    expect(capture.isConnected).toBe(false)

    return capture
  } finally {
    Reflect.deleteProperty(document, 'fonts')
    Reflect.deleteProperty(HTMLImageElement.prototype, 'decode')
  }
}

async function captureSavedPng(): Promise<HTMLElement> {
  const png = new Blob([], { type: 'image/png' })
  vi.mocked(toBlob).mockResolvedValueOnce(png)
  const blobUrl = 'blob:https://skilltab.test/skill-window'
  const createObjectURL = vi.fn(() => blobUrl)
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL }))
  const linkClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.useFakeTimers()
  try {
    const capture = await captureDownload()

    expect(createObjectURL).toHaveBeenCalledExactlyOnceWith(png)
    expect(linkClick).toHaveBeenCalledTimes(1)
    expect(linkClick.mock.contexts[0]).toMatchObject({
      download: '스킬트리.png',
      href: blobUrl
    })

    return capture
  } finally {
    vi.clearAllTimers()
    vi.useRealTimers()
    linkClick.mockRestore()
    vi.unstubAllGlobals()
  }
}

it('PNG에는 선택한 스킬의 두 갈래를 남기고 마지막 강화 섹션 아래에 로고를 둔다', async () => {
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  await render(characterDetailFixture('dealer'))
  const treeSelector = '[role="group"][aria-label="스킬 창"]'
  const originalTree = container.querySelector(treeSelector)?.innerHTML
  expect(originalTree).toBeDefined()

  const capture = await captureSavedPng()
  const tree = capture.querySelector(treeSelector)
  const branches = (label: string) =>
    [...capture.querySelectorAll(`section[aria-label="${label}"] li`)].map((row) =>
      [...row.querySelectorAll('button, span[aria-current], span:has(> img[src*="enhancement"])')]
        .filter((branch) => branch.querySelector('img') !== null)
        .map((branch) => [branch.textContent, branch.getAttribute('aria-current')])
    )
  const logo = capture.querySelector<HTMLImageElement>('img[src="/icons/dfragon-logo.svg"]')
  expect(tree?.innerHTML).toBe(originalTree)
  expect(tree?.querySelector('[role="img"][aria-label="스킬 체인"]')).toBeNull()
  expect(container.querySelector(treeSelector)?.innerHTML).toBe(originalTree)
  expect(capture.style.gridTemplateColumns).toBe('576px 428px')
  expect(capture.style.padding).toBe('8px')
  expect(branches('스킬 개화')).toEqual([
    [
      ['정화의 세례', 'true'],
      ['심판의 세례', null]
    ],
    [
      ['단죄', null],
      ['처형', 'true']
    ]
  ])
  expect(branches('스킬 강화')).toEqual([
    [
      ['데미지 증가', 'true'],
      ['쿨타임 감소', null]
    ]
  ])
  expect(logo?.previousElementSibling?.getAttribute('aria-label')).toBe('스킬 강화')
  expect(logo?.style.marginTop).toBe('8px')
  expect(logo?.style.marginLeft).toBe('auto')
  expect(capture.querySelector('code')).toBeNull()
  expect(capture.textContent).not.toContain('코드 복사')
  expect(capture.textContent).not.toContain('PNG 다운로드')
  expect(capture.textContent).not.toContain('스킬 체인')
  expect(container.querySelector('section[aria-label="스킬 개화"]')?.textContent).toContain('성화')
  expect(container.querySelector('img[src="/icons/dfragon-logo.svg"]')).toBeNull()
})

it('개화, 강화한 스킬이 없으면 PNG의 스킬 창 바로 아래에 로고만 둔다', async () => {
  respondSkillWindow(CATALOG)
  await render(characterDetailFixture('dealer'))

  const capture = await captureDownload()
  const logo = capture.querySelector<HTMLImageElement>('img[src="/icons/dfragon-logo.svg"]')
  expect(capture.style.gridTemplateColumns).toBe('576px')
  expect(capture.querySelector('section')).toBeNull()
  expect(logo?.previousElementSibling?.getAttribute('aria-label')).toBe('스킬 창')
  expect(logo?.style.marginTop).toBe('8px')
})

it('스킬 아이콘을 받지 못하면 누락된 PNG를 저장하지 않고 오류를 표시한다', async () => {
  respondSkillWindow(CATALOG)
  await render(characterDetailFixture('dealer'))
  vi.mocked(toBlob).mockImplementationOnce(async (_, options) => {
    options?.onEvent?.({
      type: 'warning',
      diagnostic: {
        code: 'resource-error',
        message: 'Image not found',
        resource: CATALOG.job.sprite,
        kind: 'image',
        reason: 'http',
        status: 404,
        fallback: 'omit'
      }
    })

    return new Blob([], { type: 'image/png' })
  })
  const createObjectURL = vi.fn(() => {
    throw new Error('PNG 저장을 시작했다')
  })
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL }))
  try {
    await captureDownload()

    expect(createObjectURL).not.toHaveBeenCalled()
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1)
    expect(topActions().querySelector('[role="status"]')?.textContent).toBe(
      '스킬 트리 이미지를 저장하지 못했습니다.'
    )
  } finally {
    vi.unstubAllGlobals()
  }
})

it('트리 아래에서 저장하는 동안 두 버튼을 잠그고 실패하면 누른 버튼 옆에만 알린다', async () => {
  respondSkillWindow(CATALOG)
  await render(characterDetailFixture('dealer'))
  const buttons = downloadButtons()
  const [, desktop] = buttons
  const pending: boolean[] = []
  vi.mocked(toBlob).mockImplementationOnce(async () => {
    pending.push(...buttons.map((button) => button.disabled))
    buttons[0]?.click()

    return null
  })

  await captureDownload(desktop)

  expect(pending).toEqual([true, true])
  expect(buttons.map((button) => button.disabled)).toEqual([false, false])
  expect(container.querySelectorAll('[role="status"]')).toHaveLength(1)
  expect(desktop?.parentElement?.querySelector('[role="status"]')?.textContent).toBe(
    '스킬 트리 이미지를 저장하지 못했습니다.'
  )
})

it('스킬 창 데이터가 없으면 배운 스킬을 습득 레벨 줄로 나눈 목록으로 보인다', async () => {
  await render(characterDetailFixture('dealer'))

  const rows = container.querySelectorAll('[aria-label="배운 스킬"] section')
  expect(container.querySelector('[aria-label="스킬 창"]')).toBeNull()
  expect(downloadButtons()).toHaveLength(0)
  expect(rows[0]?.querySelector('h3')?.textContent).toBe('1레벨')
  const commonSkills = [...(rows[0]?.querySelectorAll('li') ?? [])].map((row) => row.textContent)
  expect(commonSkills).toContain('기본기 숙련Lv 115')
  expect(commonSkills).not.toContain('스킬 체인Lv 1')
})

it('스킬 창 데이터를 받지 못해도 배운 스킬 목록으로 보인다', async () => {
  server.use(http.get(SKILL_WINDOW_INDEX_URL, () => new HttpResponse(null, { status: 503 })))
  await render(characterDetailFixture('dealer'))

  expect(container.querySelector('[aria-label="배운 스킬"]')).not.toBeNull()
})

it('스킬 개화와 강화는 스킬 이름과 type 숫자로 나열한다', async () => {
  await render(characterDetailFixture('dealer'))

  const rowsOf = (label: string) =>
    [...container.querySelectorAll(`section[aria-label="${label}"] li`)].map((row) =>
      [...row.children].map((cell) => cell.textContent)
    )
  expect(rowsOf('스킬 개화')).toEqual([
    ['세례의 불길', '1'],
    ['즉결심판', '1'],
    ['참수', '2'],
    ['역죄단멸', '1'],
    ['신벌', '1']
  ])
  expect(rowsOf('스킬 강화')).toEqual([
    ['즉결심판', '1'],
    ['참수', '1'],
    ['신벌', '1']
  ])
})

it('개화는 배울 수 있는 스킬을 모두, 강화는 강화한 스킬만 두고 고른 갈래만 표시한다', async () => {
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  await render(characterDetailFixture('dealer'))

  expect(container.querySelector('section[aria-label="스킬 개화"] h2')?.textContent).toBe(
    '스킬 개화'
  )
  expect(container.querySelector('section[aria-label="스킬 강화"] h2')?.textContent).toBe(
    '스킬 강화'
  )
  const picked = (label: string) =>
    [...container.querySelectorAll(`section[aria-label="${label}"] [aria-current="true"]`)].map(
      (branch) => branch.textContent
    )
  expect(picked('스킬 개화')).toEqual(['정화의 세례', '처형'])
  expect(picked('스킬 강화')).toEqual(['데미지 증가'])
  expect(
    [...container.querySelectorAll('section[aria-label="스킬 강화"] li')].map((row) =>
      [...row.querySelectorAll('img[src*="marks/enhancement"]')].map(
        (mark) => mark.parentElement?.textContent
      )
    )
  ).toEqual([['데미지 증가', '쿨타임 감소']])
  expect(
    [...container.querySelectorAll('section[aria-label="스킬 강화"] li')].map(
      (row) => row.textContent
    )
  ).toEqual(['참수45레벨데미지 증가쿨타임 감소'])
})

it('강화한 스킬이 없으면 스킬 강화 없음 한 줄을 보인다', async () => {
  const detail = characterDetailFixture('dealer')
  const skillStyle = detail.skillStyle
  if (skillStyle?.style == null) {
    throw new Error('딜러 fixture에 스킬 스타일이 없다')
  }
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  await render({
    ...detail,
    skillStyle: { ...skillStyle, style: { ...skillStyle.style, enhancement: [] } }
  })

  expect(container.textContent).toContain('스킬 강화 없음')
  expect(container.querySelector('section[aria-label="스킬 강화"]')).toBeNull()
})

it('개화 갈래만 설명 창을 여는 버튼이고 강화 칸은 설명 창이 없다', async () => {
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  await render(characterDetailFixture('dealer'))

  expect(container.querySelectorAll('section[aria-label="스킬 개화"] button')).toHaveLength(6)
  expect(container.querySelectorAll('section[aria-label="스킬 강화"] button')).toHaveLength(0)
})

it('스킬 창 아이콘에 고른 개화 마름모와 강화 표식을 붙인다', async () => {
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  await render(characterDetailFixture('dealer'))

  const marksOf = (name: string) =>
    [
      ...(container
        .querySelector(`[aria-label="스킬 창"] [role="img"][aria-label="${name}"]`)
        ?.parentElement?.querySelectorAll('img') ?? [])
    ].map((mark) => mark.getAttribute('src'))
  expect(marksOf('세례의 불길')).toEqual(['https://skilltab.test/marks/evolution-1.png'])
  expect(marksOf('참수')).toEqual([
    'https://skilltab.test/marks/evolution-2.png',
    'https://skilltab.test/marks/enhancement-1.png'
  ])
  expect(marksOf('성화')).toEqual([])
})

it('스킬 창과 개화, 강화 표의 마크는 드래그되지 않는다', async () => {
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  await render(characterDetailFixture('dealer'))

  for (const label of ['스킬 창', '스킬 개화', '스킬 강화']) {
    const marks = container.querySelectorAll<HTMLImageElement>(`[aria-label="${label}"] img`)
    expect(marks.length).toBeGreaterThan(0)
    expect([...marks].every((mark) => !mark.draggable)).toBe(true)
  }
})

it('스킬 트리 코드와 스킬 체인 조합을 보이고 조합에 고른 스킬은 스킬 창에도 남긴다', async () => {
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  await render(characterDetailFixture('dealer'))

  expect(container.querySelector('section[aria-label="스킬 트리 코드"] code')?.textContent).toMatch(
    /^eJyNjDFOAlEARN9b/
  )
  expect(container.querySelector('section[aria-label="스킬 체인"] h2')?.textContent).toBe(
    '스킬 체인'
  )
  expect(
    [...container.querySelectorAll('section[aria-label="스킬 체인"] li')].map(
      (link) => link.textContent
    )
  ).toEqual(['세례의 불길', '성염의 쇄도', '성화', '즉결심판'])
  const tree = container.querySelector('[role="group"][aria-label="스킬 창"]')
  expect(tree?.querySelector('[role="img"][aria-label="세례의 불길"]')).toBeTruthy()
  expect(tree?.querySelector('[role="img"][aria-label="스킬 체인"]')).toBeNull()
})

it('스킬 체인을 쓰지 않는 캐릭터는 체인 없음 한 줄을 보인다', async () => {
  await render(characterDetailFixture('buffer'))

  expect(container.textContent).toContain('스킬 체인 없음')
  expect(container.querySelector('section[aria-label="스킬 체인"]')).toBeNull()
})

it.each(['크리에이터', '다크나이트'])(
  '%s는 체인을 설정했어도 스킬 체인을 그리지 않는다',
  async (jobName) => {
    const detail = characterDetailFixture('dealer')
    await render({ ...detail, character: { ...detail.character, jobName } })

    const code = container.querySelector('section[aria-label="스킬 트리 코드"]')
    expect(code?.classList).toContain('@max-[62rem]:hidden')
    expect(code?.nextElementSibling?.querySelector('[aria-label="스킬 개화"]')).toBeTruthy()
    expect(container.querySelector('section[aria-label="스킬 체인"]')).toBeNull()
    expect(container.textContent).not.toContain('스킬 체인 없음')
  }
)

it('스킬 창이 있으면 그 전직의 스킬 채택률을 받고, 배운 스킬 목록이면 받지 않는다', async () => {
  respondSkillWindow(CATALOG)
  await render(characterDetailFixture('dealer'))

  await vi.waitFor(() =>
    expect(skillStatsQueries()).toEqual([
      {
        jobId: '0c1b401bb09241570d364420b3ba3fd7',
        jobGrowId: '618326026de1a1f1cfba5dbd0b8396e7'
      }
    ])
  )

  requested = []
  await act(async () => root.unmount())
  root = createRoot(container)
  respondSkillWindow()
  await render(characterDetailFixture('dealer'))

  expect(container.querySelector('[aria-label="배운 스킬"]')).not.toBeNull()
  expect(skillStatsQueries()).toEqual([])
})

// 프리스트(남) 眞 크루세이더의 합성 배치다. 저장소 fixture의 스킬 구성은 그대로 두고 직업과 카드 역할만 바꾼다.
const MALE_CRUSADER_CATALOG: SkillWindowCatalog = {
  marks: MARKS,
  job: {
    jobId: 'priest',
    jobName: '프리스트(남)',
    sprite: 'https://skilltab.test/sprites/priest.png',
    advancements: [
      {
        growtype: 1,
        name: '크루세이더',
        awakeningNames: ['眞 크루세이더'],
        slots: [
          { skillId: 1, col: 0, row: 0, nextSkills: [] },
          { skillId: 2, col: 1, row: 0, nextSkills: [] }
        ]
      }
    ],
    skills: {
      1: {
        name: '용기의 은총',
        kind: 'active',
        requiredLevel: 15,
        maxLevel: 20,
        icon: { x: 0, y: 0 },
        stage: false
      },
      2: {
        name: '성령의 메이스',
        kind: 'active',
        requiredLevel: 15,
        maxLevel: 20,
        icon: { x: 28, y: 0 },
        stage: false
      }
    }
  }
}

const MALE_CRUSADER_JOB = {
  jobId: 'f6a4ad30555b99b499c07835f87ce522',
  jobGrowId: '37495b941da3b1661bc900e68ef3b2c6'
}

function maleCrusaderDetail(role: MaleCrusaderRole): CharacterDetailView {
  const detail = characterDetailFixture(role)

  return {
    ...detail,
    character: {
      ...detail.character,
      ...MALE_CRUSADER_JOB,
      jobName: '프리스트(남)',
      jobGrowName: '眞 크루세이더'
    },
    card: { role, score: null }
  }
}

// 합성 딜러 표본이다.
const DEALER_STATS: SkillStats = {
  computedAt: '2026-11-08T15:00:00.000Z',
  minFame: 70000,
  sampleSize: 408,
  skills: [
    { name: '성령의 메이스', learned: 408, levels: [[20, 408]] },
    { name: '용기의 은총', learned: 408, levels: [[15, 408]] }
  ],
  evolutions: [],
  enhancements: [],
  chainSampleSize: 0,
  chains: [],
  levelCaps: []
}

// Base UI Tooltip은 trigger의 mouseenter를 직접 듣는다.
function hover(element: Element): Promise<void> {
  return act(async () => {
    element.dispatchEvent(new MouseEvent('mouseenter'))
  })
}

async function tooltipAt(trigger: Element): Promise<string | null> {
  await hover(trigger)
  const tooltip = await vi.waitFor(() => {
    const popup = document.querySelector('[data-base-ui-portal] > [data-open]')
    if (popup === null) {
      throw new Error('Tooltip이 열리지 않았다')
    }

    return popup
  })
  const text = tooltip.textContent
  await act(async () => {
    trigger.dispatchEvent(new MouseEvent('mouseleave'))
  })
  await vi.waitFor(() => {
    if (document.querySelector('[data-base-ui-portal] > [data-open]') !== null) {
      throw new Error('Tooltip이 닫히지 않았다')
    }
  })

  return text
}

function tooltipOf(skillName: string): Promise<string | null> {
  const icon = container.querySelector(`[role="img"][aria-label="${skillName}"]`)
  const trigger = icon?.closest('[data-skill-id]')

  if (trigger == null) {
    throw new Error(`${skillName} 아이콘이 없다`)
  }

  return tooltipAt(trigger)
}

function upgradeRowTriggers(label: string, skillName: string): { icon: Element; title: Element } {
  const row = [...container.querySelectorAll(`section[aria-label="${label}"] li`)].find((item) =>
    item.textContent?.startsWith(skillName)
  )
  const icon = row?.firstElementChild
  const title = row?.lastElementChild?.firstElementChild

  if (icon == null || title == null) {
    throw new Error(`${label} 표에 ${skillName} 행이 없다`)
  }

  return { icon, title }
}

it('남성 크루세이더는 카드 역할을 role로 보내 역할마다 따로 받는다', async () => {
  respondSkillWindow(MALE_CRUSADER_CATALOG)
  await render(maleCrusaderDetail('dealer'))
  await render(maleCrusaderDetail('buffer'))

  await vi.waitFor(() =>
    expect(skillStatsQueries()).toEqual([
      { ...MALE_CRUSADER_JOB, role: 'dealer' },
      { ...MALE_CRUSADER_JOB, role: 'buffer' }
    ])
  )
})

it('남성 크루세이더 Tooltip은 역할 표본 수를 쓰고 용기의 은총은 이름 한 줄이다', async () => {
  respondSkillWindow(MALE_CRUSADER_CATALOG)
  respondSkillStats(DEALER_STATS)
  await render(maleCrusaderDetail('dealer'))
  await waitSkillStats(1)

  expect(await tooltipOf('성령의 메이스')).toContain('딜러 표본 408명')
  expect(await tooltipOf('용기의 은총')).toBe('용기의 은총')
})

// 합성 집계다. 표본 40명 가운데 참수를 20명이 배웠다.
const UPGRADE_STATS: SkillStats = {
  computedAt: '2026-11-08T15:00:00.000Z',
  minFame: 70000,
  sampleSize: 40,
  skills: [
    { name: '참수', learned: 20, levels: [[60, 20]] },
    { name: '세례의 불길', learned: 40, levels: [[60, 40]] }
  ],
  evolutions: [
    { name: '참수', type1: 5, type2: 15 },
    { name: '세례의 불길', type1: 40, type2: 0 }
  ],
  enhancements: [{ name: '참수', type1: 10, type2: 10 }],
  chainSampleSize: 0,
  chains: [],
  levelCaps: []
}

it('개화, 강화 행의 스킬 아이콘과 이름은 스킬 창 아이콘과 같은 채택률 Tooltip을 보이고 채택률은 한 번만 받는다', async () => {
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  respondSkillStats(UPGRADE_STATS)
  await render(characterDetailFixture('dealer'))
  await waitSkillStats(1)

  const windowTooltip = await tooltipOf('참수')
  expect(windowTooltip).toContain('50.0%')
  expect(windowTooltip).toContain('75.0%')

  for (const label of ['스킬 개화', '스킬 강화']) {
    const { icon, title } = upgradeRowTriggers(label, '참수')
    expect(await tooltipAt(icon)).toBe(windowTooltip)
    expect(await tooltipAt(title)).toBe(windowTooltip)
  }

  const evolution = upgradeRowTriggers('스킬 개화', '세례의 불길')
  expect(await tooltipAt(evolution.title)).toBe(await tooltipOf('세례의 불길'))
  expect(skillStatsQueries()).toHaveLength(1)
})

it('설정 조회가 실패하면 표본 20명 미만인 스킬의 채택률을 숨긴다', async () => {
  server.use(http.get(STATS_SETTINGS_URL, () => new HttpResponse(null, { status: 500 })))
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  respondSkillStats({
    ...UPGRADE_STATS,
    sampleSize: 19,
    skills: [],
    evolutions: [],
    enhancements: []
  })
  await render(characterDetailFixture('dealer'))
  await waitSkillStats(1)

  expect(await tooltipOf('참수')).toBe('참수표본이 20명 미만입니다.')
})

it('최소 인원을 높이면 스킬 창, 개화, 강화 Tooltip에서 채택률 대신 기준 인원을 알린다', async () => {
  server.use(statsSettingsHandler({ minSample: 41 }))
  respondSkillWindow(CATALOG_WITH_UPGRADES)
  respondSkillStats(UPGRADE_STATS)
  await render(characterDetailFixture('dealer'))
  await waitSkillStats(1)

  const message = '참수표본이 41명 미만입니다.'
  expect(await tooltipOf('참수')).toBe(message)
  for (const label of ['스킬 개화', '스킬 강화']) {
    const { icon, title } = upgradeRowTriggers(label, '참수')
    expect(await tooltipAt(icon)).toBe(message)
    expect(await tooltipAt(title)).toBe(message)
  }
})
