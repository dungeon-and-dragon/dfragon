// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AccountSessionProvider, notifyAccountChange } from '#entities/account'
import type { CharacterDetailView } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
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
import { storyBuffSkillWindowCatalog, storySkillWindowCatalog } from './api/character.fixture'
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

const IDENTITY = { serverId: 'bakal', characterId: 'dealer-1' } as const

function buffDetailOf(role: 'dealer' | 'buffer'): CharacterDetailView {
  const detail = characterDetailFixture(role)

  return { ...detail, character: { ...detail.character, ...IDENTITY } }
}

const DETAIL_URL = characterUrl(IDENTITY)
const REFRESH_URL = characterUrl(IDENTITY, '/refresh')
const AFFILIATION_URL = `${API_BASE_URL}/public/adventures/by-character/bakal/dealer-1`
const AFFILIATION = { adventureId: '31', adventureName: '동네커피', hasVisibleCharacters: true }
const OWNER = { id: '1', username: 'profile1', displayName: '프로필1', avatarUrl: null }

function adventureLink(): HTMLAnchorElement | null {
  return summary().querySelector<HTMLAnchorElement>('a[href^="/adventures?"]')
}

function adventureDestination(): URL | undefined {
  const link = adventureLink()

  if (link !== null) {
    return new URL(link.href)
  }

  return undefined
}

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
  vi.restoreAllMocks()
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
    oathCatalogHandlers.notUploaded,
    ...skillWindowHandlers([storySkillWindowCatalog, storyBuffSkillWindowCatalog])
  )
}

async function render(
  respond: Respond,
  {
    tab = 'equipment',
    onTabChange = vi.fn(),
    withAccount = false,
    refresh
  }: {
    tab?: CharacterTab
    onTabChange?: (tab: CharacterTab) => void
    withAccount?: boolean
    refresh?: Respond
  } = {}
): Promise<void> {
  respondDetail(respond, refresh)
  const detail = (
    <CharacterDetailScreen
      serverId="bakal"
      characterId="dealer-1"
      tab={tab}
      onTabChange={onTabChange}
    />
  )
  await act(async () =>
    root.render(
      <TestRouter>
        <TestQueryClient>
          {withAccount ? <AccountSessionProvider>{detail}</AccountSessionProvider> : detail}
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
  await vi.waitFor(() => expect(summary()).not.toBeNull())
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

  expect(textLines()).toEqual(['커피', '바칼동네커피필로시스', '버서커Lv 115'])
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

it.each(['equipment', 'simulator'] as const)(
  '%s 탭의 요약에서 공개 모험단과 길드 페이지로 연결한다',
  async (tab) => {
    server.use(http.get(AFFILIATION_URL, () => HttpResponse.json(AFFILIATION)))
    await renderLoaded(detailOf(), { tab })

    await vi.waitFor(() => expect(adventureLink()?.textContent).toBe('동네커피'))
    const destination = adventureDestination()!
    expect(destination.pathname).toBe('/adventures')
    expect(destination.searchParams.get('publicAdventureId')).toBe('"31"')
    expect(destination.searchParams.get('adventureName')).toBe('동네커피')
    expect(summary().querySelector('a[href="/guilds/guild-1"]')?.textContent).toBe('필로시스')
  }
)

it('캐릭터를 공개하지 않은 모험단은 소유자의 관리 화면에만 연결한다', async () => {
  let account: typeof OWNER | null = OWNER
  server.use(
    http.get(AFFILIATION_URL, () =>
      HttpResponse.json({ ...AFFILIATION, hasVisibleCharacters: false })
    ),
    http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account })),
    http.get(`${API_BASE_URL}/account/adventures`, () =>
      HttpResponse.json({
        adventures: [
          { ...AFFILIATION, needsVerification: false, color: 'blue', defaultVisible: false }
        ]
      })
    )
  )
  await renderLoaded(detailOf(), { withAccount: true })
  await vi.waitFor(() =>
    expect(adventureLink()?.getAttribute('href')).toBe('/adventures?adventureId=%2231%22')
  )

  account = null
  await act(async () => notifyAccountChange())
  await vi.waitFor(() => expect(adventureLink()).toBeNull())
  expect(summary().querySelector('.text-fg-adventure')?.textContent).toBe('동네커피')
})

