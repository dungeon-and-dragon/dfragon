// @vitest-environment jsdom
import gsap from 'gsap'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { CharacterDetailView } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { mockMotionPreference } from '#testing/test-support/motion-preference'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { useAvatarPrices } from './avatar/useAvatarPrices'
import { AvatarTab } from './AvatarTab'

vi.mock('./avatar/useAvatarPrices', () => ({
  useAvatarPrices: vi.fn(() => new Map())
}))

type Avatar = CharacterDetailView['avatar'][number]

const LABELS = [
  '모자',
  '머리',
  '얼굴',
  '상의',
  '하의',
  '신발',
  '목가슴',
  '허리',
  '피부',
  '오라',
  '무기'
]

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.mocked(useAvatarPrices).mockClear()
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.mocked(useAvatarPrices).mockReset()
})

function clone(itemId: string, itemName: string, itemRarity: string): Avatar['clone'] {
  return { itemId, itemName, itemDetail: { data: { itemRarity } } }
}

function card(label: string): HTMLElement {
  return [...container.querySelectorAll('li')].find(
    (item) => item.querySelector('span:not([aria-hidden])')?.textContent === label
  )!
}

async function render(detail: CharacterDetailView): Promise<void> {
  await act(async () =>
    root.render(
      <TestQueryClient>
        <AvatarTab detail={detail} />
      </TestQueryClient>
    )
  )
}

it.each(['250ms', '.25s'])(
  '상태 전환 시간이 %s이면 아바타 행과 카드가 함께 0.25초 동안 바뀐다',
  async (time) => {
    const setReducedMotion = mockMotionPreference()
    await render({ ...characterDetailFixture('dealer'), avatar: [] })
    const grid = container.querySelector('ul')!
    const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]')!

    grid.style.gridTemplateRows = '100px 100px'
    grid.style.setProperty('--duration-state', time)
    grid.style.setProperty('--ease-standard', 'cubic-bezier(0.2, 0, 0, 1)')
    await act(async () => toggle.click())

    const [rows] = gsap.getTweensOf(grid)
    const card = grid.querySelector<HTMLElement>('li > *')!
    const [cards] = gsap.getTweensOf(card)

    expect(rows?.duration()).toBe(0.25)
    expect(cards?.duration()).toBe(0.25)
    expect(cards?.vars.ease).toBe(rows?.vars.ease)
    cards?.pause().progress(0.5)
    expect(Number(card.style.opacity)).toBeCloseTo(0.88, 2)

    setReducedMotion(true)
    expect(gsap.getTweensOf([grid, card])).toHaveLength(0)
    expect(card.style.opacity).toBe('')
    expect(card.style.transform).toBe('')
    await act(async () => toggle.click())
    expect(gsap.getTweensOf([grid, card])).toHaveLength(0)
    setReducedMotion(false)
    await act(async () => toggle.click())
    const [resumed] = gsap.getTweensOf(grid)
    expect(resumed?.duration()).toBe(0.25)
  }
)

