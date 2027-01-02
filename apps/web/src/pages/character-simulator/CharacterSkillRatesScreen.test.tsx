// @vitest-environment jsdom
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import type { CharacterDetailView } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { apiFailure, characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { toBase64Url } from '#shared/lib/base64url'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { TopLoadingProvider } from '#shared/ui/TopLoadingBar'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { conversionPricesHandlers } from './api/conversion-prices.handlers'
import { TITLE_FINAL, TITLE_FINAL_PLATINUM } from './api/enchant-options.fixture'
import { enchantOptionsHandlers } from './api/enchant-options.handlers'
import type { EquipmentSimulation } from './api/useEquipmentSimulation'
import { simulationScore } from './api/simulation.fixture'
import { simulationUrl } from './api/simulation.handlers'
import {
  skillRatesBaseLevelCatalogFixture,
  skillRatesCatalogFixture,
  skillRatesFixture,
  skillRatesSimulatedFixture
} from './api/skill-rates.fixture'
import {
  skillDescriptionsRoute,
  skillRatesResponse,
  skillRatesRoute,
  unsupportedSkillRates
} from './api/skill-rates.handlers'
import { CharacterSimulatorScreen, CharacterSkillRatesScreen } from './CharacterSimulatorScreen'
import type { SimulationBody } from './model/simulator-draft'
import { NO_CHANGES } from './model/simulator-draft'
import { encodeChanges } from './model/simulator-share'

const NO_FAME = { baseline: null, simulated: null }

const HEADINGS = ['스킬', '퍼쿨', '변화', 'SP 효율']

// 착용 무기를 레거시 태초 낫으로 바꾼 값이다.
const WEAPON_CHANGED = encodeChanges({
  ...NO_CHANGES,
  equipment: {
    WEAPON: {
      reinforce: 10,
      amplified: false,
      enchantId: null,
      potency: null,
      release: null,
      variantId: '413aebce4d4cc7c7346aa6e32e27a6dd',
      tune: 0
    }
  }
})

let container: HTMLDivElement
let root: Root
let bodies: SimulationBody[]
let equipmentBodies: SimulationBody[]
let saved: string | undefined

beforeEach(() => {
  server.use(
    oathCatalogHandlers.notUploaded,
    conversionPricesHandlers.prices,
    ...enchantOptionsHandlers.options(),
    ...skillWindowHandlers([skillRatesCatalogFixture])
  )
  bodies = []
  equipmentBodies = []
  saved = undefined
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
})

type Respond = Parameters<typeof skillRatesRoute>[1]

async function render(
  respond: Respond,
  savedChanges?: string,
  Screen = CharacterSkillRatesScreen,
  detail = characterDetailFixture('dealer'),
  scores: EquipmentSimulation = { baseline: null, simulated: null }
): Promise<CharacterDetailView> {
  const { serverId, characterId } = detail.character
  server.use(
    http.get(characterUrl({ serverId, characterId }), () => HttpResponse.json(detail)),
    http.post(simulationUrl({ serverId, characterId }), async ({ request }) => {
      equipmentBodies.push((await request.json()) as SimulationBody)

      return HttpResponse.json({ ...scores, fame: NO_FAME })
    }),
    skillDescriptionsRoute(detail),
    skillRatesRoute(detail, (body) => {
      bodies.push(body)

      return respond(body)
    })
  )
  await act(async () =>
    root.render(
      <TestRouter>
        <TestQueryClient>
          <TopLoadingProvider>
            <Screen
              serverId={serverId}
              characterId={characterId}
              savedChanges={savedChanges}
              onChangesSave={(changes) => {
                saved = changes
              }}
            />
          </TopLoadingProvider>
        </TestQueryClient>
      </TestRouter>
    )
  )

  return detail
}

it('공유한 변경을 열면 장비 점수 오른쪽에 솔플 점수를 두고 바꾼 값 옆에 증감을 표시한다', async () => {
  await render(
    skillRatesResponse(),
    WEAPON_CHANGED,
    CharacterSkillRatesScreen,
    characterDetailFixture('dealer'),
    {
      baseline: simulationScore('equipment', { value: 8000 }),
      simulated: simulationScore('equipment', { value: 9000 }),
      solo: { baseline: 2600, simulated: 2510 }
    }
  )

  const solo = () =>
    container.querySelector('section[aria-label="장비"] + section[aria-label="솔플"]')
  await expect.poll(() => solo()?.textContent).toBe('솔플2,510-90')
  expect(solo()?.previousElementSibling?.textContent).toBe('장비9,000+1,000')
  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('20,303'))

  const reset = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === '초기화'
  )
  await act(async () => reset!.click())
  expect(solo()?.textContent).toBe('솔플2,600')
  expect(solo()?.previousElementSibling?.textContent).toBe('장비8,000')
  expect(textsOf('세례의 불길')).toMatchObject({ 퍼쿨: '22,333', 변화: '' })
  expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(1)
})

