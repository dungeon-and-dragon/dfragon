// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterHistory } from '#entities/character'
import { apiFailure, characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import {
  storyCharacterDetail,
  storyHistory,
  storySingleHistory
} from '#pages/character/api/character.fixture'
import { HistoryTab } from './HistoryTab'

const HIDDEN_LABELS = /시점|변경점|그대로|첫 기록|첫 저장/
const DEALER = storyCharacterDetail('dealer')
const BUFFER = storyCharacterDetail('buffer')
const HISTORY_URL = characterUrl(DEALER.character, '/history')
const SNAPSHOT_URL = characterUrl(DEALER.character, '/history/snapshot')

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-29T01:25:00.000Z'))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  )
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function render(detail = DEALER): Promise<void> {
  return act(async () =>
    root.render(
      <TestQueryClient>
        <HistoryTab detail={detail} />
      </TestQueryClient>
    )
  )
}

async function renderLoaded(history: CharacterHistory, detail = DEALER): Promise<void> {
  const url = characterUrl(detail.character, '/history')
  server.use(http.get(url, () => HttpResponse.json(history)))
  await render(detail)
  await vi.waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
}

function text(selector: string): string[] {
  return [...container.querySelectorAll(selector)].map((element) => element.textContent ?? '')
}

function records(): HTMLElement[] {
  return [...container.querySelectorAll('article')]
}

function chartButtons(label: string): HTMLButtonElement[] {
  return [
    ...container.querySelectorAll<HTMLButtonElement>(
      `[role="group"][aria-label="${label} 추이"] button`
    )
  ]
}

it('받는 동안 뼈대를 두고, 받지 못하면 이력을 받지 못했다고 알린다', async () => {
  const { promise, resolve } = Promise.withResolvers<void>()
  const requested: string[] = []
  server.use(
    http.get(HISTORY_URL, async ({ request }) => {
      requested.push(request.url)
      await promise

      return apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류로 이력을 처리하지 못했습니다.')
    })
  )
  await render()

  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()

  resolve()

  await vi.waitFor(() => expect(text('[role="alert"]')).toEqual(['이력을 받지 못했습니다.']))
  expect(requested).toEqual([HISTORY_URL])
})

it('이력이 없으면 빈 상태와 최신 순 이름 변경 표에 한국 날짜와 시각을 표시한다', async () => {
  await renderLoaded({
    basics: [],
    scores: [],
    sectionChanges: {},
    nameChanges: storyHistory.nameChanges,
    changes: []
  })

  expect(text('p')).toEqual(['저장된 이력이 없습니다.'])
  expect(text('h2')).toEqual(['이름 변경2'])
  expect(text('tbody tr')).toEqual([
    '01-29모험단명모험단2모험단1',
    '25-01-23캐릭터명캐릭터3캐릭터1'
  ])
  expect(
    [...container.querySelectorAll('tbody [role="img"][aria-label="에서"]')].map((arrow) => [
      arrow.previousElementSibling?.textContent,
      arrow.nextElementSibling?.textContent
    ])
  ).toEqual([
    ['모험단2', '모험단1'],
    ['캐릭터3', '캐릭터1']
  ])
  expect(
    [...container.querySelectorAll<HTMLTimeElement>('tbody time')].map((time) => time.title)
  ).toEqual(['01-29 04:29', '25-01-23 22:52'])
})

it('버퍼의 첫 저장은 변경 태그와 증감 없이 네 지표와 두 차트를 보인다', async () => {
  await renderLoaded(storySingleHistory, BUFFER)

  expect(text('h2')).toEqual(['히스토리1'])
  expect(text('h3')).toEqual(['명성', '버프 점수'])
  expect(text('article > div:first-child')).toEqual([
    '12분 전첫 저장명성125,689버프 점수4,000,000세트2,555pt안개Lv 100'
  ])
  expect(text('article li')).toEqual([])
  expect(chartButtons('버프 점수')).toHaveLength(1)
})

it('12개 중 최근 10개만 표시하고 마지막 기록은 11번째 기록과 비교한다', async () => {
  await renderLoaded(storyHistory)

  expect(text('h2')).toEqual(['히스토리10', '이름 변경2'])
  expect(records()).toHaveLength(10)
  expect(text('article time').slice(0, 3)).toEqual(['12분 전', '3시간 전', '1일 전'])
  expect(text('article time').at(-1)).toBe('11-17')
  expect(text('article > div:first-child').at(-1)).toBe(
    '11-17명성+457132,877장비 점수+6,4001,182,900세트+40pt2,260pt안개+1Lv 94'
  )

  for (const label of ['명성', '장비 점수']) {
    const buttons = chartButtons(label)
    expect(buttons).toHaveLength(10)
    expect(buttons[0]?.ariaLabel).toBe('11-17 20:15')
    expect(buttons.at(-1)?.ariaLabel).toBe('12-29 10:13')
  }

  expect(text('article .badge')).toEqual([
    '아티팩트 변경',
    '아바타 변경',
    '안개 융화 변경',
    '스킬 변경',
    '서약 변경',
    '버프 강화 변경'
  ])
  expect(container.textContent).not.toMatch(HIDDEN_LABELS)
})

it('교체한 장비와 아티팩트는 교체 전후 순으로 아이콘과 이름을 표시한다', async () => {
  await renderLoaded(storyHistory)

  const rows = [...container.querySelectorAll('article li')]
  const icons = (row: Element) =>
    [...row.querySelectorAll('img')].map((img) => img.src.split('/').at(-1))

  expect(rows[0]?.textContent).toBe('아티팩트 레드비룡의 기운찬 발톱[이벤트]타오르는 황혼의 공명')
  expect(icons(rows[0]!)).toEqual([
    '1c72c987497d0ba4f294a1561f5d47df',
    '5d87be5ea086559ac4cebbf3419be5ec'
  ])
  expect(rows[0]?.querySelectorAll('svg')).toHaveLength(1)
  expect(rows[1]?.textContent).toBe('모자 아바타\n선택 옵션지능 55 증가정신력 55 증가')
  expect(rows[2]?.textContent).toBe('무기시크릿 듀엣재앙의 송곳니')
  expect(icons(rows[2]!)).toEqual([
    '4c2c36b92f60155c579d36eea9786324',
    '89c42c1d02e6749244ce518e9b34e1c7'
  ])
  expect(rows[2]?.querySelectorAll('svg')).toHaveLength(1)
  expect(rows[3]?.textContent).toBe('세트황금향의 축복포인트2,480pt2,555pt')
  expect(rows[3]?.querySelector('svg')).not.toBeNull()
})

it('같은 장비의 수치 변경은 아이콘 하나와 변경 항목별 화살표를 표시한다', async () => {
  await renderLoaded(storyHistory)

  const rows = [...container.querySelectorAll('article li')]
  expect(text('article li')).toContain('첫 번째 진의내면의 조율고요한 호흡')
  const changes = [
    ['서약 결정 1용투 : 완전한 광휘 결정조율IIIII', 1],
    ['무기시크릿 듀엣재련78', 1],
    ['상의긍휼 속 자비의 상의마법부여최종 데미지 증가+1%+3%증폭+10+11', 2],
    ['신발고요한 안식의 신발강화+11+12', 1],
    ['목걸이성스러운 믿음의 목걸이조율III', 1]
  ] as const

  for (const [name, count] of changes) {
    const row = rows.find((element) => element.textContent === name)
    expect(row?.querySelectorAll('img')).toHaveLength(1)
    expect(row?.querySelectorAll('svg')).toHaveLength(count)
  }
})

it('스크롤이나 상세 추가 요청 없이 두 차트와 기록 목록의 선택을 동기화한다', async ({
  onTestFinished
}) => {
  const snapshot = vi.fn(() => HttpResponse.json(DEALER))
  const scrollIntoView = vi.fn()
  const scrollTo = vi.fn()
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true,
    value: scrollIntoView
  })
  onTestFinished(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  })
  vi.stubGlobal('scrollTo', scrollTo)
  server.use(http.get(SNAPSHOT_URL, snapshot))
  await renderLoaded(storyHistory)
  expect(text('section time').slice(0, 2)).toEqual(['12분 전', '12분 전'])

  await act(async () => chartButtons('명성')[1]!.click())

  expect(records().at(-2)?.querySelector('button')?.ariaPressed).toBe('true')
  expect(chartButtons('장비 점수')[1]?.ariaPressed).toBe('true')

  await act(async () => chartButtons('장비 점수')[0]!.click())

  expect(records().at(-1)?.querySelector('button')?.ariaPressed).toBe('true')
  expect(chartButtons('명성')[0]?.ariaPressed).toBe('true')
  expect(text('section time').slice(0, 2)).toEqual(['11-17', '11-17'])
  expect(text('section[aria-label="명성 추이"] > div:first-child')).toEqual([
    '명성11-17132,877+457'
  ])
  expect(container.querySelector('section time')?.getAttribute('title')).toBe('11-17 20:15')

  await act(async () => records()[1]!.querySelector('button')!.click())

  expect(chartButtons('명성').at(-2)?.ariaPressed).toBe('true')
  expect(chartButtons('장비 점수').at(-2)?.ariaPressed).toBe('true')
  expect(text('article button[aria-pressed="true"] time')).toEqual(['3시간 전'])
  expect(
    container.querySelector('article button[aria-pressed="true"] time')?.getAttribute('title')
  ).toBe('12-29 07:10')
  expect(scrollIntoView).not.toHaveBeenCalled()
  expect(scrollTo).not.toHaveBeenCalled()
  expect(snapshot).not.toHaveBeenCalled()
})