it('착용 외형이 있는 여섯 부위의 가격과 레어, 클론 본체를 뺀 다섯 빈칸을 보인다', async () => {
  const detail = characterDetailFixture('dealer')
  const appearance = new Map([
    ['HEADGEAR', clone('headgear', '야생의 사파리 사모예드의 탈[A타입]', '커먼')],
    ['JACKET', clone('jacket', '야생의 사파리 사모예드의 슈트[A타입]', '커먼')],
    ['SHOES', clone('shoes', '야생의 사파리 사모예드의 슈즈[A타입]', '커먼')],
    ['WAIST', clone('waist', '야생의 사파리 사모예드의 꼬리[A타입]', '커먼')],
    ['WEAPON', clone('weapon', '무형검', '커먼')]
  ])
  const avatar = detail.avatar.map((item) => ({
    ...item,
    clone: appearance.get(item.slotId ?? '') ?? null
  }))
  const aura = avatar.find((item) => item.slotId === 'AURORA')!
  const skin = avatar.find((item) => item.slotId === 'SKIN')!
  const auraSkin = {
    ...aura,
    slotId: 'AURA_SKIN',
    itemId: 'aura-skin',
    itemName: '증오로 뭉쳐진 독기',
    itemRarity: '레어'
  }
  vi.mocked(useAvatarPrices).mockReturnValue(
    new Map<string, number | null | 'error'>([
      ['headgear', 12_800_000],
      ['jacket', 24_500_000],
      ['shoes', 'error'],
      ['waist', 7_600_000],
      [skin.itemId!, 2_100_000],
      ['weapon', null]
    ])
  )

  await render({ ...detail, avatar: [auraSkin, ...avatar.reverse()] })

  expect(
    [...container.querySelectorAll('li')].map(
      (item) => item.querySelector('span:not([aria-hidden])')?.textContent
    )
  ).toEqual(LABELS)
  expect(card('모자').textContent).toBe('모자야생의 사파리 사모예드의 탈[A타입]1,280만 골드')
  expect(card('신발').textContent).toContain('조회 실패')
  expect(card('무기').textContent).toBe('무기무형검매물 없음')
  expect(
    ['머리', '얼굴', '하의', '목가슴', '오라'].map((label) => card(label).textContent)
  ).toEqual(['머리—', '얼굴—', '하의—', '목가슴—', '오라—'])
  expect(vi.mocked(useAvatarPrices).mock.lastCall?.[1]).toEqual([
    'headgear',
    'jacket',
    'shoes',
    'waist',
    skin.itemId,
    'weapon'
  ])
  expect(container.querySelector('img[alt="캐릭터 전신"]')?.getAttribute('src')).toMatch(
    new RegExp(
      `/servers/${detail.character.serverId}/characters/${detail.character.characterId}\\?zoom=1$`
    )
  )
  expect(container.textContent).not.toContain('운명을 담는 재단사')

  const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]')!
  await act(async () => toggle.click())

  expect(toggle.getAttribute('aria-checked')).toBe('true')
  expect(card('모자').textContent).toBe(
    '모자레어 모자 클론 아바타정신력 55 증가찬란한 붉은빛 엠블렘[힘]\u00a0×\u00a02'
  )
  expect(card('상의').textContent).toContain('플래티넘 엠블렘[배틀액스 마스터리]')
  expect(card('상의').textContent).not.toContain('플래티넘 엠블렘[배틀액스 마스터리] ×')
  expect(card('오라').textContent).toContain(aura.itemName)
  expect(container.textContent).not.toContain('골드')
  expect(container.textContent).not.toContain('야생의 사파리 사모예드의 탈')

  await act(async () => toggle.click())

  expect(card('모자').textContent).toContain('1,280만 골드')
  expect(container.textContent).not.toContain('찬란한 붉은빛 엠블렘[힘]')
})

it('오라 스킨은 오라 없이도 룩에 표시하고, 오라의 레어 클론을 스킨으로 대체하지 않는다', async () => {
  const detail = characterDetailFixture('dealer')
  const aura = detail.avatar.find((item) => item.slotId === 'AURORA')!
  const auraSkin = {
    ...aura,
    slotId: 'AURA_SKIN',
    itemId: 'aura-skin',
    itemName: '오라 스킨 외형',
    itemRarity: '커먼'
  }
  vi.mocked(useAvatarPrices).mockReturnValue(new Map())

  await render({ ...detail, avatar: [auraSkin] })
  expect(card('오라').textContent).toBe('오라오라 스킨 외형조회 중')
  expect(vi.mocked(useAvatarPrices).mock.lastCall?.[1]).toEqual(['aura-skin'])

  await render({
    ...detail,
    avatar: [auraSkin, { ...aura, clone: clone('aura-clone', '레어 오라 외형', '레어') }]
  })
  expect(card('오라').textContent).toBe('오라—')
  expect(vi.mocked(useAvatarPrices).mock.lastCall?.[1]).toEqual([])
})