it('솔플 점수가 없는 응답에서도 장비 점수를 표시하고 차이가 0이면 생략한다', async () => {
  const score = simulationScore('equipment', { value: 8000 })
  await render(
    skillRatesResponse(),
    undefined,
    CharacterSkillRatesScreen,
    characterDetailFixture('dealer'),
    {
      baseline: score,
      simulated: score
    }
  )

  await expect
    .poll(() => container.querySelector('section[aria-label="장비"]')?.textContent)
    .toBe('장비8,000')
  expect(container.querySelector('section[aria-label="솔플"]')).toBeNull()
})

function panel(): HTMLElement {
  const heading = [...container.querySelectorAll('h2')].find(
    (candidate) => candidate.textContent === '스킬 퍼쿨'
  )
  const section = heading?.closest('section')
  expect(section).toBeDefined()

  return section!
}

function headings(): string[] {
  return [...panel().querySelectorAll('thead th')].map((cell) => cell.textContent ?? '')
}

function cellsOf(skillName: string): Record<string, HTMLTableCellElement> {
  const row = [...panel().querySelectorAll('tbody tr')].find(
    (candidate) => candidate.querySelector('td [data-skill-name]')?.textContent === skillName
  )

  expect(row, skillName).toBeDefined()
  const cells = [...row!.querySelectorAll('td')]

  return Object.fromEntries(HEADINGS.map((heading, index) => [heading, cells[index]!]))
}

function textsOf(skillName: string): Record<string, string> {
  const cells = cellsOf(skillName)

  return Object.fromEntries(HEADINGS.map((heading) => [heading, cells[heading]?.textContent ?? '']))
}

function skillOrder(): string[] {
  return [...panel().querySelectorAll('tbody tr')].map(
    (row) => row.querySelector('td [data-skill-name]')?.textContent ?? ''
  )
}

async function sortBy(label: string): Promise<void> {
  const button = [...panel().querySelectorAll<HTMLButtonElement>('thead button')].find(
    (candidate) => candidate.textContent === label
  )

  expect(button, label).toBeDefined()
  await act(async () => button!.click())
}

it('스킬 퍼쿨 화면은 장비 시뮬레이터 화면에 지금 장비의 퍼쿨 표를 더한다', async () => {
  await render(skillRatesResponse())

  await vi.waitFor(() => expect(panel().querySelectorAll('tbody tr')).toHaveLength(3))
  expect(container.querySelector('h1')?.textContent).toBe('스킬 퍼쿨')
  expect(container.querySelector('section[aria-labelledby] h2')?.textContent).toBe('장비')
  expect(bodies).toEqual([{ equipment: [] }])
  expect(headings()).toEqual(HEADINGS)
  expect(panel().querySelector('.section-title')?.textContent).toBe('스킬 퍼쿨낫')
  expect(textsOf('세례의 불길')).toEqual({
    스킬: '세례의 불길12초',
    퍼쿨: '22,333',
    변화: '',
    'SP 효율': '55.8'
  })
  expect(
    cellsOf('세례의 불길').스킬?.querySelector('[role="img"]')?.getAttribute('aria-label')
  ).toBe('세례의 불길')
})

it('장비를 바꾸면 바꾼 값을 보내고 바꾼 뒤 퍼쿨과 지금 장비에 대한 변화를 보인다', async () => {
  await render(skillRatesResponse(), WEAPON_CHANGED)

  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('20,303'))
  expect(bodies.at(-1)?.equipment.map(({ slotId }) => slotId)).toEqual(['WEAPON'])
  expect(textsOf('세례의 불길')).toMatchObject({
    스킬: '세례의 불길13.2초',
    변화: '-9.1%'
  })
  expect(cellsOf('세례의 불길').변화?.classList).toContain('text-fg-danger')
  expect(textsOf('성화')).toMatchObject({
    스킬: '성화7.5초',
    퍼쿨: '8,320',
    변화: '+20%'
  })
  expect(cellsOf('성화').스킬?.textContent).not.toContain('Lv')
  expect(cellsOf('성화').변화?.classList).toContain('text-fg-success')
  expect(textsOf('참수')).toMatchObject({
    스킬: '참수412,000%',
    퍼쿨: MISSING_VALUE,
    변화: ''
  })
})