it('근사 점수와 그 점수를 사용한 양쪽 증감에 점선 밑줄을 긋는다', async () => {
  const scores = storyHistory.scores.map((score) =>
    score.value === 1361227
      ? { ...score, approximate: { source: 'legacy_fusion_policy_a' } }
      : score
  )

  await renderLoaded({ ...storyHistory, scores })

  expect(text('article .border-dotted[title="근사값"]')).toEqual(['+8,420', '+64,350', '1,361,227'])
})

it('스킬 변경을 펼쳐 해당 시점의 코드를 복사해도 선택과 차트는 그대로이고 코드가 없으면 배지만 표시한다', async ({
  onTestFinished
}) => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'clipboard')
  })
  const snapshot = vi.fn(() => HttpResponse.json(DEALER))
  server.use(http.get(SNAPSHOT_URL, snapshot))
  const [first, second, third] = storyHistory.changes
  const hash = 'record-skill-code'
  await renderLoaded({
    ...storyHistory,
    sectionChanges: { skill_style: [second!.observedAt, third!.observedAt] },
    changes: [
      first!,
      { ...second!, items: [], skillCode: hash },
      { ...third!, items: [], skillCode: null }
    ]
  })
  expect(text('article .badge')).toEqual(['스킬 변경', '스킬 변경', '첫 저장'])
  expect(text('article button.badge')).toEqual(['스킬 변경'])
  const button = records()[1]!.querySelector<HTMLButtonElement>('button.badge')!
  expect(button.ariaExpanded).toBe('false')
  expect(text('code')).toEqual([])
  await act(async () => button.click())
  expect(button.ariaExpanded).toBe('true')
  expect(text('code')).toEqual([hash])
  expect(container.querySelector('button button')).toBeNull()
  const panel = document.getElementById(button.getAttribute('aria-controls')!)!
  await act(async () => panel.querySelector('button')!.click())
  expect(writeText).toHaveBeenCalledWith(hash)
  expect(chartButtons('명성').at(-1)?.ariaPressed).toBe('true')
  expect(records()[0]?.querySelector('button')?.ariaPressed).toBe('true')
  await act(async () => button.click())
  expect(text('code')).toEqual([])
  expect(snapshot).not.toHaveBeenCalled()
})