it('캐릭터 갱신 후 새 모험단의 공개 페이지로 연결한다', async () => {
  let refreshed = false
  server.use(
    http.get(AFFILIATION_URL, () =>
      HttpResponse.json(
        refreshed ? { ...AFFILIATION, adventureId: '32', adventureName: '새 모험단' } : AFFILIATION
      )
    )
  )
  await renderLoaded(detailOf(), {
    refresh: () => {
      refreshed = true

      return HttpResponse.json(detailOf({ character: { adventureName: '새 모험단' } }))
    }
  })
  await vi.waitFor(() =>
    expect(adventureDestination()?.searchParams.get('publicAdventureId')).toBe('"31"')
  )

  await act(async () => refreshButton().click())

  await vi.waitFor(() => expect(adventureLink()?.textContent).toBe('새 모험단'))
  const destination = adventureDestination()!
  expect(destination.searchParams.get('publicAdventureId')).toBe('"32"')
  expect(destination.searchParams.get('adventureName')).toBe('새 모험단')
})

it('캐릭터 이름 줄 끝에 즐겨찾기 별을 두고 요약에는 장비 시뮬레이터 버튼을 두지 않는다', async () => {
  await renderLoaded(detailOf())

  const [nameLine] = identityLines()
  const favorite = nameLine.querySelector('button[aria-label="즐겨찾기에 더하기"]')
  expect(nameLine.querySelector('h1')?.textContent).toBe('커피')
  expect(nameLine.lastElementChild).toBe(favorite)
  expect(favorite?.getAttribute('aria-pressed')).toBe('false')
  expect(summary().textContent).not.toContain('장비 시뮬레이터')
  expect(summary().querySelector('a[href$="/simulator"]')).toBeNull()
})