it('장비 점수 응답이 먼저 와도 퍼쿨 표가 다시 계산되는 동안 상단 막대와 기존 퍼쿨을 보인다', async () => {
  const nextRates = Promise.withResolvers<Response>()
  const respond = skillRatesResponse()
  await render((body) => (body.equipment.length === 0 ? respond(body) : nextRates.promise))

  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('22,333'))
  const increase = container.querySelector<HTMLButtonElement>('[aria-label="무기 수치 올리기"]')
  expect(increase).not.toBeNull()
  await act(async () => increase?.click())
  await vi.waitFor(() => {
    expect(equipmentBodies.at(-1)?.equipment).toMatchObject([{ slotId: 'WEAPON', reinforce: 11 }])
    expect(container.querySelector('section[aria-label="장비"][aria-busy]')).toBeNull()
    expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(1)
  })
  expect(panel().querySelector('.loading-line')).toBeNull()
  expect(textsOf('세례의 불길').퍼쿨).toBe('22,333')
  await act(async () =>
    nextRates.resolve(
      HttpResponse.json({
        skillRates: { baseline: skillRatesFixture, simulated: skillRatesSimulatedFixture }
      })
    )
  )
  await vi.waitFor(() => {
    expect(textsOf('세례의 불길').퍼쿨).toBe('20,303')
    expect(container.querySelector('[role="progressbar"]')).toBeNull()
  })
})

it('다음 변경을 기다리는 동안 도착한 퍼쿨 표는 직전 표와 증감을 덮지 않는다', async () => {
  const previous = Promise.withResolvers<Response>()
  const respond = skillRatesResponse()
  await render((body) => (body.equipment[0]?.reinforce === 12 ? previous.promise : respond(body)))
  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('22,333'))
  const increase = container.querySelector<HTMLButtonElement>('[aria-label="무기 수치 올리기"]')!
  await act(async () => increase.click())
  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('20,303'))
  await act(async () => increase.click())
  await vi.waitFor(() => expect(bodies.at(-1)?.equipment[0]?.reinforce).toBe(12))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    await act(async () => increase.click())
    previous.resolve(HttpResponse.json({ skillRates: null }))
    await act(() => vi.advanceTimersByTimeAsync(299))
    expect(textsOf('세례의 불길')).toMatchObject({ 퍼쿨: '20,303', 변화: '-9.1%' })
    expect(panel().getAttribute('aria-busy')).toBe('true')
    expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(1)
    await act(() => vi.advanceTimersByTimeAsync(1))
  } finally {
    vi.useRealTimers()
  }
  await vi.waitFor(() => expect(container.querySelector('[role="progressbar"]')).toBeNull())
  expect(bodies.at(-1)?.equipment[0]?.reinforce).toBe(13)
  expect(textsOf('세례의 불길')).toMatchObject({ 퍼쿨: '20,303', 변화: '-9.1%' })
})

it('계산 내역이 있는 스킬의 아이콘에 마우스를 올리면 바꾼 장비의 계산 영수증을 보인다', async () => {
  await render(skillRatesResponse(), WEAPON_CHANGED)
  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('20,303'))
  const icon = cellsOf('세례의 불길').스킬!.querySelector('[role="img"]')!.parentElement!

  // Base UI Tooltip은 trigger의 mouseenter를 직접 듣는다.
  await act(async () => {
    icon.dispatchEvent(new MouseEvent('mouseenter'))
  })

  await vi.waitFor(() =>
    expect(document.querySelector('.tooltip-receipt')?.textContent).toContain('268,000 ÷ 13.200')
  )
})

it('착용 무기가 없어 지금 표가 없으면 바꾼 뒤 퍼쿨만 보이고 변화 칸은 비운다', async () => {
  await render(
    () =>
      HttpResponse.json({ skillRates: { baseline: null, simulated: skillRatesSimulatedFixture } }),
    WEAPON_CHANGED
  )

  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('20,303'))
  expect(textsOf('세례의 불길').변화).toBe('')
  expect(panel().querySelector('[role="alert"]')).toBeNull()
})

it('바꾼 장비로 계산하지 못하면 실패 문구와 함께 지금 장비의 표를 보인다', async () => {
  await render(skillRatesResponse(null), WEAPON_CHANGED)

  await vi.waitFor(() =>
    expect(panel().querySelector('[role="alert"]')?.textContent).toBe(
      '바꾼 장비로 퍼쿨을 계산하지 못했습니다.'
    )
  )
  expect(textsOf('세례의 불길')).toMatchObject({ 퍼쿨: '22,333', 변화: '' })
})

it('묶음에 레벨별 SP가 없는 스킬은 SP 효율 칸이 비고, 기본 레벨이 있는 스킬은 그 레벨까지의 SP를 빼고 계산한다', async () => {
  await render(skillRatesResponse())

  await vi.waitFor(() => expect(textsOf('성화')['SP 효율']).toBe(MISSING_VALUE))

  await act(async () => root.unmount())
  root = createRoot(container)
  server.use(...skillWindowHandlers([skillRatesBaseLevelCatalogFixture]))
  await render(skillRatesResponse())

  await vi.waitFor(() => expect(textsOf('세례의 불길')['SP 효율']).toBe('111.7'))
})