it('아바타와 서약만 바뀐 행에 교체 전후와 서약 세트의 변경 항목을 표시한다', async () => {
  const avatar = { slotId: 'HEADGEAR', slotName: '모자 아바타' }
  const before = { itemId: 'old', itemName: '이전 장식핀', itemRarity: null }
  const after = { itemId: 'new', itemName: '새 장식핀', itemRarity: null }
  const [first, second] = storyHistory.changes
  server.use(
    oathCatalogHandlers.catalog({
      version: '1',
      sets: [],
      items: [{ name: '영겁의 안개 서약', rarity: '에픽', icon: 'mist.webp' }]
    })
  )
  await renderLoaded({
    ...storyHistory,
    sectionChanges: { avatar: [second!.observedAt], oath: [second!.observedAt] },
    changes: [
      first!,
      {
        ...second!,
        items: [],
        avatarChanges: [
          { ...avatar, kind: 'avatar', before, after },
          { ...avatar, kind: 'clone', before, after: null },
          {
            ...avatar,
            kind: 'emblem',
            slotNo: 2,
            before: null,
            after: { ...after, itemName: '붉은빛 엠블렘' }
          }
        ],
        oathChanges: [
          {
            kind: 'info',
            before: { itemId: 'a', itemName: '영겁의 안개 서약', itemRarity: '태초' },
            after: { itemId: 'b', itemName: '영겁의 안개 서약', itemRarity: '에픽' }
          },
          { kind: 'setName', before: '세트 A', after: '세트 B' },
          { kind: 'setOptionName', before: '선택 A', after: '선택 B' },
          { kind: 'setRarityName', before: '에픽', after: '레어 Ⅱ' },
          { kind: 'point', before: 0, after: 2780 },
          {
            kind: 'crystal',
            slotNo: 10,
            before: { ...before, itemName: '광휘 결정', tune: 1 },
            after: { ...after, itemName: '새 광휘 결정', tune: 3 }
          }
        ]
      }
    ]
  })
  expect(text('article li')).toEqual([
    '모자 아바타이전 장식핀새 장식핀',
    '모자 아바타 클론이전 장식핀해제',
    '모자 아바타 엠블렘 2장착붉은빛 엠블렘',
    '서약영겁의 안개 서약 (태초)영겁의 안개 서약 (에픽)',
    '서약 세트세트 A세트 B',
    '서약 선택 옵션선택 A선택 B',
    '서약 등급에픽레어 Ⅱ',
    '서약 포인트0pt2,780pt',
    '서약 결정 11광휘 결정I새 광휘 결정III'
  ])
  const rows = container.querySelectorAll('article li')
  const info = rows[3]!
  const rarity = rows[6]!.querySelector('b')!
  expect(rarity.className).toContain('text-rarity-rare')
  await vi.waitFor(() => expect(info.querySelector('img')?.src).toContain('/skilltab/mist.webp'))
  expect(info.querySelectorAll('img')).toHaveLength(1)
})