it.each([
  {
    role: 'dealer',
    calculator: 'equipment',
    label: '장비 점수',
    buffLabel: '버프 강화 광적인 믿음 Lv. 16'
  },
  {
    role: 'buffer',
    calculator: 'buff',
    label: '버프 점수',
    buffLabel: '버프 강화 러블리 템포 Lv. 30'
  }
] as const)(
  '$label 뒤에 안개 융화와 버프 버튼을 차례로 한 번만 표시한다',
  async ({ role, calculator, label, buffLabel }) => {
    const score = scoreOf({ calculator, value: 392332 })
    const card: Card = { role, score }
    const detail = detailOf({ card })
    const { buff } = characterDetailFixture(role)

    await renderLoaded({
      ...detail,
      buff,
      mistAssimilation: {
        level: 73,
        expRate: '100%',
        status: [
          { name: '최종 데미지 증가', value: '53%' },
          { name: '모험가 명성', value: 6075 }
        ]
      }
    })

    const mist = statValue('안개 융화')
    const selector = `button[aria-label^="${buffLabel}"]`
    const trigger = summary().querySelector(selector)

    expect(mist.textContent).toBe('Lv.73')
    expect(mist.closest('button')).toBeNull()
    expect(summary().querySelector('button[aria-label^="안개 융화"]')).toBeNull()
    expect(statValue(label).compareDocumentPosition(mist)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(mist.compareDocumentPosition(trigger!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(trigger?.getAttribute('aria-label')).toBe(buffLabel)
    expect(container.querySelectorAll(selector)).toHaveLength(1)
    expect(textLines()[0]).toBe('커피')
    expect(textLines()[2]).toContain('Lv 115')
  }
)

it.each([0, 99.9, 100, 105.5])(
  '물리 딜러의 던전 크리티컬 %s%%를 버프 강화 뒤에 기본 글자색으로 표시한다',
  async (physical) => {
    const detail = buffDetailOf('dealer')
    detail.statusAnalysis = {
      dungeonCrit: { physical: 120, magical: 130 },
      combat: {
        crit: { physical, magical: 125 },
        cooldown: null,
        speeds: { attack: null, casting: null, move: null }
      },
      efficiency: null
    }
    await renderLoaded(detail)

    const buff = summary().querySelector('button[aria-label^="버프 강화"]')!
    const critical = statValue('크리티컬')

    expect(buff.compareDocumentPosition(critical)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(critical.textContent).toBe(`${physical}%`)
    expect(critical.firstElementChild?.classList).toContain('text-fg')
    expect(critical.firstElementChild?.classList).toContain('text-sm')
  }
)

it.each([
  { dungeonPhysical: 99.5, townMagical: '100.5', shown: '100.5%' },
  { dungeonPhysical: 103.5, townMagical: '100.5', shown: '103.5%' }
])(
  '컨버전 딜러의 던전 물리 $dungeonPhysical와 마을 마법 $townMagical 중 $shown만 표시한다',
  async ({ dungeonPhysical, townMagical, shown }) => {
    const detail = buffDetailOf('dealer')
    detail.character.jobId = '3909d0b188e9c95311399f776e331da5'
    detail.character.jobGrowId = '6d459bc74ba73ee4fe5cdc4655400193'
    detail.status.status = [
      { name: '물리 크리티컬', value: 120 },
      { name: '마법 크리티컬', value: townMagical }
    ]
    detail.statusAnalysis = {
      dungeonCrit: { physical: dungeonPhysical, magical: null },
      efficiency: null
    }
    await renderLoaded(detail)

    const labels = [...summary().querySelectorAll('.stat-label')].map((label) => label.textContent)
    expect(labels.filter((label) => label === '크리티컬')).toHaveLength(1)
    expect(statValue('크리티컬').textContent).toBe(shown)
  }
)

it('물리 딜러의 물리 크리티컬이 없으면 마법 수치가 있어도 표시하지 않는다', async () => {
  const detail = buffDetailOf('dealer')
  detail.status.status = [
    { name: '물리 크리티컬', value: '-' },
    { name: '마법 크리티컬', value: 110 }
  ]
  await renderLoaded(detail)

  expect(summary().textContent).not.toContain('크리티컬')
})

it('버퍼는 던전 크리티컬이 있어도 요약에 표시하지 않는다', async () => {
  const detail = buffDetailOf('buffer')
  detail.statusAnalysis = { dungeonCrit: { physical: 100, magical: 102 }, efficiency: null }
  await renderLoaded(detail)

  expect(summary().textContent).not.toContain('크리티컬')
})

it('안개 융화와 세트가 없는 딜러도 스탯 탭에서 장비 점수 뒤에 버프 버튼을 표시한다', async () => {
  const detail = buffDetailOf('dealer')
  const equipment = detail.buff.equipment!

  equipment.equipment = [
    {
      ...detail.equipment.equipment[0],
      enchant: null,
      itemDetail: null,
      itemRarity: '유니크',
      itemName: '짙은 심연의 편린 배틀액스 : 광적인 믿음'
    },
    {
      ...detail.equipment.equipment[1],
      slotId: 'RING',
      enchant: null,
      itemDetail: null,
      itemRarity: '레전더리',
      itemName: '극한의 심연의 편린 반지 : 광적인 믿음'
    }
  ]

  await renderLoaded(
    {
      ...detail,
      mistAssimilation: null,
      oath: null,
      equipment: { equipment: [], setItemInfo: [] }
    },
    { tab: 'status' }
  )

  const trigger = summary().querySelector<HTMLButtonElement>(
    'button[aria-label="버프 강화 광적인 믿음 Lv. 16"]'
  )!

  expect(statValue('장비 점수').compareDocumentPosition(trigger)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  )
  expect(trigger.textContent).toBe('버프 강화Lv.1611')
  expect(trigger.getAttribute('aria-description')).toBe('레전더리 1, 유니크 1')
  await act(async () => trigger.click())

  const popup = document.querySelector('[role="dialog"]')!
  expect(popup.textContent).toContain('광적인 믿음16')
  expect(popup.textContent).not.toContain('16 /')

  const bars = popup.querySelector('section[aria-label="짙편린"]')!
  const slots = bars.querySelectorAll('button')

  expect(slots).toHaveLength(12)
  expect(bars.textContent).toContain('2 / 12부위')
  expect(bars.textContent).toContain('미장착10')
  expect(bars.textContent).toContain('짙은 심연의 편린 배틀액스')
  await act(async () => slots[8].click())
  expect(bars.textContent).toContain('극한의 심연의 편린 반지 : 광적인 믿음반지, 레전더리')
  await act(async () => slots[4].focus())
  expect(bars.textContent).toContain('신발, 미장착')

  const leveling = popup.querySelector('section[aria-label="스킬 레벨"]')!

  expect(leveling.textContent).toContain('+1 / +7')
  expect(leveling.textContent).toContain('크리쳐+0/ +1')
})

it('버퍼의 버튼과 팝업에는 현재 레벨만 표시하고 세 부위의 상승량을 합산한다', async () => {
  const detail = buffDetailOf('buffer')
  const skill = detail.buff.equipment!.skillInfo!
  const creature = characterDetailFixture('dealer').buff.creature!.creature[0]

  skill.option!.level = 32
  skill.maxLevel = 30
  creature.itemDetail = { status: 'unavailable', data: null }
  detail.buff.creature!.creature = [creature]
  await renderLoaded(detail)

  const trigger = summary().querySelector<HTMLButtonElement>(
    'button[aria-label="버프 강화 러블리 템포 Lv. 32"]'
  )!

  expect(trigger.textContent).toBe('버프 강화Lv.32')
  await act(async () => trigger.click())

  const popup = document.querySelector('[role="dialog"]')!

  await vi.waitFor(() =>
    expect(popup.querySelector<HTMLElement>('[style]')?.style.backgroundImage).toContain(
      'skills-archer.png'
    )
  )
  expect(popup.querySelector<HTMLElement>('[style]')?.style.backgroundPosition).toBe('-364px -56px')
  expect(trigger.querySelector('[style]')).toBeNull()

  expect(popup.textContent).toContain('러블리 템포32')
  expect(popup.textContent).not.toContain('32 /')
  expect(popup.textContent).not.toContain('짙편린')
  expect(popup.textContent).not.toContain('크리쳐')
  expect(popup.textContent).not.toContain('모험가의 의지')
  expect(popup.textContent).toContain('+3 / +6')
  expect(
    [...popup.querySelectorAll('[data-state]')].map((tile) => [
      tile.textContent,
      tile.getAttribute('data-state')
    ])
  ).toEqual([
    ['칭호+2/ +3', 'warn'],
    ['아바타 상의+1/ +2', 'warn'],
    ['아바타 하의+0/ +1', 'danger']
  ])
})

it('버퍼의 칭호 상세를 받지 못하면 상승량과 합계를 0으로 단정하지 않는다', async () => {
  const detail = buffDetailOf('buffer')
  detail.buff.equipment!.equipment[0].itemDetail = { status: 'unavailable', data: null }
  await renderLoaded(detail)

  const trigger = summary().querySelector<HTMLButtonElement>(
    'button[aria-label="버프 강화 러블리 템포 Lv. 30"]'
  )!
  await act(async () => trigger.click())

  const section = document.querySelector('section[aria-label="스킬 레벨"]')!

  expect(section.textContent).toContain('- / +6')
  expect(section.querySelector('[data-state=unknown]')?.textContent).toBe('칭호-/ +3')
  expect(section.querySelector('[data-state=danger]')?.textContent).toBe('아바타 하의+0/ +1')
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
  expect(summary().querySelector('[role="img"][aria-label^="안개 융화"]')).toBeNull()
  expect(textLines()[1]).toBe('바칼동네커피')
  expect(identityLines()[1].querySelectorAll('[aria-hidden="true"]')).toHaveLength(0)
})

it('히스토리 다음에 장비 시뮬레이터 탭을 두고 탭을 바꾸면 다시 조회하지 않고 선택을 알린다', async () => {
  const onTabChange = vi.fn()
  await renderLoaded(detailOf(), { tab: 'equipment', onTabChange })

  expect(tabs().map((tab) => tab.textContent)).toEqual([
    '장비',
    '스킬',
    '아바타',
    '스탯',
    '히스토리',
    '장비 시뮬레이터'
  ])
  for (const tab of tabs()) {
    expect(tab.getAttribute('aria-selected')).toBe(tab.textContent === '장비' ? 'true' : 'false')
  }
  expect(container.querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(1)

  await act(async () => tabs().at(-1)!.click())

  expect(onTabChange).toHaveBeenCalledExactlyOnceWith('simulator')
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