it('처음에는 퍼쿨 내림차순이고, 변화로 정렬하면 행 순서가 바뀌며 값이 없는 행은 맨 아래로 간다', async () => {
  await render(skillRatesResponse(), WEAPON_CHANGED)

  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('20,303'))
  expect(skillOrder()).toEqual(['세례의 불길', '성화', '참수'])
  expect(panel().querySelector('th[aria-sort]')?.textContent).toBe('퍼쿨')

  await sortBy('변화')
  expect(skillOrder()).toEqual(['성화', '세례의 불길', '참수'])
  expect(panel().querySelector('th[aria-sort]')?.textContent).toBe('변화')
})

it('퍼쿨이 가장 높은 행은 증가 색, 가장 낮은 행은 흐린 색이다', async () => {
  await render(skillRatesResponse())

  await vi.waitFor(() => expect(panel().querySelectorAll('tbody tr')).toHaveLength(3))
  expect(cellsOf('세례의 불길').퍼쿨?.classList).toContain('text-game-increase')
  expect(cellsOf('성화').퍼쿨?.classList).toContain('text-fg-subtle')
})

it('skillRates가 null이면 표가 없는 전직 문구를 보인다', async () => {
  await render(unsupportedSkillRates)

  await vi.waitFor(() =>
    expect(panel().querySelector('.state')?.textContent).toBe('퍼쿨 표가 없는 전직입니다.')
  )
  expect(panel().querySelector('table')).toBeNull()
})

it('요청이 실패하면 실패 문구를 보인다', async () => {
  await render(() => apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류'))

  await vi.waitFor(() =>
    expect(panel().querySelector('[role="alert"]')?.textContent).toBe('퍼쿨 표를 받지 못했습니다.')
  )
  expect(panel().querySelector('table')).toBeNull()
})

it('장비 시뮬레이터 탭은 제목을 반복하지 않고 퍼쿨 패널을 표시하거나 요청하지 않는다', async () => {
  await render(skillRatesResponse(), undefined, CharacterSimulatorScreen)

  await vi.waitFor(() => expect(container.querySelector('[aria-label="서약 세트"]')).not.toBeNull())
  expect(container.querySelector('h1')).toBeNull()
  expect([...container.querySelectorAll('h2')].map((heading) => heading.textContent)).not.toContain(
    '스킬 퍼쿨'
  )
  expect(bodies).toEqual([])
})

const FAIRY_OATH_SET = 16202
const FAIRY_OPTIONS = ['페어리 : 노블 엠프레스', '페어리 : 로열가드', '페어리 : 페어리 랜드']

function chipsIn(label: string): HTMLButtonElement[] {
  return [...container.querySelectorAll<HTMLButtonElement>(`[aria-label="${label}"] button`)]
}

function pressedIn(label: string): string | undefined {
  return chipsIn(label).find((chip) => chip.getAttribute('aria-pressed') === 'true')?.textContent
}

async function press(label: string, name: string): Promise<void> {
  const chip = chipsIn(label).find((candidate) => candidate.textContent === name)
  expect(chip, name).toBeDefined()
  await act(async () => chip!.click())
}

async function openSlot(name: string): Promise<void> {
  const picker = () =>
    container.querySelector<HTMLButtonElement>(`[aria-label="${name} 장비 선택"]`)
  await vi.waitFor(() => expect(picker()).not.toBeNull())
  await act(async () => picker()!.click())
}

// 딜러 fixture의 장비는 소울 페어리 세트, 서약은 야망의 용투 세트다.
it('서약 세트를 장비 세트와 같은 세트로 바꾸면 가운데 선택지를 고른 채 선택지를 보이고, 고른 선택지를 퍼쿨 요청과 주소에 싣는다', async () => {
  await render(skillRatesResponse())
  await vi.waitFor(() => expect(selectOf('서약 세트')).not.toBeNull())
  expect(chipsIn('서약 세트 선택지')).toEqual([])

  await pick('서약 세트', '태고의 페어리 서약')
  expect(chipsIn('서약 세트 선택지').map(({ textContent }) => textContent)).toEqual(FAIRY_OPTIONS)
  expect(pressedIn('서약 세트 선택지')).toBe('페어리 : 로열가드')
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], oathSet: FAIRY_OATH_SET }))

  await press('서약 세트 선택지', '페어리 : 페어리 랜드')
  expect(pressedIn('서약 세트 선택지')).toBe('페어리 : 페어리 랜드')
  const changed = {
    equipment: [],
    oathSet: FAIRY_OATH_SET,
    oathSetOption: '페어리 : 페어리 랜드'
  }
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual(changed))

  const shared = saved
  await act(async () => root.unmount())
  root = createRoot(container)
  bodies = []
  await render(skillRatesResponse(), shared)
  await vi.waitFor(() => expect(bodies).toEqual([changed]))
})