it('등급이 없는 클론은 상세 조회 결과로 판정하고 한 부위의 실패를 따로 표시한다', async () => {
  const detail = characterDetailFixture('dealer')
  const [headgear, hair, face] = detail.avatar
  const itemDetail = {
    name: '외형',
    itemType: null,
    typeDetail: null,
    availableLevel: null,
    fame: null,
    status: [],
    explain: null,
    flavorText: null,
    card: null
  }
  server.use(
    http.get(`${API_BASE_URL}/items/unknown-headgear`, () =>
      HttpResponse.json({ ...itemDetail, itemId: 'unknown-headgear', rarity: '레어' })
    ),
    http.get(`${API_BASE_URL}/items/unknown-hair`, () => new HttpResponse(null, { status: 503 })),
    http.get(`${API_BASE_URL}/items/unknown-face`, () =>
      HttpResponse.json({ ...itemDetail, itemId: 'unknown-face', rarity: '커먼' })
    )
  )
  vi.mocked(useAvatarPrices).mockReturnValue(new Map([['unknown-face', 6000]]))

  await render({
    ...detail,
    avatar: [
      { ...headgear, clone: { itemId: 'unknown-headgear', itemName: '모자 외형' } },
      { ...hair, clone: { itemId: 'unknown-hair', itemName: '머리 외형' } },
      { ...face, clone: { itemId: 'unknown-face', itemName: '얼굴 외형' } }
    ]
  })
  await vi.waitFor(() => {
    expect(card('모자').textContent).toBe('모자—')
    expect(card('머리').textContent).toBe('머리머리 외형조회 실패')
    expect(card('얼굴').textContent).toBe('얼굴얼굴 외형6,000 골드')
  })
  expect(vi.mocked(useAvatarPrices).mock.lastCall?.[1]).toEqual(['unknown-face'])
})

it('아바타를 착용하지 않아도 두 보기에서 11칸과 전신을 보인다', async () => {
  const detail = characterDetailFixture('dealer')
  vi.mocked(useAvatarPrices).mockReturnValue(new Map())
  await render({ ...detail, avatar: [] })

  const emptyCards = LABELS.map((label) => `${label}—`)
  const cardTexts = () => [...container.querySelectorAll('li')].map((item) => item.textContent)
  expect(cardTexts()).toEqual(emptyCards)
  expect(container.querySelector('img[alt="캐릭터 전신"]')).not.toBeNull()
  expect(vi.mocked(useAvatarPrices).mock.lastCall?.[1]).toEqual([])

  await act(async () => container.querySelector<HTMLButtonElement>('[role="switch"]')!.click())
  expect(cardTexts()).toEqual(emptyCards)
})

it('형식이 잘못된 룩 ID는 가격 요청에서 빼고 해당 부위만 조회 실패로 표시한다', async () => {
  const actual = await vi.importActual<typeof import('./avatar/useAvatarPrices')>(
    './avatar/useAvatarPrices'
  )
  vi.mocked(useAvatarPrices).mockImplementation(actual.useAvatarPrices)
  const detail = characterDetailFixture('dealer')
  const [hat, hair] = detail.avatar
  const id = 'a'.repeat(32)
  const requests: string[] = []
  server.use(
    http.get(`${API_BASE_URL}/characters/:serverId/:characterId/avatar-prices`, ({ request }) => {
      requests.push(new URL(request.url).searchParams.get('itemIds') ?? '')

      return HttpResponse.json({ prices: { [id]: 6000 } })
    })
  )

  await render({
    ...detail,
    avatar: [
      { ...hat, clone: clone(id, '모자 외형', '커먼') },
      { ...hair, clone: clone('invalid', '머리 외형', '커먼') }
    ]
  })
  await vi.waitFor(() => {
    expect(card('모자').textContent).toContain('6,000 골드')
    expect(card('머리').textContent).toContain('조회 실패')
  })
  expect(requests).toEqual([id])
})