it('같은 서약 세트를 다시 누르면 고른 선택지를 두고, 다른 서약 세트로 바꾸면 지우고 감춘다', async () => {
  await render(skillRatesResponse())
  await vi.waitFor(() => expect(selectOf('서약 세트')).not.toBeNull())
  await pick('서약 세트', '태고의 페어리 서약')
  await press('서약 세트 선택지', '페어리 : 페어리 랜드')
  await pick('서약 세트', '태고의 페어리 서약')
  expect(pressedIn('서약 세트 선택지')).toBe('페어리 : 페어리 랜드')
  expect(saved).toBeDefined()

  await pick('서약 세트', '야망의 용투 서약')

  expect(chipsIn('서약 세트 선택지')).toEqual([])
  expect(saved).toBeUndefined()
})

it('선택지가 없던 때의 주소는 가운데 선택지로 열고, 고를 수 없는 선택지가 든 주소는 그 선택지만 버린다', async () => {
  const oath = { ...NO_CHANGES.oath, set: FAIRY_OATH_SET }
  const { oathSetOption: _added, ...old } = { ...NO_CHANGES, oath }
  const addresses = [
    toBase64Url(JSON.stringify(old)),
    encodeChanges({ ...NO_CHANGES, oath, oathSetOption: '황금 : 끝나지 않는 꿈' })
  ]

  for (const address of addresses) {
    bodies = []
    await render(skillRatesResponse(), address)
    await vi.waitFor(() => expect(bodies).toEqual([{ equipment: [], oathSet: FAIRY_OATH_SET }]))
    await act(async () => root.unmount())
    root = createRoot(container)
  }
})

it('장비 시뮬레이터 화면에는 서약 세트 선택지가 없다', async () => {
  await render(skillRatesResponse(), undefined, CharacterSimulatorScreen)
  await vi.waitFor(() => expect(selectOf('서약 세트')).not.toBeNull())
  await pick('서약 세트', '태고의 페어리 서약')
  await vi.waitFor(() =>
    expect(equipmentBodies.at(-1)).toEqual({ equipment: [], oathSet: FAIRY_OATH_SET })
  )
  expect(container.querySelector('[aria-label="서약 세트 선택지"]')).toBeNull()
})

function selectOf(label: string): HTMLElement | null {
  return container.querySelector(`[role="combobox"][aria-label="${label}"]`)
}

// 닫힌 Select도 trigger가 focus를 받으면 숨긴 선택지를 미리 그리므로, 연 trigger가 가리키는 목록에서만 찾는다.
async function openSelect(label: string): Promise<HTMLElement[]> {
  const trigger = selectOf(label)!

  await act(async () => trigger.click())
  const listbox = document.getElementById(trigger.getAttribute('aria-controls') ?? '')
  expect(listbox, label).not.toBeNull()

  return [...listbox!.querySelectorAll<HTMLElement>('[role="option"]')]
}

async function pick(label: string, name: string): Promise<void> {
  const options = await openSelect(label)
  const option = options.find((candidate) => candidate.textContent === name)
  expect(option, name).toBeDefined()
  await act(async () => option!.click())
}

// 딜러 fixture는 진의 9단계를 모두 올렸고 1~3단계는 쿨타임 감소, 4단계는 최종 데미지, 5~9단계는 이동속도다.
const WORN_UPGRADE = [
  '고요한 호흡',
  '자애의 마음',
  '내면의 조율',
  '신념의 대가',
  '이어진 걸음',
  '영원의 궤적',
  '만물의 흐름',
  '순례자의 길',
  '진리 도달'
].map((option, index) => ({ step: index + 1, option }))

it('묵언의 진의는 해금한 1~9단계의 선택지를 보이고, 고른 선택지를 퍼쿨 요청과 주소에 싣는다', async () => {
  await render(skillRatesResponse())
  await vi.waitFor(() => expect(selectOf('첫 번째 진의 선택지')).not.toBeNull())

  expect(selectOf('첫 번째 진의 선택지')?.textContent).toBe('쿨타임 감소')
  expect(selectOf('네 번째 진의 선택지')?.textContent).toBe('최종 데미지')
  expect(selectOf('다섯 번째 진의 선택지')?.textContent).toBe('이동속도')

  const firstOptions = await openSelect('첫 번째 진의 선택지')
  const firstNames = firstOptions.map(({ textContent }) => textContent)
  expect(firstNames).toEqual(['최종 데미지', '쿨타임 감소', '서약 포인트'])
  await act(async () => firstOptions[0]!.click())
  await pick('두 번째 진의 선택지', '서약 포인트')
  const lateOptions = await openSelect('다섯 번째 진의 선택지')
  expect(lateOptions.map(({ textContent }) => textContent)).toEqual(['이동속도', '범위', '방어력'])
  await act(async () => lateOptions[1]!.click())

  expect(selectOf('첫 번째 진의 선택지')?.textContent).toBe('최종 데미지')
  const oathUpgrade = [
    { step: 1, option: '강인한 통찰' },
    { step: 2, option: '자비의 맹세' },
    ...WORN_UPGRADE.slice(2, 4),
    { step: 5, option: '숭고한 동행' },
    ...WORN_UPGRADE.slice(5)
  ]

  const changed = { equipment: [], oathUpgrade }
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual(changed))

  const shared = saved
  await act(async () => root.unmount())
  root = createRoot(container)
  bodies = []
  await render(skillRatesResponse(), shared)
  await vi.waitFor(() => expect(bodies).toEqual([changed]))
})

it('스킬 퍼쿨에서 진의 선택지를 바꿔도 적용 전 태초 개수와 나머지 등급을 유지한다', async () => {
  await render(skillRatesResponse())
  await vi.waitFor(() => expect(selectOf('첫 번째 진의 선택지')).not.toBeNull())
  await act(async () =>
    container.querySelector<HTMLElement>('[aria-label="태초 개수 내리기"]')!.click()
  )
  await pick('나머지 등급', '레전더리')
  await pick('첫 번째 진의 선택지', '최종 데미지')
  expect(selectOf('첫 번째 진의 선택지')?.textContent).toBe('최종 데미지')
  expect(container.querySelector<HTMLInputElement>('[aria-label="태초 개수"]')?.value).toBe('2')
  expect(selectOf('나머지 등급')?.textContent).toBe('레전더리')
})

it('진의 해금을 풀면 그 단계의 선택지를 감춘다', async () => {
  await render(skillRatesResponse())
  await vi.waitFor(() => expect(selectOf('첫 번째 진의 선택지')).not.toBeNull())
  const second = container.querySelector<HTMLElement>('[aria-label="진의 2단계"]')

  await act(async () => second!.click())

  expect(selectOf('두 번째 진의 선택지')).not.toBeNull()
  expect(selectOf('세 번째 진의 선택지')).toBeNull()
})

const TITLE_LEVELS = '칭호 플래티넘 레벨'
const WEAPON_AVATAR_LEVELS = '레어 무기 아바타 레벨'

function withTitle(itemName: string): CharacterDetailView {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'TITLE' ? { ...item, itemId: 'f'.repeat(32), itemName } : item
  )

  return { ...detail, equipment: { ...detail.equipment, equipment } }
}

function withRareWeaponAvatar(): CharacterDetailView {
  const detail = characterDetailFixture('dealer')
  const avatar = detail.avatar.map((item) =>
    item.slotId === 'WEAPON'
      ? { ...item, itemName: '레어 무기 클론 아바타[75Lv]', itemRarity: '레어' }
      : item
  )

  return { ...detail, avatar }
}

// 딜러 fixture의 칭호는 프로스트의 전설 플래티넘[35Lv]이다.
it('칭호의 플래티넘 레벨을 바꾸면 퍼쿨 요청과 주소에 싣고, 착용한 레벨로 되돌리면 뺀다', async () => {
  await render(skillRatesResponse())
  await openSlot('칭호')

  expect(pressedIn(TITLE_LEVELS)).toBe('35Lv')
  expect(chipsIn(TITLE_LEVELS).map(({ textContent }) => textContent)).toEqual(
    [30, 35, 40, 45, 50, 60, 70, 75, 80, 85, 95, 100].map((level) => `${level}Lv`)
  )

  await press(TITLE_LEVELS, '75Lv')

  const changed = { equipment: [], platinumLevels: { title: 75 } }
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual(changed))
  expect(pressedIn(TITLE_LEVELS)).toBe('75Lv')
  expect(container.querySelector('[aria-label="칭호 장비 선택"]')?.textContent).toContain('75Lv')
  const shared = saved

  await press(TITLE_LEVELS, '35Lv')
  expect(pressedIn(TITLE_LEVELS)).toBe('35Lv')
  expect(saved).toBeUndefined()

  await act(async () => root.unmount())
  root = createRoot(container)
  bodies = []
  await render(skillRatesResponse(), shared)
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual(changed))
})

it('플래티넘 칭호를 다른 플래티넘 칭호로 바꾸면 착용한 레벨을 유지한다', async () => {
  const detail = withTitle('진정한 각성을 이룬 자 플래티넘[60Lv]')
  await render(skillRatesResponse(), undefined, CharacterSkillRatesScreen, detail)
  await openSlot('칭호')

  await vi.waitFor(() => expect(chipsIn('칭호 교체').length).toBeGreaterThan(1))
  const next = chipsIn('칭호 교체').find(({ textContent }) =>
    textContent?.includes('프로스트의 전설 플래티넘')
  )
  await act(async () => next!.click())

  expect(pressedIn(TITLE_LEVELS)).toBe('60Lv')
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      title: TITLE_FINAL_PLATINUM,
      platinumLevels: { title: 60 }
    })
  )
})

it('이름에 레벨이 없는 칭호와 크리쳐에는 플래티넘 레벨이 없다', async () => {
  const detail = withTitle('군자의 사계')
  await render(skillRatesResponse(), undefined, CharacterSkillRatesScreen, detail)

  await openSlot('칭호')
  expect(chipsIn(TITLE_LEVELS)).toEqual([])

  await openSlot('크리쳐')
  expect(chipsIn('크리쳐 플래티넘 레벨')).toEqual([])
})

it('크리쳐의 플래티넘 레벨을 바꾸면 퍼쿨 요청에 싣는다', async () => {
  const detail = characterDetailFixture('dealer')
  const creature = { ...detail.creature!, itemName: '순백의 옵타티오[75Lv]' }
  await render(skillRatesResponse(), undefined, CharacterSkillRatesScreen, { ...detail, creature })
  await openSlot('크리쳐')
  expect(pressedIn('크리쳐 플래티넘 레벨')).toBe('75Lv')

  await press('크리쳐 플래티넘 레벨', '80Lv')

  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({ equipment: [], platinumLevels: { creature: 80 } })
  )
})

it('착용한 레어 무기 아바타의 레벨을 바꾸면 퍼쿨 요청에 싣고 아바타 줄에 보인다', async () => {
  await render(skillRatesResponse(), undefined, CharacterSkillRatesScreen, withRareWeaponAvatar())
  await vi.waitFor(() => expect(chipsIn('아바타')).toHaveLength(2))
  expect(pressedIn(WEAPON_AVATAR_LEVELS)).toBe('75Lv')
  expect(chipsIn(WEAPON_AVATAR_LEVELS).map(({ textContent }) => textContent)).toEqual(
    [40, 45, 60, 70, 75, 80].map((level) => `${level}Lv`)
  )

  await press(WEAPON_AVATAR_LEVELS, '45Lv')

  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({ equipment: [], platinumLevels: { weaponAvatar: 45 } })
  )
  expect(
    container.querySelector('[aria-label="아바타"]')?.closest('section')?.textContent
  ).toContain('레어 무기 아바타 45Lv')
})

it('레어 무기 아바타를 끼지 않았으면 종결 아바타로 바꿨을 때만 레벨을 고르고, 착용 아바타로 되돌리면 고른 레벨을 지운다', async () => {
  await render(skillRatesResponse())
  await vi.waitFor(() => expect(chipsIn('아바타')).toHaveLength(2))
  expect(chipsIn(WEAPON_AVATAR_LEVELS)).toEqual([])

  await press('아바타', '종결 아바타와 엠블렘')
  expect(pressedIn(WEAPON_AVATAR_LEVELS)).toBeUndefined()
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], avatarPreset: 'best' }))

  await press(WEAPON_AVATAR_LEVELS, '80Lv')
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      avatarPreset: 'best',
      platinumLevels: { weaponAvatar: 80 }
    })
  )

  await press('아바타', '현재 착용 아바타')
  expect(chipsIn(WEAPON_AVATAR_LEVELS)).toEqual([])
  expect(saved).toBeUndefined()
})

it('고른 무기 아바타 레벨을 다시 누르면 고르기 전으로 돌아간다', async () => {
  await render(skillRatesResponse())
  await vi.waitFor(() => expect(chipsIn('아바타')).toHaveLength(2))
  await press('아바타', '종결 아바타와 엠블렘')
  const beforeLevel = saved

  await press(WEAPON_AVATAR_LEVELS, '80Lv')
  expect(saved).not.toBe(beforeLevel)

  await press(WEAPON_AVATAR_LEVELS, '80Lv')
  expect(pressedIn(WEAPON_AVATAR_LEVELS)).toBeUndefined()
  expect(saved).toBe(beforeLevel)
})

it('레벨을 바꾼 플래티넘 칭호를 레벨이 없는 칭호로 바꾸면 바꾼 레벨을 지운다', async () => {
  await render(skillRatesResponse())
  await openSlot('칭호')
  await press(TITLE_LEVELS, '75Lv')

  const next = chipsIn('칭호 교체').find(({ textContent }) => textContent?.includes('군자의 사계'))
  await act(async () => next!.click())

  expect(chipsIn(TITLE_LEVELS)).toEqual([])
  expect(saved).toBe(encodeChanges({ ...NO_CHANGES, slotItems: { title: TITLE_FINAL } }))
})

it('플래티넘 레벨이 없던 때의 주소와 고를 수 없는 레벨이 든 주소는 착용한 레벨로 연다', async () => {
  const { platinumLevels, ...old } = { ...NO_CHANGES, avatarPreset: 'best' as const }
  const addresses = [
    toBase64Url(JSON.stringify(old)),
    encodeChanges({ ...old, platinumLevels: { ...platinumLevels, title: 41 } })
  ]

  for (const address of addresses) {
    bodies = []
    await render(skillRatesResponse(), address)
    await vi.waitFor(() => expect(bodies).toEqual([{ equipment: [], avatarPreset: 'best' }]))
    await act(async () => root.unmount())
    root = createRoot(container)
  }
})

it('장비 시뮬레이터 화면에는 플래티넘 레벨과 레어 무기 아바타 레벨이 없다', async () => {
  await render(skillRatesResponse(), undefined, CharacterSimulatorScreen, withRareWeaponAvatar())

  const title = () => container.querySelector<HTMLButtonElement>('[aria-label="칭호 장비 선택"]')
  await vi.waitFor(() => expect(title()?.textContent).toBe('프로스트의 전설 플래티넘'))
  await act(async () => title()!.click())
  expect(chipsIn(TITLE_LEVELS)).toEqual([])
  expect(title()?.textContent).not.toContain('Lv')

  const avatar = container.querySelector('[aria-label="아바타 프리셋"]')
  expect(avatar?.textContent).toContain('현재 착용')
  expect(container.querySelector(`[aria-label="${WEAPON_AVATAR_LEVELS}"]`)).toBeNull()
})

it('플래티넘 레벨은 장비 점수 요청에 싣지 않는다', async () => {
  const platinumLevels = { title: 75, creature: null, weaponAvatar: 80 }
  const address = encodeChanges({ ...NO_CHANGES, avatarPreset: 'best', platinumLevels })

  for (const Screen of [CharacterSkillRatesScreen, CharacterSimulatorScreen]) {
    equipmentBodies = []
    await render(skillRatesResponse(), address, Screen)
    await vi.waitFor(() =>
      expect(equipmentBodies).toEqual([{ equipment: [], avatarPreset: 'best' }])
    )
    await act(async () => root.unmount())
    root = createRoot(container)
  }
})

it('자동 공격과 사용 공격을 별도 행으로 비교하고 합계를 중복으로 보이지 않는다', async () => {
  const first = skillRatesSimulatedFixture.rows.find((row) => row.name === '세례의 불길')!
  const rates = (changed: boolean) => ({
    ...skillRatesSimulatedFixture,
    rows: [first],
    bossDamage: {
      version: '1',
      name: '합성 보스',
      estimated: true,
      maxHp: 100000,
      incompleteEquipment: true,
      rows: [
        {
          skillId: first.skillId,
          kind: 'automatic',
          seconds: 10,
          coefficient: 20000,
          perCooldown: 2000,
          damage: changed ? 1200 : 1000
        },
        {
          skillId: first.skillId,
          kind: 'cast',
          seconds: changed ? 32 : 40,
          coefficient: 40000,
          perCooldown: changed ? 1250 : 1000,
          damage: changed ? 800 : 1000
        }
      ]
    }
  })
  await render(
    () => HttpResponse.json({ skillRates: { baseline: rates(false), simulated: rates(true) } }),
    WEAPON_CHANGED
  )
  const rows = () =>
    Array.from(container.querySelectorAll('table[aria-label] tbody tr'))
      .filter((row) => row.textContent?.includes('세례의 불길'))
      .map((row) => Array.from(row.querySelectorAll('td'), (cell) => cell.textContent))
  await vi.waitFor(() => expect(rows()).toHaveLength(2))
  expect(rows()[0]?.slice(0, 3)).toEqual(['세례의 불길자동 공격 10초', '2,000', ''])
  expect(rows()[1]?.slice(0, 3)).toEqual(['세례의 불길사용 1회 (쿨 32초)', '1,250', '+25%'])
  const show = async (name: string) => {
    const option = Array.from(container.querySelectorAll('label,button,[role=radio]')).find(
      (el) => el.textContent === name
    )
    expect(option).toBeDefined()
    await act(async () => (option as HTMLElement).click())
  }
  await show('보스 데미지')
  await vi.waitFor(() => expect(container.textContent).toContain('합성 보스'))
  const toggle = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === '장비점수 기준 버프, 평상시'
  )!
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(container.textContent).not.toContain('최고 속성 강화, 크리티컬 확정')
  const arrow = toggle.querySelector(':scope > .motion-chevron-tree')
  expect(arrow).not.toBeNull()
  const bossRows = rows()

  await act(async () => toggle.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(toggle.hasAttribute('data-panel-open')).toBe(true)
  expect(toggle.querySelector(':scope > .motion-chevron-tree')).toBe(arrow)
  const summary = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
  expect(summary?.textContent).toContain('최고 속성 강화, 크리티컬 확정')
  expect(summary?.textContent).toContain('일부 장비 스킬 옵션 제외')
  expect(rows().map((r) => r.slice(2))).toEqual([
    ['1.2%', '+20%'],
    ['0.8%', '-20%']
  ])

  await act(async () => toggle.click())
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(toggle.hasAttribute('data-panel-open')).toBe(false)
  expect(toggle.querySelector(':scope > .motion-chevron-tree')).toBe(arrow)
  await expect.poll(() => summary?.isConnected).toBe(false)
  expect(rows()).toEqual(bossRows)
  await show('스킬 퍼쿨')
  expect(rows()).toHaveLength(2)
  expect(rows()[1]?.[2]).toBe('+25%')
})
