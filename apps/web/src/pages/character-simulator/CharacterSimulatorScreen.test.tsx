// @vitest-environment jsdom
import {
  type EquipmentVariantSlot,
  equipmentSets,
  equipmentVariantsOf,
  oathCrystalVariantsOf,
  type OathUpgradeKind,
  oathUpgradeSteps,
  oathVariantOf,
  oathVariantsOf
} from '@dfragon/lib/equipment-variants'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import {
  type CharacterCardScore,
  type CharacterDetailView,
  rarityTextClasses
} from '#entities/character'
import { oathCatalogFixture } from '#entities/catalog/api/oath-catalog.fixture'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import {
  apiFailure,
  characterUrl,
  loadingResponse
} from '#entities/character-detail/api/character-detail.handlers'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { TopLoadingProvider } from '#shared/ui/TopLoadingBar'
import { server } from '#testing/test-support/msw-server'
import { toneClassesOf } from '#testing/test-support/score-tone-class'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { storyItemDetail } from '#widgets/item-tooltip/api/item-detail.fixture'
import { ITEM_DETAIL_URL, itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import {
  AURA_FINAL,
  CREATURE_SEMI,
  DEALER_PANTS_FINAL,
  DEALER_PANTS_WORN,
  enchantOptionsFixture,
  TITLE_BARRACKS,
  TITLE_FINAL,
  TITLE_SEMI
} from './api/enchant-options.fixture'
import { conversionPricesHandlers } from './api/conversion-prices.handlers'
import { ENCHANT_OPTIONS_URL, enchantOptionsHandlers } from './api/enchant-options.handlers'
import { simulationScore, withSwitchingEquipment } from './api/simulation.fixture'
import { simulationUrl } from './api/simulation.handlers'
import { CharacterSimulatorScreen } from './CharacterSimulatorScreen'
import { NO_CHANGES, type SimulationBody } from './model/simulator-draft'
import { encodeChanges } from './model/simulator-share'

const NO_FAME = { baseline: null, simulated: null }

type Respond = (body: SimulationBody) => Response | Promise<Response>

const BASELINE = 1_000_000

let container: HTMLDivElement
let root: Root
let bodies: SimulationBody[]

beforeEach(() => {
  server.use(
    ...skillWindowHandlers([]),
    oathCatalogHandlers.notUploaded,
    conversionPricesHandlers.prices,
    ...enchantOptionsHandlers.options()
  )
  bodies = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

function identityOf({ character }: CharacterDetailView) {
  return { serverId: character.serverId, characterId: character.characterId }
}

function score(value: number, calculator: CharacterCardScore['calculator'] = 'equipment') {
  return simulationScore(calculator, { value })
}

const SLOT_ITEM_POINTS = 1_000
const TUNE_POINTS = 10_000
const VARIANT_POINTS = 100_000
const POTENCY_POINTS = 1_000_000
const RELEASE_POINTS = 10_000_000
const KEPT_ITEM = { variantId: null, tune: null, potency: null, release: null }

// 바꾼 부위의 강화 수치 합, 고른 칭호, 크리쳐, 오라, 장비 세트, 서약 세트, 서약 본체마다 1,000점, 요청한 조율 단계마다
// 10,000점, 바꾼 아이템과 결정마다 100,000점, 정밀도마다 1,000,000점, 해방 수치마다 10,000,000점을 더해, 어떤 요청에 대한
// 응답인지 화면 숫자로 구분한다.
function scoresFor({ equipment, oath = [], ...chosen }: SimulationBody): Response {
  const equipmentPoints = equipment.reduce(
    (sum, { reinforce, variantId, tune, potency, release }) =>
      sum +
      reinforce +
      (variantId !== null ? VARIANT_POINTS : 0) +
      (tune ?? 0) * TUNE_POINTS +
      (potency ?? 0) * POTENCY_POINTS +
      (release ?? 0) * RELEASE_POINTS,
    0
  )
  const oathPoints = oath.reduce(
    (sum, { tune, variantId }) =>
      sum + (tune ?? 0) * TUNE_POINTS + (variantId !== null ? VARIANT_POINTS : 0),
    0
  )
  const added = equipmentPoints + oathPoints + Object.keys(chosen).length * SLOT_ITEM_POINTS

  return HttpResponse.json({
    baseline: score(BASELINE),
    simulated: score(BASELINE + added),
    fame: NO_FAME
  })
}

type SavedChangesProps = Readonly<{
  savedChanges?: string
  onChangesSave?: (saved: string | undefined) => void
}>

async function render(
  detail: CharacterDetailView,
  respond: Respond = scoresFor,
  detailResponse: () => Response | Promise<void> = () => HttpResponse.json(detail),
  saved: SavedChangesProps = {}
): Promise<void> {
  const identity = identityOf(detail)
  server.use(
    http.get(characterUrl(identity), detailResponse),
    http.post(simulationUrl(identity), async ({ request }) => {
      const body = (await request.json()) as SimulationBody
      bodies.push(body)

      return respond(body)
    })
  )
  await act(async () =>
    root.render(
      <TestRouter>
        <TestQueryClient>
          <TopLoadingProvider>
            <CharacterSimulatorScreen
              serverId={identity.serverId}
              characterId={identity.characterId}
              savedChanges={saved.savedChanges}
              onChangesSave={saved.onChangesSave}
            />
          </TopLoadingProvider>
        </TestQueryClient>
      </TestRouter>
    )
  )
}

// 조작 패널(aside)도 "장비 세트"처럼 고른 줄의 이름을 가지므로 패널을 뺀 컨트롤에서 찾는다.
function control(label: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(`:not(aside)[aria-label="${label}"]`)
  expect(found, label).not.toBeNull()

  return found!
}

function windowSection(title: string): HTMLElement | null {
  const section = [...container.querySelectorAll('section')].find(
    (candidate) =>
      document.getElementById(candidate.getAttribute('aria-labelledby') ?? '')?.textContent ===
      title
  )

  if (section === undefined) {
    return null
  }

  return section
}

// aria-labelledby로 이어 둔 제목을 읽어, 제목과 이어지지 않은 구획은 빠진다.
function windowSectionTitles(): (string | null | undefined)[] {
  return [...container.querySelectorAll('section[aria-labelledby]')].map(
    (section) => document.getElementById(section.getAttribute('aria-labelledby')!)?.textContent
  )
}

function itemButton(slotName: string) {
  return control(slotName === '세트' ? '장비 세트 선택' : `${slotName} 장비 선택`)
}

async function choose(slotName: string): Promise<void> {
  await act(async () => itemButton(slotName).click())
}

async function chooseEnchant(slotName: string): Promise<void> {
  await act(async () => control(`${slotName} 마법부여 선택`).click())
}

async function chooseCrystal(displayNo: number): Promise<void> {
  await act(async () => buttonsIn('광휘 결정')[displayNo - 1]!.click())
}

function numberValue(label: string): string {
  return (control(label) as HTMLInputElement).value
}

function buttonsIn(label: string): HTMLButtonElement[] {
  return [...control(label).querySelectorAll<HTMLButtonElement>('button')]
}

function buttonNames(label: string): string[] {
  return buttonsIn(label).map((button) =>
    label.endsWith('교체')
      ? button.textContent || button.getAttribute('aria-label') || ''
      : (button.textContent ?? '')
  )
}

function pressedButton(label: string): HTMLButtonElement | null {
  return control(label).querySelector<HTMLButtonElement>('button[aria-pressed="true"]')
}

function slotItemList(label: string) {
  const list = document.querySelector<HTMLElement>(`[role="listbox"][aria-label="${label}"]`)
  expect(list, label).not.toBeNull()

  return list!
}

function slotItemOptions(label: string) {
  return [...slotItemList(label).querySelectorAll<HTMLElement>('[role="option"]')]
}

function slotItemNames(label: string) {
  return slotItemOptions(label).map((option) => option.getAttribute('aria-label'))
}

function selectedSlotItem(label: string) {
  const selected = slotItemOptions(label).find(
    (option) => option.getAttribute('aria-selected') === 'true'
  )
  expect(selected, label).toBeDefined()

  return selected!
}

function slotItemOption(label: string, name: string) {
  const found = slotItemOptions(label).find((option) => option.getAttribute('aria-label') === name)
  expect(found, name).toBeDefined()

  return found!
}

async function pressSlotItem(label: string, name: string): Promise<void> {
  await act(async () => slotItemOption(label, name).click())
}

function pressedIn(label: string): string | null {
  const pressed = pressedButton(label)

  if (pressed === null) {
    return null
  }

  return pressed.textContent || pressed.getAttribute('aria-label')
}

async function press(label: string, name: string): Promise<void> {
  const button = buttonsIn(label).find((candidate) =>
    (candidate.textContent || candidate.getAttribute('aria-label'))?.startsWith(name)
  )
  expect(button, name).toBeDefined()
  await act(async () => button!.click())
}

async function openSelect(label: string) {
  const trigger = control(label)
  await act(async () => trigger.click())
  const list = document.getElementById(trigger.getAttribute('aria-controls') ?? '')
  expect(list, label).not.toBeNull()

  return [...list!.querySelectorAll<HTMLElement>('[role="option"]')]
}

async function pick(label: string, option: string): Promise<void> {
  const options = await openSelect(label)
  const item = options.find((candidate) => candidate.textContent?.startsWith(option))
  expect(item, option).toBeDefined()
  await act(async () => item!.click())
}

function reinforceOf(slotLabel: string): string {
  return (control(`${slotLabel} 수치`) as HTMLInputElement).value
}

async function step(label: string, times: number): Promise<void> {
  for (let count = 0; count < times; count++) {
    await act(async () => control(label).click())
  }
}

function panel(label = '장비 점수'): HTMLElement {
  return container.querySelector<HTMLElement>(`section[aria-label="${label}"]`)!
}

function scoreRows(label?: string) {
  const value = panel(label)?.querySelector('.stat-value')
  const delta = value?.nextElementSibling

  return [value?.textContent, delta?.textContent ?? null]
}

function scoreValue(rowLabel: '변경 후' | '차이', label?: string): HTMLElement {
  const value = panel(label).querySelector<HTMLElement>('.stat-value')!

  if (rowLabel === '변경 후') {
    return value
  }

  return value.nextElementSibling!.querySelector('span')!
}

function resetButton(): HTMLButtonElement {
  return [...container.querySelectorAll('button')].find(
    (button) => button.textContent === '초기화'
  )!
}

async function waitForScores(rows: (string | null)[], label?: string): Promise<void> {
  await expect
    .poll(() => panel(label) !== null && scoreRows(label), { timeout: 2_000 })
    .toEqual(rows)
}

it('열면 착용한 장비의 수치, 증폭, 마법부여를 기본값으로 두고 바꾼 것 없이 원본 점수를 받는다', async () => {
  const initialScore = Promise.withResolvers<Response>()
  await render(characterDetailFixture('dealer'), () => initialScore.promise)

  await vi.waitFor(() => {
    expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(1)
    expect(panel()?.getAttribute('aria-busy')).toBe('true')
    expect(panel()?.querySelector('[role="status"]')?.textContent).toBe('계산 중')
    expect(panel()?.querySelector('.loading-line')).toBeNull()
  })
  await act(async () => initialScore.resolve(scoresFor({ equipment: [] })))

  await waitForScores(['1,000,000', null])
  await vi.waitFor(() => expect(container.querySelector('[role="progressbar"]')).toBeNull())
  expect(bodies).toEqual([{ equipment: [] }])
  expect(reinforceOf('무기')).toBe('+10')
  expect(control('무기 강화 방식').textContent).toBe('강화')
  await chooseEnchant('무기')
  expect(pressedIn('무기 마법부여')).toBe('화속성 강화 +15, 명속성 강화 +15착용 중')

  await choose('상의')

  expect(control('상의 수치 내리기').hasAttribute('disabled')).toBe(true)
  expect(control('상의 수치 올리기').hasAttribute('disabled')).toBe(false)

  await choose('귀걸이')

  expect(reinforceOf('귀걸이')).toBe('+8')
  expect(control('귀걸이 강화 방식').textContent).toBe('증폭')

  await choose('칭호')

  expect(container.querySelector('[aria-label="칭호 수치"]')).toBeNull()
  expect(toneClassesOf(scoreValue('변경 후').parentElement!.parentElement!)).toEqual(['dealer'])
  expect(resetButton().disabled).toBe(true)
})

it('값을 바꾸면 바꾼 부위의 상태 전체를 요청하고 상단 점수와 차이를 새 결과로 바꾼다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(['1,000,000', null])

  await step('무기 수치 올리기', 2)
  await pick('무기 강화 방식', '증폭')
  await chooseEnchant('하의')
  await press('하의 마법부여', '최종 데미지 증가 +3%')

  await waitForScores(['1,000,012', '+12'])
  expect(bodies.at(-1)).toEqual({
    equipment: [
      { ...KEPT_ITEM, slotId: 'WEAPON', reinforce: 12, amplified: true, enchantId: null },
      {
        ...KEPT_ITEM,
        slotId: 'PANTS',
        reinforce: 0,
        amplified: false,
        enchantId: DEALER_PANTS_FINAL
      }
    ]
  })
  await choose('무기')

  expect(reinforceOf('무기')).toBe('+12')
  expect(scoreValue('차이').parentElement!.className).toContain('text-fg-success')
  expect(resetButton().disabled).toBe(false)
})

it('공유 링크를 클립보드에 쓴 뒤에만 성공 안내를 한 번 보이고 실패하면 오류를 보인다', async ({
  onTestFinished
}) => {
  const copied = Promise.withResolvers<void>()
  const writeText = vi.fn<Clipboard['writeText']>().mockReturnValueOnce(copied.promise)
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'clipboard')
  })
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  const share = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === '공유'
  )!
  const success = '링크가 복사되었어요'

  await act(async () => share.click())
  expect(writeText).toHaveBeenCalledExactlyOnceWith(window.location.href)
  expect(container.textContent).not.toContain(success)

  await act(async () => copied.resolve())
  const notices = [...container.querySelectorAll('[role="status"]')].filter(
    (notice) => notice.textContent === success
  )
  expect(notices).toHaveLength(1)

  writeText.mockRejectedValueOnce(new Error('CLIPBOARD_NOT_ALLOWED'))
  await act(async () => share.click())
  expect(container.textContent).not.toContain(success)
  expect(container.textContent).toContain('클립보드에 복사하지 못했습니다.')
})

it('초기화하면 모든 부위를 착용한 값으로 되돌리고 원본 점수를 다시 보인다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(['1,000,000', null])
  await step('무기 수치 올리기', 5)
  await waitForScores(['1,000,015', '+15'])

  await act(async () => resetButton().click())

  expect(reinforceOf('무기')).toBe('+10')
  expect(container.querySelector('[role="progressbar"]')).toBeNull()
  expect(scoreRows()).toEqual(['1,000,000', null])
  expect(resetButton().disabled).toBe(true)
})

it('추가 입력 직후 앞 요청이 실패해도 마지막 점수와 증감을 유지한다', async () => {
  const pending = Promise.withResolvers<Response>()
  await render(characterDetailFixture('dealer'), (body) =>
    body.equipment[0]?.reinforce === 12 ? pending.promise : scoresFor(body)
  )
  await waitForScores(UNCHANGED_SCORES)
  await step('무기 수치 올리기', 1)
  const previous = ['1,000,011', '+11']
  await waitForScores(previous)
  await step('무기 수치 올리기', 1)
  await vi.waitFor(() => expect(bodies.at(-1)?.equipment[0]?.reinforce).toBe(12))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    await step('무기 수치 올리기', 1)
    pending.resolve(new HttpResponse(null, { status: 500 }))
    await act(() => vi.advanceTimersByTimeAsync(299))
    expect(scoreRows()).toEqual(previous)
    expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(1)
    await act(() => vi.advanceTimersByTimeAsync(1))
  } finally {
    vi.useRealTimers()
  }
  await waitForScores(['1,000,013', '+13'])
})

it('늦게 온 앞 요청의 응답은 지금 값의 점수를 덮지 않는다', async () => {
  let answerLate: (() => void) | undefined
  await render(characterDetailFixture('dealer'), (body) => {
    if (body.equipment[0]?.reinforce !== 12) {
      return scoresFor(body)
    }

    return new Promise((resolve) => {
      answerLate = () => resolve(scoresFor(body))
    })
  })
  await waitForScores(['1,000,000', null])

  await step('무기 수치 올리기', 2)
  await expect.poll(() => answerLate).toBeDefined()
  expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(1)
  expect(panel().querySelector('.loading-line')).toBeNull()
  expect(scoreValue('변경 후').textContent).toBe('1,000,000')
  await step('무기 수치 올리기', 1)
  await waitForScores(['1,000,013', '+13'])
  await vi.waitFor(() => expect(container.querySelector('[role="progressbar"]')).toBeNull())
  await act(async () => answerLate!())

  await expect.poll(() => scoreRows()).toEqual(['1,000,013', '+13'])
})

it('엔진이 없어 점수와 명성을 계산할 수 없으면 명성은 빈 값으로 보인다', async () => {
  const detail = characterDetailFixture('dealer')
  await render({ ...detail, character: { ...detail.character, fame: 50_000 } }, () =>
    HttpResponse.json({ baseline: null, simulated: null, fame: NO_FAME })
  )

  await expect.poll(() => panel()?.textContent).toBe('장비 점수계산 불가')
  expect(fameStat()).toBe('명성-')
})

function fameStat(): string | null | undefined {
  const stat = [...container.querySelectorAll('.stat')].find(
    (candidate) => candidate.querySelector('.stat-label')?.textContent === '명성'
  )

  return stat?.textContent
}

it.each([
  ['오르면 더한 값을', { baseline: 50_000, simulated: 50_955 }, '명성50,955+955'],
  ['내리면 뺀 값을', { baseline: 50_000, simulated: 49_840 }, '명성49,840-160'],
  ['그대로면 차이 없이 값만', { baseline: 50_000, simulated: 50_000 }, '명성50,000'],
  ['정하지 못하면 값 대신 빈 값을', { baseline: 50_000, simulated: null }, '명성-']
])('바꾼 뒤 명성이 %s 보인다', async (_name, fame, expected) => {
  await render(characterDetailFixture('dealer'), () =>
    HttpResponse.json({ baseline: score(BASELINE), simulated: score(BASELINE), fame })
  )

  await expect.poll(() => fameStat()).toBe(expected)
})

it('명성을 내기 전 API가 답하면 점수는 그대로 보이고 명성은 착용 값을 보인다', async () => {
  const detail = characterDetailFixture('dealer')
  const famous = { ...detail, character: { ...detail.character, fame: 50_000 } }
  await render(famous, () =>
    HttpResponse.json({ baseline: score(BASELINE), simulated: score(BASELINE + 1_000) })
  )

  await waitForScores(['1,001,000', '+1,000'])
  expect(fameStat()).toBe('명성50,000')
})

it('엔진이 지원하지 않는 변경은 바꾼 뒤 점수와 차이를 비우고 이유를 마우스 설명으로 전한다', async () => {
  const skipped = { kind: 'simulation', message: 'unsupported' }
  await render(characterDetailFixture('dealer'), () =>
    HttpResponse.json({
      baseline: score(BASELINE),
      simulated: simulationScore('equipment', { value: null, skipped }),
      fame: NO_FAME
    })
  )

  await waitForScores(['-', null])
  expect(scoreValue('변경 후').getAttribute('title')).toBe(
    '계산하지 못함, 바꾼 장비를 계산하지 못함'
  )
})

it('근사값과 근사값에서 계산한 차이를 점선 밑줄로 표시한다', async () => {
  const skipped = { kind: 'input_gate', message: 'gate' }
  const approximate = { value: BASELINE + 500, source: 'input_gate_diagnostic', warning: 'w' }
  await render(characterDetailFixture('dealer'), () =>
    HttpResponse.json({
      baseline: score(BASELINE),
      simulated: simulationScore('equipment', { value: null, skipped, approximate }),
      fame: NO_FAME
    })
  )

  await waitForScores(['1,000,500', '+500'])
  expect(panel().textContent).not.toContain('1,000,000')
  expect(scoreValue('변경 후').className).toContain('border-dotted')
  expect(scoreValue('차이').className).toContain('border-dotted')
  expect(scoreValue('차이').getAttribute('title')).toBe('근사값')
})

it.each([
  ['400 잘못된 요청', () => apiFailure(400, 'INVALID_SIMULATION_REQUEST', '잘못된 요청')],
  ['500 서버 오류', () => apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류')]
])('계산 요청이 %s로 실패하면 점수 대신 오류 한 줄을 보인다', async (_name, respond) => {
  const detail = characterDetailFixture('dealer')
  await render({ ...detail, character: { ...detail.character, fame: 50_000 } }, respond)

  await expect.poll(() => panel()?.querySelector('[role="alert"]')?.textContent).toBe('계산 실패')
  expect(fameStat()).toBe('명성50,000')
  expect(panel().querySelector('.stat-value')).toBeNull()
})

it('계산에 실패해도 입력한 버프 강화 레벨과 증감을 유지한다', async () => {
  const detail = characterDetailFixture('dealer')
  await render({ ...detail, character: { ...detail.character, fame: 50_000 } }, (body) =>
    body.buffLevel === 12 ? apiFailure(500, 'INTERNAL_SERVER_ERROR', '서버 오류') : scoresFor(body)
  )
  await waitForScores(UNCHANGED_SCORES)
  await step('스위칭 레벨 내리기', 4)
  await expect.poll(() => panel()?.querySelector('[role="alert"]')?.textContent).toBe('계산 실패')
  expect(fameStat()).toBe('명성50,000')
  expect(control('버프 강화 광적인 믿음 Lv. 12').nextElementSibling?.textContent).toBe('-4')
})

it('버퍼는 버프 점수 라벨과 버퍼 색으로 보인다', async () => {
  await render(characterDetailFixture('buffer'), () =>
    HttpResponse.json({
      baseline: score(4_000, 'buff'),
      simulated: score(4_100, 'buff'),
      fame: NO_FAME
    })
  )

  await waitForScores(['4,100', '+100'], '버프 점수')
  expect(toneClassesOf(scoreValue('변경 후', '버프 점수').parentElement!.parentElement!)).toEqual([
    'buffer'
  ])
})

function iconsIn(element: Element): (string | null)[] {
  return [...element.querySelectorAll('img')].map((image) => image.getAttribute('src'))
}

function iconUrl(itemId: string | null): string {
  return `https://img-api.neople.co.kr/df/items/${itemId}`
}

it('칭호, 크리쳐, 오라는 장비 뒤에 두고 착용 아이템이 속한 선택지를 켜 두며 착용 항목을 중복하지 않는다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(['1,000,000', null])

  const buttons = [...container.querySelectorAll('[aria-label$=" 장비 선택"]')]
  expect(buttons.slice(-3)).toEqual(['칭호', '크리쳐', '오라'].map(itemButton))
  const worn = characterDetailFixture('dealer').equipment.equipment[1]!
  expect(itemButton('칭호').textContent).toBe('프로스트의 전설 플래티넘')
  expect(iconsIn(itemButton('칭호'))).toEqual([iconUrl(worn.itemId)])

  await choose('칭호')

  expect(selectedSlotItem('칭호 교체').getAttribute('aria-label')).toBe('프로스트의 전설 플래티넘')

  await choose('칭호')
  await choose('크리쳐')

  expect(selectedSlotItem('크리쳐 교체').getAttribute('aria-label')).toBe('운명을 담는 재단사')

  await choose('크리쳐')
  await choose('오라')

  expect(selectedSlotItem('오라 교체').getAttribute('aria-label')).toBe('고결한 영혼의 잔상')

  await choose('오라')
  await choose('칭호')
  expect(slotItemNames('칭호 교체')).toEqual([
    '프로스트의 전설 플래티넘',
    '군자의 사계',
    '진정한 각성을 이룬 자',
    '세리아의 풍성한 선물 Ver.2'
  ])
  expect(slotItemOptions('칭호 교체').map((button) => iconsIn(button))).toEqual([
    [iconUrl('53ebb215d0249e099ed0cd456e7ff2e4')],
    [iconUrl('efef96c0ebc3ace0a7aed5bb82b4ff67')],
    [iconUrl('c89a01593a155a3cbaaf272084d8fb57')],
    [iconUrl('29f088750881775babb636fdfda1d705')]
  ])
})

it('칭호 선택지는 등급별로 묶고 항목마다 실험실 아이템 이름과 경매장 가격을 보인다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  await choose('칭호')

  expect(
    [...slotItemList('칭호 교체').querySelectorAll('.listbox-group-label')].map(
      ({ textContent }) => textContent
    )
  ).toEqual(['종결', '준종결', '배럭'])
  expect(slotItemOption('칭호 교체', '군자의 사계').textContent).toBe('군자의 사계26,970,000')
  expect(slotItemOption('칭호 교체', '진정한 각성을 이룬 자').textContent).toBe(
    `진정한 각성을 이룬 자${MISSING_VALUE}`
  )
})

it('크리쳐 매물이 없으면 마지막 거래가를 알 이름과 함께 표시한다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await choose('크리쳐')
  const option = slotItemOption('크리쳐 교체', '운명을 담는 재단사')
  expect(option.textContent).toContain('운명을 담는 재단사 알')
  expect(option.textContent).toContain('최근 거래')
  expect(option.textContent).toContain('26,699,999')
})

it('착용 아이템이 속한 선택지를 다시 누르면 칭호를 바꾸지 않은 상태로 돌아간다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(['1,000,000', null])

  await choose('칭호')
  await pressSlotItem('칭호 교체', '진정한 각성을 이룬 자')
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], title: TITLE_SEMI }))
  await choose('칭호')
  await pressSlotItem('칭호 교체', '프로스트의 전설 플래티넘')

  await waitForScores(['1,000,000', null])
  expect(itemButton('칭호').textContent).toBe('프로스트의 전설 플래티넘')
  expect(resetButton().disabled).toBe(true)
})

it('선택지에 없는 착용 칭호는 레벨 꼬리를 뗀 이름의 착용 항목을 첫 번째로 선택한다', async () => {
  const detail = characterDetailFixture('dealer')
  // 849 명성의 플래티넘 칭호는 실험실 선택지에 없다. itemId는 합성 값이다.
  const worn = { itemId: 'f'.repeat(32), itemName: '진정한 각성을 이룬 자 플래티넘[35Lv]' }
  await render({
    ...detail,
    equipment: {
      ...detail.equipment,
      equipment: detail.equipment.equipment.map((item) =>
        item.slotId === 'TITLE' ? { ...item, ...worn } : item
      )
    }
  })
  await waitForScores(['1,000,000', null])

  expect(itemButton('칭호').textContent).toBe('진정한 각성을 이룬 자 플래티넘')

  await choose('칭호')

  expect(slotItemNames('칭호 교체')).toEqual([
    '진정한 각성을 이룬 자 플래티넘',
    '프로스트의 전설 플래티넘',
    '군자의 사계',
    '진정한 각성을 이룬 자',
    '세리아의 풍성한 선물 Ver.2'
  ])
  expect(itemButton('칭호').textContent).toBe('진정한 각성을 이룬 자 플래티넘')
  expect(iconsIn(selectedSlotItem('칭호 교체'))).toEqual([iconUrl(worn.itemId)])
})

it('칭호 선택지의 아이콘에 마우스를 올리면 그 아이템의 정보를 tooltip으로 보이고 고르지는 않는다', async () => {
  const requestedItemIds: string[] = []
  await render(characterDetailFixture('dealer'))
  server.use(
    http.get(ITEM_DETAIL_URL, ({ params }) => {
      const itemId = String(params.itemId)
      requestedItemIds.push(itemId)

      const item = storyItemDetail(itemId)

      return HttpResponse.json({
        ...item,
        status: [
          ...item.status,
          { name: '공격력 증가', value: '21981%' },
          { name: '버프력', value: '1650' }
        ]
      })
    })
  )
  await waitForScores(['1,000,000', null])
  await choose('칭호')
  const icon = slotItemOption('칭호 교체', '군자의 사계').querySelector('img')!.parentElement!

  // Base UI Tooltip은 trigger의 mouseenter를 직접 듣는다.
  await act(async () => {
    icon.dispatchEvent(new MouseEvent('mouseenter'))
  })

  await vi.waitFor(() => {
    expect(document.querySelector('[role="tooltip"]')?.textContent).toContain('레벨제한115')
  })
  const tooltip = document.querySelector('[role="tooltip"]')!
  expect(tooltip.textContent).toContain('공격력 증가21,981%')
  expect(tooltip.textContent).not.toContain('버프력')
  expect(requestedItemIds).toEqual(['efef96c0ebc3ace0a7aed5bb82b4ff67'])
  expect(itemButton('칭호').textContent).toBe('프로스트의 전설 플래티넘')
})

it('칭호 선택지의 아이콘을 누르거나 터치하면 해당 칭호를 고른다', async () => {
  await render(characterDetailFixture('dealer'))
  server.use(itemDetailHandlers.detail)
  await waitForScores(['1,000,000', null])

  await choose('칭호')
  await act(async () => slotItemOption('칭호 교체', '군자의 사계').querySelector('img')!.click())

  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], title: TITLE_FINAL }))
  expect(itemButton('칭호').textContent).toBe('군자의 사계')

  await choose('칭호')
  const icon = slotItemOption('칭호 교체', '진정한 각성을 이룬 자').querySelector('img')!
  const touch = new PointerEvent('pointerdown', {
    bubbles: true,
    cancelable: true,
    pointerType: 'touch'
  })
  await act(async () => {
    icon.dispatchEvent(touch)
    icon.click()
  })

  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], title: TITLE_SEMI }))
  expect(itemButton('칭호').textContent).toBe('진정한 각성을 이룬 자')
})

it('칭호를 고르면 빈 equipment와 고른 칭호 id를 요청하고 점수를 새 결과로 바꾼다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(['1,000,000', null])

  await choose('칭호')
  await pressSlotItem('칭호 교체', '세리아의 풍성한 선물 Ver.2')

  await waitForScores(['1,001,000', '+1,000'])
  expect(bodies.at(-1)).toEqual({ equipment: [], title: TITLE_BARRACKS })
  expect(itemButton('칭호').textContent).toBe('세리아의 풍성한 선물 Ver.2')
  const titleIcons = iconsIn(itemButton('칭호'))
  expect(titleIcons).toEqual([iconUrl('29f088750881775babb636fdfda1d705')])
  expect(resetButton().disabled).toBe(false)
})

it('장비 수치와 크리쳐, 오라를 함께 바꾸면 한 요청에 모두 넣고, 초기화하면 모두 되돌린다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(['1,000,000', null])

  await step('무기 수치 올리기', 1)
  await choose('크리쳐')
  await pressSlotItem('크리쳐 교체', '멍멍이 잠수함')
  await choose('오라')
  await pressSlotItem('오라 교체', '열대야의 추억')

  await waitForScores(['1,002,011', '+2,011'])
  expect(bodies.at(-1)).toEqual({
    equipment: [
      { ...KEPT_ITEM, slotId: 'WEAPON', reinforce: 11, amplified: false, enchantId: null }
    ],
    creature: CREATURE_SEMI,
    aura: AURA_FINAL
  })

  await act(async () => resetButton().click())

  expect(itemButton('크리쳐').textContent).toBe('운명을 담는 재단사')
  expect(itemButton('오라').textContent).toBe('고결한 영혼의 잔상')
  await waitForScores(['1,000,000', null])
})

it('칭호, 크리쳐, 오라를 착용하지 않았어도 그 줄을 비어 있음으로 둔다', async () => {
  const detail = characterDetailFixture('dealer')
  await render({
    ...detail,
    equipment: {
      ...detail.equipment,
      equipment: detail.equipment.equipment.filter(({ slotId }) => slotId !== 'TITLE')
    },
    creature: null,
    avatar: detail.avatar.filter(({ slotId }) => slotId !== 'AURORA')
  })
  await waitForScores(['1,000,000', null])

  for (const slotName of ['칭호', '크리쳐', '오라']) {
    expect(itemButton(slotName).textContent, slotName).toContain('비어 있음')
  }
})

it('115레벨이 아닌 장비는 수치와 증폭을 막고 마법부여만 고르게 둔다', async () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'AMULET' ? { ...item, itemAvailableLevel: 110 } : item
  )
  await render({ ...detail, equipment: { ...detail.equipment, equipment } })
  await waitForScores(['1,000,000', null])

  expect(control('무기 수치').hasAttribute('disabled')).toBe(false)

  await choose('목걸이')

  expect(control('목걸이 수치').hasAttribute('disabled')).toBe(true)
  expect(control('목걸이 수치 내리기').hasAttribute('disabled')).toBe(true)
  expect(control('목걸이 수치 올리기').hasAttribute('disabled')).toBe(true)
  expect(control('목걸이 강화 방식').hasAttribute('disabled')).toBe(true)
  await chooseEnchant('목걸이')
  const enchantButtons = buttonsIn('목걸이 마법부여')

  expect(enchantButtons.length).toBeGreaterThan(1)
  expect(enchantButtons.some((button) => button.disabled)).toBe(false)
})

it('캐릭터를 받지 못하면 오류 문구를 보이고 계산을 요청하지 않는다', async () => {
  const detail = characterDetailFixture('dealer')
  await render(detail, scoresFor, () =>
    apiFailure(404, 'CHARACTER_NOT_FOUND', '캐릭터를 찾을 수 없습니다.')
  )

  await expect
    .poll(() => container.querySelector('[role="alert"]')?.textContent)
    .toBe('캐릭터를 찾을 수 없습니다.')
  expect(bodies).toEqual([])
})

it('캐릭터를 받는 동안에는 받는 중 문구만 보인다', async () => {
  await render(characterDetailFixture('dealer'), scoresFor, loadingResponse)

  expect(container.querySelector('[role="status"]')?.textContent).toBe(
    '캐릭터 정보를 받는 중입니다.'
  )
  expect(container.querySelector('table')).toBeNull()
})

// 딜러 fixture는 소울 페어리 세트의 5축성 공용 이름 아이템을, 버퍼 fixture는 세트 밖 고유 팔찌를 낀다.
const SOUL_FAIRY_SET = '4ee7bd5912cda6e2a24c1f36d5202b46'
const ETHEREAL_SET = '93e7825053bdec4e0f4c12837cf4f57e'
const UNCHANGED_SCORES = ['1,000,000', null]

function variantOf(setItemId: string, slotId: EquipmentVariantSlot, rarity: string, kind: string) {
  const found = equipmentVariantsOf(setItemId, slotId).find(
    (variant) => variant.rarity === rarity && variant.kind === kind
  )
  expect(found, `${slotId} ${rarity} ${kind}`).toBeDefined()

  return found!
}

function has(label: string): boolean {
  return container.querySelector(`[aria-label="${label}"]`) !== null
}

it('장비 칸은 그 세트의 등급 선택지를 버튼으로 나열하고 착용한 등급을 켠다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  await choose('상의')

  expect(buttonNames('상의 교체')).toEqual(
    expect.arrayContaining(
      equipmentVariantsOf(SOUL_FAIRY_SET, 'JACKET').map(({ item }) => item.itemName)
    )
  )
  expect(pressedIn('상의 교체')).toBe(
    variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '축성').item.itemName
  )
})

// 딜러 fixture는 낫 해방 계열의 해방 수치 100 무기(재앙의 송곳니)를 낀다. 낫 선택지 순서는 엔진 무기 목록 순서다.
const SCYTHE_OPTIONS = [
  '유니크',
  '레거시',
  '레전더리',
  '레거시',
  '에픽',
  '레거시',
  '디거시',
  '태초의 별'
]
const SCYTHE_LEGACY_PRIMEVAL = '413aebce4d4cc7c7346aa6e32e27a6dd'
const ROSARY_RELEASE = '65da5c13fb2ff7e870a85159c6f669f8'
const ROSARY_LEGENDARY_LEGACY = '3783cfe464239a5812cd6d0581068d11'
const WEAPON_CHANGE = { slotId: 'WEAPON', reinforce: 10, amplified: false, enchantId: null }

function weaponCell(): string | null {
  return itemButton('무기').textContent
}

it('착용한 무기 종류의 선택지를 나열하고 해방 계열을 낀 무기는 해방 수치를 보인다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await choose('무기')

  expect(pressedIn('무기 교체')).toBe('디거시')
  expect(container.querySelectorAll('input[aria-label="무기 개방률"]')).toHaveLength(1)
  expect((control('무기 개방률') as HTMLInputElement).value).toBe('100')
  expect(has('무기 조율')).toBe(false)
  expect(weaponCell()).toBe('재앙의 송곳니')
  expect(buttonNames('무기 교체')).toEqual(SCYTHE_OPTIONS)
})

it('태초의 별 계열은 태초 등급에서만 계열을 표시하고 나머지는 등급만 표시한다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await choose('무기')
  const editor = container.querySelector('aside[aria-label="무기 장비"]')!

  for (const [label, itemName, accessibleName] of [
    ['레전더리', '전설 속의 전승 - 낫', '레전더리 전설 속의 전승 - 낫'],
    ['에픽', '서사시의 영웅담 - 낫', '에픽 서사시의 영웅담 - 낫'],
    ['태초의 별', '태초의 별 - 낫', '태초의 별 - 낫']
  ] as const) {
    await press('무기 교체', label)

    expect(pressedButton('무기 교체')?.getAttribute('aria-label')).toBe(accessibleName)
    const summary = [...editor.querySelectorAll('div')].find(
      (row) => row.textContent === `${itemName}${label}`
    )
    expect(summary).toBeDefined()
    expect(weaponCell()).toBe(itemName)
  }
})

it('해방 수치를 낮추면 수치만 요청한다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await choose('무기')

  await step('무기 개방률 내리기', 19)
  expect(weaponCell()).toBe('억압 - 재앙의 송곳니')

  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toEqual([{ ...WEAPON_CHANGE, ...KEPT_ITEM, release: 81 }])
  )
})

it('비어 있는 무기는 종류를 고른 뒤 무기를 고르고 강화를 싣고, 종류를 바꾸면 같은 등급의 무기로 옮기며, 비우면 고른 종류를 그대로 둔다', async () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.filter(({ slotId }) => slotId !== 'WEAPON')
  await render({ ...detail, equipment: { ...detail.equipment, equipment } })
  await waitForScores(UNCHANGED_SCORES)
  await choose('무기')

  expect(pressedIn('무기 종류')).toBe('낫')
  expect(pressedIn('무기 교체')).toBe('비어 있음')
  expect(has('무기 수치')).toBe(false)
  expect(has('무기 마법부여')).toBe(false)

  await press('무기 교체', '레거시')
  await step('무기 수치 올리기', 3)

  expect(has('무기 마법부여 선택')).toBe(true)
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment?.[0]).toMatchObject({
      slotId: 'WEAPON',
      reinforce: 3,
      variantId: expect.any(String)
    })
  )

  await press('무기 종류', '염주')

  expect(pressedIn('무기 종류')).toBe('염주')
  expect(pressedIn('무기 교체')).toBe('레거시')
  expect(weaponCell()).toBe('코멧 로저리')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment?.[0]).toMatchObject({
      slotId: 'WEAPON',
      reinforce: 3,
      variantId: ROSARY_LEGENDARY_LEGACY
    })
  )

  await press('무기 교체', '비어 있음')

  expect(pressedIn('무기 종류')).toBe('염주')
  expect(weaponCell()).toBe('비어 있음')
})

it('낀 무기의 종류를 바꾸면 같은 등급과 계열의 그 종류 무기로 바꿔 요청하고, 그 종류에서 다른 무기를 골랐어도 착용한 종류로 돌아오거나 초기화하면 착용 무기로 돌아온다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await choose('무기')

  expect(pressedIn('무기 종류')).toBe('낫')

  await press('무기 종류', '염주')

  expect(pressedIn('무기 교체')).toBe('디거시')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toEqual([
      { ...WEAPON_CHANGE, ...KEPT_ITEM, variantId: ROSARY_RELEASE, release: 100 }
    ])
  )

  await press('무기 교체', '레거시')
  await press('무기 종류', '낫')

  expect(pressedIn('무기 교체')).toBe('디거시')
  expect(resetButton().disabled).toBe(true)

  await press('무기 종류', '염주')
  await act(async () => resetButton().click())

  expect(pressedIn('무기 종류')).toBe('낫')
  expect(pressedIn('무기 교체')).toBe('디거시')
})

it('선택지에 없는 무기를 낀 캐릭터가 다른 종류의 무기를 골랐다가 초기화하면 착용 종류와 착용 무기로 돌아온다', async () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'WEAPON' ? { ...item, itemId: 'unlisted-weapon', itemName: 'Beast-Saw' } : item
  )
  await render({ ...detail, equipment: { ...detail.equipment, equipment } })
  await waitForScores(UNCHANGED_SCORES)
  await choose('무기')
  await press('무기 종류', '염주')

  expect(pressedIn('무기 종류')).toBe('염주')

  await press('무기 교체', '레거시')
  await act(async () => resetButton().click())

  expect(pressedIn('무기 종류')).toBe('낫')
  expect(pressedIn('무기 교체')).toBe('Beast-Saw')
})

it('디거시에서 레거시로 바꾸면 해방 수치를 감추고 조율 버튼을 두며 바꾼 무기를 요청한다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await choose('무기')

  const legacy = buttonsIn('무기 교체')[5]!
  await act(async () => legacy.click())

  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toEqual([
      { ...WEAPON_CHANGE, ...KEPT_ITEM, variantId: SCYTHE_LEGACY_PRIMEVAL, tune: 0 }
    ])
  )
  expect(pressedIn('무기 교체')).toBe('레거시')
  expect(has('무기 개방률')).toBe(false)
  expect(has('무기 조율')).toBe(true)
  expect(weaponCell()).toBe('소울 프레데터')
})

it('등급을 바꾸면 요청 body에 선택지 id를 싣고 점수를 새 결과로 바꾸며, 5축성이 풀린 다른 방어구는 축성 아이템으로 보인다', async () => {
  const corroded = variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '잠식')
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  await choose('상의')
  await press('상의 교체', corroded.item.itemName)

  await waitForScores(['1,100,000', '+100,000'])
  expect(bodies.at(-1)).toEqual({
    equipment: [
      {
        slotId: 'JACKET',
        reinforce: 0,
        amplified: false,
        enchantId: null,
        variantId: corroded.id,
        tune: 0,
        potency: null,
        release: null
      }
    ]
  })
  expect(pressedIn('상의 교체')).toBe(corroded.item.itemName)
  expect(itemButton('머리어깨').textContent).toBe(
    variantOf(SOUL_FAIRY_SET, 'SHOULDER', '에픽', '축성').item.itemName
  )
  expect(itemButton('목걸이').textContent).toBe(
    variantOf(SOUL_FAIRY_SET, 'AMULET', '태초', '일반').item.itemName
  )
  expect(resetButton().disabled).toBe(false)
})

it('흑아 태초를 낀 부위는 피커의 현재 장비 줄에 변환서 가격을 보인다', async () => {
  const blackFang = variantOf(SOUL_FAIRY_SET, 'AMULET', '태초', '흑아')
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'AMULET'
      ? { ...item, itemId: blackFang.item.itemId, itemName: blackFang.item.itemName }
      : item
  )
  await render({ ...detail, equipment: { ...detail.equipment, equipment } })
  await waitForScores(UNCHANGED_SCORES)

  await choose('목걸이')

  expect(pressedIn('목걸이 교체')).toBe(blackFang.item.itemName)
  await expect
    .poll(() => control('목걸이 교체').closest('aside')?.textContent)
    .toContain('흑아 태초 변환서 - 소울 페어리12,300,000')
})

it('세트 밖 장비를 낀 부위는 착용 중 아이템을 첫 버튼으로 두고 주 세트의 선택지를 잇는다', async () => {
  await render(characterDetailFixture('buffer'), () =>
    HttpResponse.json({
      baseline: score(4_000, 'buff'),
      simulated: score(4_000, 'buff'),
      fame: NO_FAME
    })
  )
  await expect.poll(() => has('팔찌 장비 선택')).toBe(true)
  await choose('팔찌')

  expect(pressedIn('팔찌 교체')).toBe('고유 - 모독자의 조소 팔찌')
  expect(has('팔찌 조율')).toBe(false)
  expect(buttonNames('팔찌 교체').sort()).toEqual(
    [
      '고유 - 모독자의 조소 팔찌',
      ...equipmentVariantsOf(ETHEREAL_SET, 'WRIST').map(({ item }) => item.itemName)
    ].sort()
  )
})

it('조율 버튼을 누르면 그 부위의 조율 단계를 요청하고 켜진 버튼을 다시 누르면 조율을 풀며, 조율할 수 없는 태초 장비에는 조율 버튼이 없다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  await choose('목걸이')

  expect(has('목걸이 조율')).toBe(false)

  await choose('보조장비')

  expect(pressedIn('보조장비 조율')).toBe('0')
  expect(buttonNames('보조장비 조율')).toEqual(['0', 'I', 'II', 'III'])

  await press('보조장비 조율', 'II')

  await waitForScores(['1,020,000', '+20,000'])
  expect(bodies.at(-1)).toEqual({
    equipment: [
      {
        slotId: 'SUPPORT',
        reinforce: 0,
        amplified: false,
        enchantId: null,
        variantId: null,
        tune: 2,
        potency: null,
        release: null
      }
    ]
  })
  expect(pressedIn('보조장비 조율')).toBe('II')

  await press('보조장비 조율', 'II')

  await waitForScores(UNCHANGED_SCORES)
  expect(pressedIn('보조장비 조율')).toBe('0')
  expect(resetButton().disabled).toBe(true)
})

it('유일 장비를 고르면 조율 대신 정밀도를 100에서 시작하고 바꾼 정밀도를 요청한다', async () => {
  const exalted = variantOf(SOUL_FAIRY_SET, 'EARRING', '태초', '유일')
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  await choose('보조장비')
  await press('보조장비 조율', 'III')
  await choose('귀걸이')
  await press('귀걸이 조율', 'III')
  await press('귀걸이 교체', exalted.item.itemName)

  expect(has('귀걸이 조율')).toBe(false)
  expect((control('귀걸이 정밀도') as HTMLInputElement).value).toBe('100')
  expect(control('귀걸이 정밀도 올리기').hasAttribute('disabled')).toBe(true)

  await step('귀걸이 정밀도 내리기', 3)

  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toEqual([
      {
        slotId: 'SUPPORT',
        reinforce: 0,
        amplified: false,
        enchantId: null,
        variantId: null,
        tune: 3,
        potency: null,
        release: null
      },
      {
        slotId: 'EARRING',
        reinforce: 8,
        amplified: true,
        enchantId: null,
        variantId: exalted.id,
        tune: 0,
        potency: 97,
        release: null
      }
    ])
  )
  await waitForScores(['98,130,008', '+97,130,008'])
  await choose('보조장비')

  expect(pressedIn('보조장비 조율')).toBe('III')
})

it('결정 11칸은 착용 그림과 조율만 보이고 조율을 바꾸면 바꾼 결정만 요청한다', async () => {
  const detail = characterDetailFixture('dealer')
  await render(detail)
  await waitForScores(UNCHANGED_SCORES)

  expect(control('서약 세트').textContent).toBe('야망의 용투 서약2,780')
  expect(control('서약 본체').textContent).toBe('세계를 태우는 용투 서약')
  expect(buttonNames('광휘 결정')).toEqual([
    '',
    '',
    '',
    'III',
    'III',
    'III',
    'III',
    'III',
    'III',
    'I',
    ''
  ])
  const variants = oathCrystalVariantsOf(DRAGON_OATH_SET)
  const primeval = variants.find(({ rarity }) => rarity === '태초')!
  const epic = variants.find(({ rarity }) => rarity === '에픽')!
  expect(iconsIn(control('광휘 결정'))).toEqual([
    ...Array(3).fill(iconUrl(primeval.item.itemId)),
    ...Array(8).fill(iconUrl(epic.item.itemId))
  ])
  expect(control('결정 1 태초').getAttribute('aria-pressed')).toBe('true')
  expect(container.textContent).not.toContain('빈칸 채우기')
  await chooseCrystal(10)

  expect(pressedIn('결정 10 조율')).toBe('I')

  await chooseCrystal(1)

  expect(has('결정 1 조율')).toBe(false)

  await chooseCrystal(11)
  await press('결정 11 조율', 'III')

  await waitForScores(['1,030,000', '+30,000'])
  expect(bodies.at(-1)).toEqual({ equipment: [], oath: [{ slotNo: 7, tune: 3, variantId: null }] })
  expect(pressedIn('결정 11 조율')).toBe('III')
  await act(async () => actionButton('변경 1').click())
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain('결정 11 조율')
})

it('공유한 결정은 등급순으로 복원하고 빈칸은 마지막에 둔다', async () => {
  const detail = characterDetailFixture('dealer')
  const crystal = detail.oath!.crystal.filter(({ slotNo }) => slotNo !== 2)
  const variants = oathCrystalVariantsOf(DRAGON_OATH_SET)
  const unique = variants.find(({ rarity }) => rarity === '유니크')!
  const legendary = variants.find(({ rarity }) => rarity === '레전더리')!
  const savedChanges = encodeChanges({
    ...NO_CHANGES,
    oath: {
      ...NO_CHANGES.oath,
      crystals: {
        0: { variantId: unique.id, tune: 1 },
        1: { variantId: legendary.id, tune: 2 }
      }
    }
  })
  await render({ ...detail, oath: { ...detail.oath!, crystal } }, scoresFor, undefined, {
    savedChanges
  })

  await vi.waitFor(() =>
    expect(bodies.at(-1)?.oath).toEqual([
      { slotNo: 0, variantId: unique.id, tune: 1 },
      { slotNo: 1, variantId: legendary.id, tune: 2 }
    ])
  )
  expect(buttonsIn('광휘 결정').map((button) => button.getAttribute('aria-label'))).toEqual([
    '결정 1 태초',
    '결정 2 태초',
    '결정 3 태초',
    '결정 4 에픽',
    '결정 5 에픽',
    '결정 6 에픽',
    '결정 7 에픽',
    '결정 8 에픽',
    '결정 9 레전더리',
    '결정 10 유니크',
    '결정 11 빈칸'
  ])
})

it('서약과 진의, 아바타, 스위칭은 별도 편집기 없이 조작한다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  expect(windowSectionTitles()).toEqual([
    '장비',
    '서약',
    '묵언의 진의',
    '아바타, 엠블렘',
    '버프 강화, 스위칭',
    '크리쳐 아티팩트'
  ])
  expect(pressedIn('아바타 프리셋')).toBe('현재 착용')
  expect(windowSection('버프 강화, 스위칭')?.textContent).toContain('광적인 믿음')
  expect(numberValue('스위칭 레벨')).toBe('16')
  expect(numberValue('유니크 짙편린 부위 수')).toBe('0')
  expect(editorTitle()).toBeUndefined()
})

it('빈 서약은 세트의 본체만 열고 본체를 고른 뒤 결정만 채우며 진의는 비활성으로 유지한다', async () => {
  await render({ ...characterDetailFixture('dealer'), oath: null })
  await waitForScores(UNCHANGED_SCORES)

  expect(control('서약 본체').hasAttribute('disabled')).toBe(true)
  expect(actionButton('서약 종결').disabled).toBe(true)
  expect(buttonNames('광휘 결정')).toEqual(Array(11).fill('빈칸'))
  await pick('서약 세트', '어둠에 잠긴 그림자 서약')
  expect(actionButton('빈칸 채우기').disabled).toBe(true)
  expect(buttonsIn('광휘 결정').every((button) => button.disabled)).toBe(true)
  const options = await openSelect('서약 본체')
  expect(options.map((option) => option.textContent)).toEqual([
    ...oathVariantsOf(SHADOW_OATH_SET).map(({ item }) => item.itemName),
    ...oathVariantsOf(null).map(({ rarity }) => `영겁의 안개 서약 (${rarity})`)
  ])
  const body = oathVariantOf(SHADOW_OATH_SET, '에픽')!
  await act(async () => options[2]!.click())
  expect(buttonsIn('광휘 결정').every((button) => !button.disabled)).toBe(true)
  expect(
    [...buttonsIn('1~4단계'), ...buttonsIn('5~9단계')].every((button) => button.disabled)
  ).toBe(true)
  await act(async () => control('진의 9단계').click())
  await act(async () => actionButton('빈칸 채우기').click())
  const epic = oathCrystalVariantsOf(SHADOW_OATH_SET).find(({ rarity }) => rarity === '에픽')!
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      oathSet: SHADOW_OATH_SET,
      oathBody: body.id,
      oath: Array.from({ length: 11 }, (_, slotNo) => ({ slotNo, tune: 3, variantId: epic.id }))
    })
  )
  expect(
    bodies.every(
      (request) =>
        request.oathUpgrade === undefined && (!request.oathSet || request.oathBody === body.id)
    )
  ).toBe(true)
  expect(container.textContent).not.toContain('빈칸 채우기')
  await act(async () => actionButton('되돌리기').click())
  expect(buttonNames('광휘 결정')).toEqual(Array(11).fill('빈칸'))
  expect(control('서약 본체').textContent).toBe(body.item.itemName)
})

it('서약 종결은 빈 본체와 11칸을 한 번에 채우고 한 번에 되돌린다', async () => {
  await render({ ...characterDetailFixture('dealer'), oath: null })
  await waitForScores(UNCHANGED_SCORES)
  await pick('서약 세트', '야망의 용투 서약')
  await act(async () => actionButton('서약 종결').click())
  const variants = oathCrystalVariantsOf(DRAGON_OATH_SET)
  const prime = variants.find(({ rarity }) => rarity === '태초')!
  const epic = variants.find(({ rarity }) => rarity === '에픽')!
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      oathSet: DRAGON_OATH_SET,
      oathBody: oathVariantOf(DRAGON_OATH_SET, '태초')!.id,
      oath: Array.from({ length: 11 }, (_, slotNo) => ({
        slotNo,
        variantId: slotNo < 3 ? prime.id : epic.id,
        tune: slotNo < 3 ? 0 : 3
      }))
    })
  )
  await act(async () => actionButton('되돌리기').click())
  expect(control('서약 세트').textContent).toContain('야망의 용투 서약')
  expect(buttonNames('광휘 결정')).toEqual(Array(11).fill('빈칸'))
  expect(actionButton('빈칸 채우기').disabled).toBe(true)
})

it('진의 옵션을 바꿔도 적용 전 태초 개수와 나머지 등급, 조율을 유지한다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  const worn = buttonNames('광휘 결정')
  await step('태초 개수 내리기', 2)
  await pick('나머지 등급', '레전더리')
  await press('나머지 조율', 'II')
  await press('진의 4단계 선택', '서약 포인트')
  expect(pressedIn('진의 4단계 선택')).toBe('서약 포인트')
  expect(numberValue('태초 개수')).toBe('1')
  expect(control('나머지 등급').textContent).toBe('레전더리')
  expect(pressedIn('나머지 조율')).toBe('II')
  expect(buttonNames('광휘 결정')).toEqual(worn)
})

it('태초 개수를 0~3개로 바꾸고 나머지 등급과 조율을 한 번에 적용한다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  expect(control('태초 개수 올리기').hasAttribute('disabled')).toBe(true)
  const worn = buttonNames('광휘 결정')
  await step('태초 개수 내리기', 3)
  expect(control('태초 개수 내리기').hasAttribute('disabled')).toBe(true)
  expect(buttonNames('광휘 결정')).toEqual(worn)
  await step('태초 개수 올리기', 1)
  await pick('나머지 등급', '레전더리')
  await press('나머지 조율', 'II')
  expect(buttonNames('광휘 결정')).toEqual(worn)
  expect(bodies).toEqual([{ equipment: [] }])
  await act(async () => actionButton('일괄 적용').click())
  expect(pressedIn('나머지 조율')).toBe('II')
  expect(buttonNames('광휘 결정')).toEqual(['', ...Array(10).fill('II')])
  expect(control('결정 1 태초').getAttribute('aria-pressed')).toBe('true')
  const variants = oathCrystalVariantsOf(DRAGON_OATH_SET)
  const legendary = variants.find(({ rarity }) => rarity === '레전더리')!
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.oath).toEqual([
      ...Array.from({ length: 11 }, (_, slotNo) => ({
        slotNo,
        variantId: legendary.id,
        tune: 2
      })).filter(({ slotNo }) => slotNo !== 8)
    ])
  )
  await act(async () => actionButton('되돌리기').click())
  expect(buttonNames('광휘 결정')).toEqual(worn)
  expect(numberValue('태초 개수')).toBe('1')
})

it('초기화하면 바꾼 등급, 조율, 서약 결정 조율을 모두 착용한 값으로 되돌린다', async () => {
  const unique = variantOf(SOUL_FAIRY_SET, 'JACKET', '유니크', '일반')
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  await choose('상의')
  await press('상의 교체', unique.item.itemName)
  await press('상의 조율', 'II')
  await chooseCrystal(11)
  await press('결정 11 조율', 'I')
  await waitForScores(['1,130,000', '+130,000'])

  await act(async () => resetButton().click())

  expect(pressedIn('결정 11 조율')).toBe('0')
  expect(pressedIn('상의 교체')).toBe(
    variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '축성').item.itemName
  )
  expect(pressedIn('상의 조율')).toBe('0')
  await waitForScores(UNCHANGED_SCORES)
  expect(resetButton().disabled).toBe(true)
})

it('좁은 화면에서는 장비창의 줄을 누르면 그 줄의 조작을 아래에서 올라오는 시트로 연다', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === '(width < 768px)', media: query })
  )
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  expect(document.querySelector('[role="dialog"]')).toBeNull()

  await act(async () => control('상의 장비 선택, 강화 +0, 조율 0').click())

  const sheet = document.querySelector<HTMLElement>('[role="dialog"]')
  expect(sheet?.querySelector('h2')?.textContent).toBe('상의')
  expect(sheet?.querySelector('[aria-label="상의 교체"] [aria-pressed="true"]')?.textContent).toBe(
    variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '축성').item.itemName
  )
  expect(sheet?.querySelector('[aria-label="상의 조율"]')).toBeNull()
  expect(sheet?.querySelector('[aria-label="상의 마법부여"]')).toBeNull()
  const tabs = sheet?.querySelector('[aria-label="편집 항목"]')
  const enchantTab = [...tabs!.querySelectorAll('button')].find(
    (button) => button.textContent === '마법부여'
  )
  await act(async () => enchantTab!.click())
  expect(sheet?.querySelector('[aria-label="상의 교체"]')).toBeNull()
  expect(
    sheet?.querySelector('[aria-label="상의 마법부여"] [aria-pressed="true"]')?.textContent
  ).toContain('착용 중')
})

it('캐릭터 띠가 보이는 동안에는 요약 줄이 없고, 띠가 화면 밖으로 나가면 요약 줄이 나타나 서버, 캐릭터명, 점수를 담는다', async () => {
  let reportHeader: ((inView: boolean) => void) | undefined
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(notify: IntersectionObserverCallback) {
        reportHeader = (inView) =>
          notify(
            [
              {
                isIntersecting: inView,
                boundingClientRect: { bottom: -1 }
              } as IntersectionObserverEntry
            ],
            this as never
          )
      }

      observe(): void {}

      disconnect(): void {}
    }
  )
  const detail = characterDetailFixture('dealer')
  await render(detail)
  await waitForScores(UNCHANGED_SCORES)

  expect(container.querySelectorAll('section[aria-label="장비 점수"]')).toHaveLength(1)

  await act(async () => reportHeader!(false))

  const [, inlineScore] = container.querySelectorAll('section[aria-label="장비 점수"]')
  const summary = inlineScore!.closest('.site-simulator-summary')!
  expect(summary.textContent).toContain('카인')
  expect(summary.textContent).toContain(detail.character.characterName!)
  expect(inlineScore!.querySelector('.stat-value')?.textContent).toBe('1,000,000')
  await act(async () => reportHeader!(true))
  expect(container.querySelector('.site-simulator-summary')).toBeNull()
})

it('강화 입력은 편집기를 열지 않고 장비와 마법부여 버튼은 해당 부위의 선택지를 연다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await step('상의 수치 올리기', 1)
  expect(editorTitle()).toBeUndefined()
  await choose('상의')
  expect(editorTitle()).toBe('상의 장비')
  expect(has('상의 마법부여')).toBe(false)
  expect(itemButton('상의').getAttribute('aria-expanded')).toBe('true')
  await act(async () => control('목걸이 마법부여 선택').click())
  expect(editorTitle()).toBe('목걸이 마법부여')
  expect(has('목걸이 교체')).toBe(false)
  expect(itemButton('상의').getAttribute('aria-expanded')).toBe('false')
  expect(has('목걸이 마법부여')).toBe(true)
  await chooseCrystal(2)
  expect(editorTitle()).toBe('목걸이 마법부여')
  expect(has('목걸이 교체')).toBe(false)
  expect(control('결정 2 등급').textContent).toBe('태초')
})

const SHADOW_SET = '3af7c961e7d8cd8b5b42c5f82af2a0ad'
const DRAGON_OATH_SET = 16204
const SHADOW_OATH_SET = 16201

it('장비 세트 줄을 고르면 주 세트가 선택된 세트 선택을 열고, 다른 세트를 고르면 세트만 요청하고 장비창을 그 세트로 보인다', async () => {
  const corroded = variantOf(SHADOW_SET, 'JACKET', '에픽', '잠식')
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  expect(itemButton('세트').textContent).toBe('소울 페어리 세트2,615')

  const options = await openSelect('장비 세트 선택')

  expect(options.map(({ textContent }) => textContent)).toEqual(
    equipmentSets()
      .map(({ setItemName }) => setItemName)
      .filter((name) => name !== '차원 속의 이야기 세트')
  )
  expect(
    options.find((option) => option.getAttribute('aria-selected') === 'true')?.textContent
  ).toBe('소울 페어리 세트')
  await act(async () =>
    options.find((option) => option.textContent === '그림자에 숨은 죽음 세트')!.click()
  )

  await waitForScores(['1,001,000', '+1,000'])
  expect(bodies.at(-1)).toEqual({ equipmentSet: SHADOW_SET, equipment: [] })
  expect(itemButton('세트').textContent).toBe('그림자에 숨은 죽음 세트2,615')
  expect(itemButton('세트').querySelector('b')!.className).toContain(rarityTextClasses.primordial)

  await choose('상의')
  await press('상의 교체', corroded.item.itemName)

  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipmentSet: SHADOW_SET,
      equipment: [
        {
          slotId: 'JACKET',
          reinforce: 0,
          amplified: false,
          enchantId: null,
          variantId: corroded.id,
          tune: 0,
          potency: null,
          release: null
        }
      ]
    })
  )
  expect(itemButton('머리어깨').textContent).toBe(
    variantOf(SHADOW_SET, 'SHOULDER', '에픽', '축성').item.itemName
  )
})

it('서약 세트를 고르면 같은 등급의 본체와 광휘 결정으로 옮기고 세트만 요청한다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await pick('서약 세트', '어둠에 잠긴 그림자 서약')

  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], oathSet: SHADOW_OATH_SET }))
  expect(control('서약 세트').textContent).toBe('어둠에 잠긴 그림자 서약2,780')
  expect(control('서약 본체').textContent).toBe('태초의 어둠 속 그림자 서약')
  const epic = oathCrystalVariantsOf(SHADOW_OATH_SET).find(({ rarity }) => rarity === '에픽')!
  expect(iconsIn(control('결정 4 에픽'))).toEqual([iconUrl(epic.item.itemId)])
  expect(control('결정 4 에픽').textContent).toBe('III')
})

it('응답에 서약 세트가 없으면 세트 포인트 합이 가장 큰 세트의 결정을 보이고 다른 세트를 요청한다', async () => {
  const detail = characterDetailFixture('dealer')
  await render({ ...detail, oath: { ...detail.oath!, setInfo: null } })
  await waitForScores(UNCHANGED_SCORES)
  expect(control('서약 세트').textContent).toBe('야망의 용투 서약')
  await chooseCrystal(1)
  expect(control('결정 1 등급').textContent).toBe('태초')
  await pick('서약 세트', '어둠에 잠긴 그림자 서약')
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], oathSet: SHADOW_OATH_SET }))
  const epic = oathCrystalVariantsOf(SHADOW_OATH_SET).find(({ rarity }) => rarity === '에픽')!
  expect(iconsIn(control('결정 4 에픽'))).toEqual([iconUrl(epic.item.itemId)])
})

it('영겁의 안개만 착용해 서약 세트를 추론할 수 없으면 세트를 고른 뒤 결정을 더할 수 있다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({ ...detail, oath: { ...detail.oath!, setInfo: null, crystal: [] } })
  await waitForScores(UNCHANGED_SCORES, '버프 점수')
  expect(control('서약 세트').textContent).toBe('비어 있음')
  expect(buttonsIn('광휘 결정')[0]!.disabled).toBe(true)
  await pick('서약 세트', '어둠에 잠긴 그림자 서약')
  await pick('결정 1 등급', '유니크')
  const unique = oathCrystalVariantsOf(SHADOW_OATH_SET).find(({ rarity }) => rarity === '유니크')!
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      oathSet: SHADOW_OATH_SET,
      oath: [{ slotNo: 0, variantId: unique.id, tune: 0 }]
    })
  )
})

it('장비 세트와 서약 세트 이름은 응답이 준 세트 등급의 색으로 보인다', async () => {
  const detail = characterDetailFixture('dealer')
  const setItemInfo = detail.equipment.setItemInfo.map((set) => ({
    ...set,
    setItemRarityName: '에픽'
  }))
  const oath = { ...detail.oath!, setInfo: { ...detail.oath!.setInfo!, setRarityName: '레전더리' } }
  await render({ ...detail, equipment: { ...detail.equipment, setItemInfo }, oath })
  await waitForScores(UNCHANGED_SCORES)

  expect(itemButton('세트').querySelector('b')!.className).toContain(rarityTextClasses.epic)
  expect(control('서약 세트').querySelector('b')!.className).toContain(rarityTextClasses.legendary)
})

it('세트 전용 본체에서 다른 등급과 영겁의 안개 서약을 고르면 각각 선택한 ID를 요청한다', async () => {
  const epic = oathVariantOf(DRAGON_OATH_SET, '에픽')!
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await pick('서약 본체', epic.item.itemName)
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], oathBody: epic.id }))
  expect(control('서약 본체').textContent).toBe(epic.item.itemName)
  await pick('서약 본체', '영겁의 안개 서약 (에픽)')
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({ equipment: [], oathBody: oathVariantOf(null, '에픽')!.id })
  )
})

it('영겁의 안개 서약의 착용 등급을 보이고 세트 전용 본체로 바꿀 수 있다', async () => {
  const primeval = oathVariantOf(DRAGON_OATH_SET, '태초')!
  await render(characterDetailFixture('buffer'))
  await waitForScores(UNCHANGED_SCORES, '버프 점수')
  expect(control('서약 본체').textContent).toBe('영겁의 안개 서약 (에픽)')
  await pick('서약 본체', primeval.item.itemName)
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], oathBody: primeval.id }))
  expect(control('서약 본체').textContent).toBe(primeval.item.itemName)
})

it('결정 칸에서 등급을 바꾸면 조율을 새 결정에 맞게 자르고 그 결정의 선택지 id를 요청한다', async () => {
  const crystals = oathCrystalVariantsOf(DRAGON_OATH_SET)
  const primeval = crystals.find(({ rarity }) => rarity === '태초')!
  const epic = crystals.find(({ rarity }) => rarity === '에픽')!
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  // 태초 결정은 3개까지라 이미 3개인 딜러는 하나를 내려야 다른 결정을 태초로 올릴 수 있다.
  await chooseCrystal(1)
  await pick('결정 1 등급', '에픽')
  expect(control('결정 11 에픽').getAttribute('aria-pressed')).toBe('true')
  expect(control('결정 11 등급').textContent).toBe('에픽')
  await chooseCrystal(9)

  expect(control('결정 9 등급').textContent).toBe('에픽')
  expect(pressedIn('결정 9 조율')).toBe('I')

  await pick('결정 9 등급', '태초')

  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      oath: [
        { slotNo: 6, tune: 0, variantId: primeval.id },
        { slotNo: 8, tune: 0, variantId: epic.id }
      ]
    })
  )
  expect(control('결정 1 등급').textContent).toBe('태초')
  expect(has('결정 1 조율')).toBe(false)
  expect(iconsIn(control('결정 1 태초'))).toEqual([iconUrl(primeval.item.itemId)])
})

it('선택지에 없는 조율할 수 있는 무기는 착용 아이템을 켠 첫 버튼으로 두고, 조율 버튼으로 바꾼 조율을 요청한다', async () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'WEAPON' ? { ...item, itemId: 'unlisted-weapon', itemName: 'Beast-Saw' } : item
  )
  await render({ ...detail, equipment: { ...detail.equipment, equipment } })
  await waitForScores(UNCHANGED_SCORES)
  await choose('무기')

  expect(pressedIn('무기 교체')).toBe('Beast-Saw')
  expect(buttonNames('무기 교체')[0]).toBe('Beast-Saw')
  expect(buttonNames('무기 조율')).toEqual(['0', 'I', 'II', 'III'])

  await press('무기 조율', 'II')

  await waitForScores(['1,020,010', '+20,010'])
  expect(bodies.at(-1)).toEqual({
    equipment: [
      {
        slotId: 'WEAPON',
        reinforce: 10,
        amplified: false,
        enchantId: null,
        variantId: null,
        tune: 2,
        potency: null,
        release: null
      }
    ]
  })

  expect(pressedIn('무기 교체')).toBe('Beast-Saw')
})

it('서약 본체는 서약 카탈로그의 그림으로 선택 칸과 목록에 보이고 카탈로그에 없는 본체는 빈 칸이다', async () => {
  const icon = 'https://skilltab.test/oath-item/primeval.webp'
  const catalog = {
    ...oathCatalogFixture.characterDetail,
    items: [{ name: '세계를 태우는 용투 서약', rarity: '태초', icon }]
  }
  server.use(oathCatalogHandlers.catalog(catalog))
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  await vi.waitFor(() => expect(iconsIn(control('서약 본체'))).toEqual([icon]))
  const options = await openSelect('서약 본체')
  const optionIcons = options.map(iconsIn)
  expect(optionIcons[3]).toEqual([icon])
  expect(optionIcons.toSpliced(3, 1).flat()).toEqual([])
})

it('태초가 3개면 일반 결정의 등급 선택 목록에 태초가 없다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await chooseCrystal(4)
  const options = await openSelect('결정 4 등급')
  expect(options.map((option) => option.textContent)).toEqual(['유니크', '레전더리', '에픽'])
})

it('태초 교환은 태초 3칸만 열고 두 칸의 등급과 조율을 한 번에 교환하고 되돌린다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await chooseCrystal(10)
  await act(async () => actionButton('태초 교환').click())
  const tiles = buttonsIn('광휘 결정')
  expect(
    tiles.filter((button) => !button.disabled).map((button) => button.getAttribute('aria-label'))
  ).toEqual(['결정 1 태초 교환', '결정 2 태초 교환', '결정 3 태초 교환'])
  expect(control('광휘 결정').textContent).not.toContain('교환')
  await act(async () => actionButton('취소').click())
  expect(buttonsIn('광휘 결정').every((button) => !button.disabled)).toBe(true)
  await act(async () => actionButton('태초 교환').click())
  await act(async () => control('결정 2 태초 교환').click())
  const variants = oathCrystalVariantsOf(DRAGON_OATH_SET)
  const prime = variants.find(({ rarity }) => rarity === '태초')!
  const epic = variants.find(({ rarity }) => rarity === '에픽')!
  await vi.waitFor(() =>
    expect(bodies).toEqual([
      { equipment: [] },
      {
        equipment: [],
        oath: [
          { slotNo: 6, tune: 0, variantId: prime.id },
          { slotNo: 9, tune: 1, variantId: epic.id }
        ]
      }
    ])
  )
  expect(control('결정 11 에픽').textContent).toBe('I')
  expect(control('결정 1 태초').getAttribute('aria-pressed')).toBe('true')
  await act(async () => actionButton('되돌리기').click())
  expect(control('결정 10 에픽').textContent).toBe('I')
  expect(control('결정 10 에픽').getAttribute('aria-pressed')).toBe('true')
  expect(resetButton().disabled).toBe(true)
})

function upgradeOptionOf(step: number, kind: OathUpgradeKind): string {
  return oathUpgradeSteps()[step - 1]!.options.find((option) => option.kind === kind)!.option
}

it('진의는 구간별로 다른 옵션을 표시하고 선택한 단계의 옵션만 바꾼다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  expect(buttonNames('진의 4단계 선택')).toEqual(['최종 데미지', '쿨타임 감소', '서약 포인트'])
  expect(buttonNames('진의 5단계 선택')).toEqual(['이동속도', '범위', '방어력'])
  await press('진의 4단계 선택', '서약 포인트')
  await press('진의 5단계 선택', '범위')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.oathUpgrade?.slice(2, 5)).toEqual([
      { step: 3, option: '내면의 조율' },
      { step: 4, option: '구원의 언약' },
      { step: 5, option: '숭고한 동행' }
    ])
  )
})

it('진의는 원하는 단계로 내리거나 올리고 현재 단계를 다시 누르면 한 단계 내린다', async () => {
  const worn = ['고요한 호흡', '자애의 마음', '내면의 조율', '신념의 대가', '이어진 걸음'].map(
    (option, index) => ({ step: index + 1, option })
  )
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  expect(buttonNames('1~4단계')).toEqual(['1', '2', '3', '4'])
  expect(buttonNames('5~9단계')).toEqual(['5', '6', '7', '8', '9'])
  expect(control('진의 9단계').getAttribute('aria-pressed')).toBe('true')
  await act(async () => control('진의 5단계').click())
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], oathUpgrade: worn }))
  expect(control('진의 5단계').getAttribute('aria-pressed')).toBe('true')
  expect(control('진의 6단계').getAttribute('aria-pressed')).toBe('false')
  await act(async () => control('진의 1단계').click())
  await act(async () => control('진의 1단계').click())
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], oathUpgrade: [] }))
  await act(async () => control('진의 6단계').click())
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      oathUpgrade: [1, 2, 3, 4, 5, 6].map((step) => ({
        step,
        option: upgradeOptionOf(step, step <= 4 ? 'Damage' : 'Speed')
      }))
    })
  )
  expect(control('진의 2단계').getAttribute('aria-pressed')).toBe('true')
  expect(control('진의 7단계').getAttribute('aria-pressed')).toBe('false')
})

// scoresFor는 고른 아바타 프리셋과 스위칭 레벨도 칭호처럼 1,000점으로 센다.
const ONE_CHOICE_SCORES = ['1,001,000', '+1,000']

function editorTitle(): string | null | undefined {
  return container.querySelector('aside h3')?.textContent
}

it('짙편린 수를 바꿔도 등록 부위와 선택한 장비는 유지하고 합계만 비교한다', async () => {
  await render(withSwitchingEquipment(characterDetailFixture('dealer'), 9))
  await waitForScores(UNCHANGED_SCORES)
  const switching = windowSection('버프 강화, 스위칭')!
  const fragments = switching.querySelector('section[aria-label="짙편린"]')!
  const quantities = fragments.querySelectorAll('input[aria-label$=" 짙편린 부위 수"]')
  const slots = fragments.querySelectorAll('button[data-grade]')
  const total = () => fragments.querySelector('output')?.textContent
  expect(switching.textContent?.split('짙편린')).toHaveLength(2)
  expect(quantities).toHaveLength(2)
  expect(slots).toHaveLength(12)
  for (const input of quantities) {
    expect(input.compareDocumentPosition(slots[0]!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  }
  expect(total()).toBe('9 / 12부위')
  expect(numberValue('유니크 짙편린 부위 수')).toBe('9')
  await act(async () => control('반지 유니크').click())
  await act(async () => control('유니크 짙편린 부위 수 최대').click())
  expect(total()).toBe('9에서 12 / 12부위')
  expect(fragments.querySelectorAll('button[aria-label$=" 유니크"]')).toHaveLength(9)
  expect(fragments.textContent).toContain('짙은 심연의 편린 반지 : 광적인 믿음반지, 유니크')

  await step('레전더리 짙편린 부위 수 올리기', 1)
  expect(numberValue('유니크 짙편린 부위 수')).toBe('11')
  expect(numberValue('레전더리 짙편린 부위 수')).toBe('1')
  expect(total()).toBe('9에서 12 / 12부위')
  await step('유니크 짙편린 부위 수 내리기', 3)
  expect(total()).toBe('9 / 12부위')
  await act(async () => control('귀걸이 미장착').click())
  expect(fragments.textContent).toContain('귀걸이, 미장착')
})

function withMixedSwitchingEquipment() {
  const detail = withSwitchingEquipment(characterDetailFixture('dealer'), 9)
  const ring = detail.buff.equipment!.equipment.find(({ slotId }) => slotId === 'RING')!
  ring.itemRarity = '레전더리'
  ring.itemName = '극한의 심연의 편린 반지 : 광적인 믿음'

  return detail
}

it('짙편린 수량을 바꾸기 전과 초기화 후에는 레전더리를 포함한 등록 합계만 표시한다', async () => {
  await render(withMixedSwitchingEquipment())
  await waitForScores(UNCHANGED_SCORES)
  const total = () => panel('짙편린').querySelector('output')?.textContent
  expect(total()).toBe('9 / 12부위')
  expect(bodies).toEqual([{ equipment: [] }])

  await step('유니크 짙편린 부위 수 내리기', 1)
  await waitForScores(ONE_CHOICE_SCORES)
  expect(total()).toBe('9에서 7 / 12부위')
  expect(bodies.at(-1)).toEqual({ equipment: [], switchingEquipment: 7 })

  await act(async () => resetButton().click())
  await waitForScores(UNCHANGED_SCORES)
  expect(total()).toBe('9 / 12부위')

  await step('레전더리 짙편린 부위 수 올리기', 2)
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], legendarySwitching: 2 }))
  expect(total()).toBe('9에서 10 / 12부위')
})

it('등록 합계에는 유니크와 레전더리를 모두 세고 최대 수량은 마지막으로 올린 등급에 맞춘다', async () => {
  await render(withMixedSwitchingEquipment())
  await waitForScores(UNCHANGED_SCORES)

  await act(async () => control('레전더리 짙편린 부위 수 최대').click())
  expect(numberValue('유니크 짙편린 부위 수')).toBe('0')
  expect(numberValue('레전더리 짙편린 부위 수')).toBe('12')
  await step('유니크 짙편린 부위 수 올리기', 1)
  expect(numberValue('레전더리 짙편린 부위 수')).toBe('11')
  expect(panel('짙편린').querySelector('output')?.textContent).toBe('9에서 12 / 12부위')
  await act(async () => control('반지 레전더리').focus())
  expect(panel('짙편린').textContent).toContain(
    '극한의 심연의 편린 반지 : 광적인 믿음반지, 레전더리'
  )
})

it('버퍼는 주 버프 스킬의 지금 레벨만 보이고 짙편린 칸이 없다', async () => {
  await render(characterDetailFixture('buffer'))
  await waitForScores(UNCHANGED_SCORES, '버프 점수')
  expect(windowSection('버프 강화, 스위칭')?.textContent).toContain('러블리 템포')
  expect(numberValue('스위칭 레벨')).toBe('30')
  expect(has('유니크 짙편린 부위 수')).toBe(false)
})

it('등록 레벨이 선택 범위 밖이면 스테퍼로 허용 상한과 원래 레벨 사이를 오간다', async () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.buff.equipment!
  const skillInfo = equipment.skillInfo!
  const buff = {
    ...detail.buff,
    equipment: {
      ...equipment,
      skillInfo: { ...skillInfo, option: { ...skillInfo.option!, level: 23 } }
    }
  }
  await render({ ...detail, buff })
  await waitForScores(UNCHANGED_SCORES)
  expect(numberValue('스위칭 레벨')).toBe('23')
  await step('스위칭 레벨 내리기', 1)
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], buffLevel: 20 }))
  await step('스위칭 레벨 올리기', 1)
  expect(numberValue('스위칭 레벨')).toBe('23')
  expect(resetButton().disabled).toBe(true)
})

it('종결 아바타 프리셋이 없는 전직도 개별 엠블렘 영역을 볼 수 있다', async () => {
  const detail = characterDetailFixture('dealer')
  await render({ ...detail, character: { ...detail.character, jobGrowId: 'unknown-job-grow' } })
  await waitForScores(UNCHANGED_SCORES)
  expect(windowSectionTitles()).toEqual([
    '장비',
    '서약',
    '묵언의 진의',
    '아바타, 엠블렘',
    '버프 강화, 스위칭',
    '크리쳐 아티팩트'
  ])
})

it('버프 강화 스킬을 등록하지 않은 버퍼는 스위칭이 없다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({ ...detail, buff: { ...detail.buff, equipment: null } })
  await waitForScores(UNCHANGED_SCORES, '버프 점수')
  expect(windowSection('버프 강화, 스위칭')).toBeNull()
  expect(has('스위칭 레벨')).toBe(false)
})

it('스위칭 레벨은 배운 레벨부터 10레벨 위까지 조작하고 원래 값으로 돌아오면 변경을 지운다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await step('스위칭 레벨 내리기', 6)
  expect(numberValue('스위칭 레벨')).toBe('10')
  expect(control('스위칭 레벨 내리기').hasAttribute('disabled')).toBe(true)
  await act(async () => control('스위칭 레벨 최대').click())
  await waitForScores(ONE_CHOICE_SCORES)
  expect(bodies.at(-1)).toEqual({ equipment: [], buffLevel: 20 })
  expect(numberValue('스위칭 레벨')).toBe('20')
  expect(control('스위칭 레벨 올리기').hasAttribute('disabled')).toBe(true)
  expect(resetButton().disabled).toBe(false)
  await step('스위칭 레벨 내리기', 4)
  await waitForScores(UNCHANGED_SCORES)
  expect(numberValue('스위칭 레벨')).toBe('16')
  expect(resetButton().disabled).toBe(true)
})

it('딜러가 짙편린 칸에서 부위 수를 12까지 올리면 그 수를 요청하고, 지금 등록한 수로 돌아오면 원본 점수로 돌아간다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  expect(numberValue('유니크 짙편린 부위 수')).toBe('0')
  expect(control('유니크 짙편린 부위 수 내리기').hasAttribute('disabled')).toBe(true)

  await act(async () => control('유니크 짙편린 부위 수 최대').click())

  await waitForScores(ONE_CHOICE_SCORES)
  expect(bodies.at(-1)).toEqual({ equipment: [], switchingEquipment: 12 })
  expect(numberValue('유니크 짙편린 부위 수')).toBe('12')
  expect(control('유니크 짙편린 부위 수 올리기').hasAttribute('disabled')).toBe(true)
  expect(resetButton().disabled).toBe(false)

  await step('유니크 짙편린 부위 수 내리기', 12)

  await waitForScores(UNCHANGED_SCORES)
  expect(resetButton().disabled).toBe(true)
})

it('아바타에서 종결 아바타와 엠블렘을 고르면 프리셋을 요청하고, 현재 착용 아바타로 돌아오면 원본 점수로 돌아간다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  expect(buttonNames('아바타 프리셋')).toEqual(['현재 착용', '종결'])
  expect(pressedIn('아바타 프리셋')).toBe('현재 착용')

  await press('아바타 프리셋', '종결')

  await waitForScores(ONE_CHOICE_SCORES)
  expect(bodies.at(-1)).toEqual({ equipment: [], avatarPreset: 'best' })
  expect(pressedIn('아바타 프리셋')).toBe('종결')

  await press('아바타 프리셋', '현재 착용')

  await waitForScores(UNCHANGED_SCORES)
  expect(pressedIn('아바타 프리셋')).toBe('현재 착용')
  expect(resetButton().disabled).toBe(true)
})

it('초기화하면 고른 아바타 프리셋, 스위칭 레벨과 짙편린 부위 수를 함께 되돌린다', async () => {
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await press('아바타 프리셋', '종결')
  await step('스위칭 레벨 내리기', 4)
  await step('유니크 짙편린 부위 수 올리기', 2)
  await waitForScores(['1,003,000', '+3,000'])
  expect(control('버프 강화 광적인 믿음 Lv. 12').nextElementSibling?.textContent).toBe('-4')
  expect(bodies.at(-1)).toEqual({
    equipment: [],
    avatarPreset: 'best',
    buffLevel: 12,
    switchingEquipment: 2
  })

  await act(async () => resetButton().click())

  await waitForScores(UNCHANGED_SCORES)
  expect(pressedIn('아바타 프리셋')).toBe('현재 착용')
  expect(numberValue('스위칭 레벨')).toBe('16')
  expect(numberValue('유니크 짙편린 부위 수')).toBe('0')
})

function enchantTiers(slotLabel: string): string[] {
  const labels = control(`${slotLabel} 마법부여`).querySelectorAll(
    ':scope > div > span:first-child'
  )

  return [...labels].map((label) => label.textContent ?? '')
}

function wornEnchantIcon(slotLabel: string): Element {
  const worn = control(`${slotLabel} 마법부여`).querySelector('button[aria-pressed="true"]')
  expect(worn, slotLabel).not.toBeNull()

  return worn!.firstElementChild!
}

async function openDealerPants(): Promise<void> {
  await render(characterDetailFixture('dealer'))
  await waitForScores(['1,000,000', null])
  await chooseEnchant('하의')
}

it('장비 표에서 착용한 마법부여와 새로 고른 마법부여의 주 옵션만 마법부여 색으로 표시한다', async () => {
  await openDealerPants()

  expect(control('무기 마법부여 선택').querySelector('.text-game-enchant')?.textContent).toBe(
    '화속성 강화 +15, 명속성 강화 +15'
  )

  await press('하의 마법부여', '최종 데미지 증가 +3%')
  expect(control('하의 마법부여 선택').querySelector('.text-game-enchant')?.textContent).toBe(
    '최종 데미지 증가 +3%'
  )

  await press('하의 마법부여', '공격력 +110, 올스탯 +80')
  expect(control('하의 마법부여 선택').textContent).toBe('공격력 +110, 올스탯 +80')
  expect(control('하의 마법부여 선택').querySelector('.text-game-enchant')).toBeNull()
})

it('마법부여는 현재, 종결, 준종결, 배럭 구획 순서이고 선택지가 없는 구획은 그리지 않는다', async () => {
  await openDealerPants()

  expect(enchantTiers('하의')).toEqual(['종결', '준종결', '배럭'])

  await chooseEnchant('목걸이')

  expect(enchantTiers('목걸이')).toEqual(['현재', '종결'])
})

it('골드 카드만 있는 선택지는 가장 싼 카드만 보이고, 재화로 사는 카드는 개수와 재화를, 올린 아이콘이 있으면 그 아이콘을 보인다', async () => {
  await openDealerPants()
  const [final, , , orb] = buttonsIn('하의 마법부여')

  expect(final!.textContent).toContain('26,498,500')
  expect(final!.textContent).not.toContain('합성 비싼 하의 카드')
  expect(final!.querySelector('img')!.getAttribute('src')).toContain(
    '42ee831ce6b283ecd8b06969caad7894'
  )
  expect(orb!.textContent).toContain('120')
  expect(orb!.querySelector('img[alt="합성 교환 주화"]')).not.toBeNull()
  expect(orb!.querySelector('img')!.getAttribute('src')).toContain('/api/lab/item-icon?')
})

it('골드 카드와 재화로 사는 카드가 한 선택지에 있으면 가장 싼 골드 카드와 첫 재화 카드를 보이고 아이콘은 골드 카드의 것이다', async () => {
  await openDealerPants()
  const [, , barracks] = buttonsIn('하의 마법부여')

  expect(barracks!.textContent).toContain('48,888')
  expect(barracks!.textContent).toContain('240')
  expect(barracks!.textContent).not.toContain('합성 남는 하의 보주')
  expect(barracks!.querySelector('img')!.getAttribute('src')).toContain(
    '42ee831ce6b283ecd8b06969caad7894'
  )
})

it('버퍼 캐릭터에는 버퍼 선택지만 보인다', async () => {
  await render(characterDetailFixture('buffer'))
  await expect.poll(() => has('상의 장비 선택')).toBe(true)
  await chooseEnchant('상의')

  expect(buttonNames('상의 마법부여')).toContainEqual(expect.stringContaining('12,000,000'))
})

it('현재 줄은 착용한 마법부여와 표시가 같은 선택지의 첫 카드 아이콘을 보이고, 같은 선택지가 없으면 빈 아이콘 칸이다', async () => {
  await openDealerPants()

  expect(wornEnchantIcon('하의').getAttribute('src')).toContain('42ee831ce6b283ecd8b06969caad7894')
  expect(pressedIn('하의 마법부여')).toContain('착용 중')

  await chooseEnchant('목걸이')

  expect(wornEnchantIcon('목걸이').tagName).toBe('SPAN')
})

it('마법부여 목록을 받지 못해도 현재 줄을 빈 아이콘 칸으로 두고 실패 문구를 보이며, 강화를 바꾸면 계산을 요청한다', async () => {
  server.use(enchantOptionsHandlers.failure)
  await openDealerPants()

  await expect
    .poll(() => control('하의 마법부여').textContent)
    .toContain('마법부여 목록을 불러오지 못했습니다.')
  expect(enchantTiers('하의')).toEqual(['현재'])
  expect(wornEnchantIcon('하의').tagName).toBe('SPAN')

  await step('하의 수치 올리기', 1)

  await waitForScores(['1,000,001', '+1'])
})

it('실험실 목록을 받지 못하면 칭호는 착용 칭호와 실패 문구만 보인다', async () => {
  server.use(enchantOptionsHandlers.failure)
  await render(characterDetailFixture('dealer'))
  await expect.poll(() => has('상의 장비 선택')).toBe(true)

  await choose('칭호')

  await expect
    .poll(() => slotItemList('칭호 교체').textContent)
    .toContain('칭호 목록을 불러오지 못했습니다.')
  expect(slotItemNames('칭호 교체')).toEqual(['프로스트의 전설 플래티넘'])
})

it('마법부여 목록을 받는 동안에는 현재 줄만 빈 아이콘 칸으로 둔다', async () => {
  server.use(enchantOptionsHandlers.loading)
  await openDealerPants()

  expect(enchantTiers('하의')).toEqual(['현재'])
  expect(wornEnchantIcon('하의').tagName).toBe('SPAN')
  expect(control('하의 마법부여').textContent).not.toContain('불러오지 못했습니다')
})

async function reopen(detail: CharacterDetailView, saved: SavedChangesProps): Promise<void> {
  await act(async () => root.unmount())
  root = createRoot(container)
  bodies = []
  await render(detail, scoresFor, () => HttpResponse.json(detail), saved)
}

it('바꾼 값을 주소에 남기고, 그 주소로 다시 열면 같은 값으로 같은 변경을 요청한다', async () => {
  const detail = characterDetailFixture('dealer')
  const saves: (string | undefined)[] = []
  await render(detail, scoresFor, () => HttpResponse.json(detail), {
    onChangesSave: (saved) => saves.push(saved)
  })
  await waitForScores(UNCHANGED_SCORES)

  await pick('장비 세트 선택', '그림자에 숨은 죽음 세트')
  await choose('무기')
  await step('무기 수치 올리기', 2)
  await chooseEnchant('하의')
  await press('하의 마법부여', '최종 데미지 증가 +3%')
  await choose('칭호')
  await pressSlotItem('칭호 교체', '진정한 각성을 이룬 자')
  await pick('서약 세트', '어둠에 잠긴 그림자 서약')
  await chooseCrystal(11)
  await press('결정 11 조율', 'III')
  await act(async () => control('진의 3단계').click())
  await act(async () => control('진의 5단계').click())
  await press('아바타 프리셋', '종결')
  await act(async () => control('스위칭 레벨 최대').click())
  await step('유니크 짙편린 부위 수 올리기', 2)
  await vi.waitFor(() => expect(bodies.at(-1)?.switchingEquipment).toBe(2))
  const changedBody = bodies.at(-1)
  const saved = saves.at(-1)

  expect(saved).toBeDefined()

  await reopen(detail, { savedChanges: saved })

  await vi.waitFor(() => expect(bodies.at(-1)).toEqual(changedBody))
  expect(bodies).not.toContainEqual({ equipment: [] })
  expect(reinforceOf('무기')).toBe('+12')
  expect(resetButton().disabled).toBe(false)
})

it('초기화하면 주소에서 바꾼 값을 지운다', async () => {
  const saves: (string | undefined)[] = []
  await render(characterDetailFixture('dealer'), scoresFor, undefined, {
    onChangesSave: (saved) => saves.push(saved)
  })
  await waitForScores(UNCHANGED_SCORES)
  await step('무기 수치 올리기', 1)

  await act(async () => resetButton().click())

  expect(saves.at(-2)).toBeDefined()
  expect(saves.at(-1)).toBeUndefined()
})

it('주소의 값을 읽을 수 없으면 착용한 값으로 연다', async () => {
  await render(characterDetailFixture('dealer'), scoresFor, undefined, {
    savedChanges: 'not-a-saved-value'
  })

  await waitForScores(UNCHANGED_SCORES)
  expect(bodies).toEqual([{ equipment: [] }])
  expect(resetButton().disabled).toBe(true)
})

it('주소의 값 가운데 지금 고를 수 없는 부위와 스위칭 레벨은 착용한 값으로 두고 나머지는 그대로 연다', async () => {
  const weapon = { reinforce: 10, amplified: false, enchantId: null, potency: null, release: null }
  const savedChanges = encodeChanges({
    ...NO_CHANGES,
    equipment: {
      WEAPON: { ...weapon, variantId: SCYTHE_LEGACY_PRIMEVAL, tune: 0 },
      // 선택 목록에 없는 합성 id다.
      JACKET: { ...weapon, reinforce: 0, variantId: 'f'.repeat(32), tune: 0 }
    },
    buffLevel: 999
  })
  await render(characterDetailFixture('dealer'), scoresFor, undefined, { savedChanges })

  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [{ ...WEAPON_CHANGE, ...KEPT_ITEM, variantId: SCYTHE_LEGACY_PRIMEVAL, tune: 0 }]
    })
  )
  expect(weaponCell()).toBe('소울 프레데터')
})

async function openBulk(): Promise<void> {
  const button = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    ({ textContent }) => textContent === '일괄 변경'
  )
  expect(button).toBeDefined()
  await act(async () => button!.click())
}

it('일괄 변경 패널은 제목을 반복하지 않고 닫기 버튼으로 접을 수 있다', async () => {
  await render(characterDetailFixture('dealer'), scoresFor)
  await waitForScores(UNCHANGED_SCORES)
  await openBulk()

  const panel = container.querySelector('aside[aria-label="일괄 변경"]')!
  const close = panel.querySelector<HTMLButtonElement>('button[aria-label="닫기"]')!
  expect(panel.textContent).not.toContain('일괄 변경')
  expect(actionButton('일괄 변경').getAttribute('aria-expanded')).toBe('true')
  await act(async () => close.click())
  expect(container.querySelector('aside[aria-label="일괄 변경"]')).toBeNull()
  expect(actionButton('일괄 변경').getAttribute('aria-expanded')).toBe('false')
})

it('일괄 변경에서 장비와 마법부여를 되돌린 뒤 같은 선택을 다시 적용한다', async () => {
  await render(characterDetailFixture('dealer'), scoresFor)
  await waitForScores(UNCHANGED_SCORES)
  expect(has('장비 전체 선택')).toBe(false)
  await openBulk()

  await press('장비 일괄 변경', '에픽')
  expect(pressedIn('장비 일괄 변경')).toBe('에픽')
  await press('장비 일괄 변경', '잠식')
  expect(pressedIn('장비 일괄 변경')).toBe('잠식')
  const jacket = variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '잠식')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toContainEqual(
      expect.objectContaining({ slotId: 'JACKET', variantId: jacket.id })
    )
  )
  await act(async () => actionButton('되돌리기').click())
  expect(pressedIn('장비 일괄 변경')).toBe('에픽')
  await press('장비 일괄 변경', '잠식')
  expect(pressedIn('장비 일괄 변경')).toBe('잠식')

  await press('마법부여 일괄 변경', '종결')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ slotId: 'JACKET', variantId: jacket.id }),
        expect.objectContaining({ slotId: 'PANTS', enchantId: DEALER_PANTS_FINAL })
      ])
    )
  )
  await press('마법부여 일괄 변경', '준종결')
  expect(pressedIn('마법부여 일괄 변경')).toBe('준종결')
  await act(async () => actionButton('되돌리기').click())
  expect(pressedIn('마법부여 일괄 변경')).toBe('종결')
  await press('마법부여 일괄 변경', '준종결')
  expect(pressedIn('마법부여 일괄 변경')).toBe('준종결')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ slotId: 'JACKET', variantId: jacket.id }),
        expect.objectContaining({ slotId: 'PANTS', enchantId: DEALER_PANTS_WORN })
      ])
    )
  )

  await choose('상의')
  expect(container.querySelector('aside')?.getAttribute('aria-label')).toBe('상의 장비')
})

it('일괄 마법부여는 목록을 받은 뒤에 선택할 수 있다', async () => {
  const response = Promise.withResolvers<Response>()
  server.use(http.get(ENCHANT_OPTIONS_URL, () => response.promise))
  await render(characterDetailFixture('dealer'), scoresFor)
  await waitForScores(UNCHANGED_SCORES)
  await openBulk()

  const best = buttonsIn('마법부여 일괄 변경')[0]!
  expect(best.matches(':disabled, [aria-disabled="true"]')).toBe(true)
  await press('마법부여 일괄 변경', '종결')
  expect(pressedIn('마법부여 일괄 변경')).toBeNull()
  expect(bodies).toEqual([{ equipment: [] }])

  await act(async () => response.resolve(HttpResponse.json(enchantOptionsFixture)))
  await vi.waitFor(() => expect(best.matches(':disabled, [aria-disabled="true"]')).toBe(false))
  await press('마법부여 일괄 변경', '종결')
  expect(pressedIn('마법부여 일괄 변경')).toBe('종결')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toContainEqual(
      expect.objectContaining({ slotId: 'PANTS', enchantId: DEALER_PANTS_FINAL })
    )
  )
})

function actionButton(name: string) {
  const button = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === name
  )
  expect(button, name).toBeDefined()

  return button!
}

it('일괄 증폭은 13강 장비를 포함한 11부위에 적용하고 한 번에 되돌린다', async () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'JACKET' ? { ...item, reinforce: 13 } : item
  )
  const saves: (string | undefined)[] = []
  await render({ ...detail, equipment: { ...detail.equipment, equipment } }, scoresFor, undefined, {
    onChangesSave: (saved) => saves.push(saved)
  })
  await waitForScores(UNCHANGED_SCORES)
  expect(container.textContent).toContain('1부위 하락')
  await act(async () => actionButton('일괄 적용 (무기 제외)').click())
  await waitForScores(['1,000,132', '+132'])
  expect(container.textContent).not.toContain('부위 하락')
  const saved = saves.at(-1)
  expect(saved).toBeDefined()
  expect(bodies.at(-1)?.equipment.map(({ slotId }) => slotId)).toEqual([
    'JACKET',
    'SHOULDER',
    'PANTS',
    'SHOES',
    'WAIST',
    'AMULET',
    'WRIST',
    'RING',
    'SUPPORT',
    'MAGIC_STON',
    'EARRING'
  ])
  for (const item of bodies.at(-1)!.equipment) {
    expect(item).toMatchObject({ amplified: true, reinforce: 12 })
  }
  await step('무기 수치 올리기', 1)
  await act(async () => actionButton('되돌리기').click())
  expect(reinforceOf('무기')).toBe('+10')
  expect(reinforceOf('상의')).toBe('+12')
  expect(saves.at(-1)).toBe(saved)
  await act(async () => actionButton('되돌리기').click())
  await waitForScores(UNCHANGED_SCORES)
  expect(reinforceOf('상의')).toBe('+13')
  expect(saves.at(-1)).toBeUndefined()
  expect(actionButton('되돌리기').disabled).toBe(true)
})

it('태초 레거시의 인라인 조율과 풀조율은 완료 아이템을 같은 방식으로 요청한다', async () => {
  const detail = characterDetailFixture('dealer')
  const equipment = detail.equipment.equipment.map((item) =>
    item.slotId === 'WEAPON'
      ? { ...item, itemId: SCYTHE_LEGACY_PRIMEVAL, weaponRelease: null, tune: [] }
      : item
  )
  await render({ ...detail, equipment: { ...detail.equipment, equipment } })
  await waitForScores(UNCHANGED_SCORES)
  const complete = { ...WEAPON_CHANGE, ...KEPT_ITEM, variantId: '4594a10b84a066d7a78477f9ddd4f142' }

  expect(buttonNames('무기 조율')).toEqual(['0', 'I', 'II', 'III', '완료'])
  await press('무기 조율', '완료')
  await vi.waitFor(() => expect(bodies.at(-1)?.equipment).toEqual([complete]))
  expect(pressedIn('무기 조율')).toBe('완료')
  expect(weaponCell()).toBe('검은 질병의 소울 프레데터')
  await press('무기 조율', 'II')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toEqual([{ ...WEAPON_CHANGE, ...KEPT_ITEM, tune: 2 }])
  )

  await act(async () => actionButton('풀조율').click())
  await vi.waitFor(() => expect(bodies.at(-1)?.equipment).toContainEqual(complete))
  expect(bodies.at(-1)?.equipment).toContainEqual(
    expect.objectContaining({ slotId: 'JACKET', tune: 3 })
  )
  expect(bodies.at(-1)?.equipment).toContainEqual(
    expect.objectContaining({ slotId: 'PANTS', tune: 3 })
  )
  expect(bodies.at(-1)?.oath).toBeUndefined()
})

it('변경 내역은 등급 변경에 따른 자동 변경과 마법부여 가격을 구분한다', async () => {
  await openDealerPants()
  await press('하의 마법부여', '최종 데미지 증가 +3%')
  await choose('상의')
  await press('상의 교체', variantOf(SOUL_FAIRY_SET, 'JACKET', '에픽', '잠식').item.itemName)
  await act(async () => actionButton('변경 12').click())
  const dialog = document.querySelector('[role="dialog"]')
  expect(dialog?.textContent).toContain('직접 변경 2')
  expect(dialog?.textContent).toContain('자동 변경 10')
  expect(dialog?.textContent).toContain('확인된 골드 소계 26,498,500 골드')
})

it('목록을 기다리거나 조회에 실패해도 착용한 플래티넘과 아티팩트를 표시한다', async () => {
  const detail = characterDetailFixture('dealer')
  const pants = detail.avatar.find((part) => part.slotId === 'PANTS')!
  const buffPants = {
    ...pants,
    emblems: [{ ...pants.emblems[0]!, itemName: '플래티넘 엠블렘[버프 스킬]' }]
  }
  const response = Promise.withResolvers<Response>()
  server.use(http.get(ENCHANT_OPTIONS_URL, () => response.promise))
  const savedChanges = encodeChanges({
    ...NO_CHANGES,
    artifacts: { BLUE: null },
    buffPlatinum: { PANTS: null }
  })
  await render(
    {
      ...detail,
      buff: { ...detail.buff, avatar: { ...detail.buff.avatar!, avatar: [buffPants] } }
    },
    scoresFor,
    undefined,
    { savedChanges }
  )
  await waitForScores(UNCHANGED_SCORES)
  function checkEquipped(status: string) {
    expect(control('상의 플래티넘 엠블렘').textContent).toBe('배틀액스 마스터리')
    expect(control('버프강화 하의 플래티넘').textContent).toBe('버프 스킬')
    expect(control('버프강화 상의 플래티넘').textContent).toBe('빈칸')
    expect(control('아티팩트 레드 선택').textContent).toBe('타오르는 황혼의 공명')
    expect(control('아티팩트 블루 선택').textContent).toBe('기민한 적룡의 날개')
    expect(control('아티팩트 블루 선택').querySelector(`.${rarityTextClasses.rare}`)).not.toBeNull()
    expect(control('아티팩트 블루 선택').matches(':disabled, [aria-disabled="true"]')).toBe(true)
    for (const section of ['아바타, 엠블렘', '크리쳐 아티팩트']) {
      expect(windowSection(section)?.querySelector('[role="status"]')?.textContent).toBe(status)
    }
  }
  checkEquipped('목록 불러오는 중')
  await act(async () => response.resolve(new HttpResponse(null, { status: 500 })))
  await vi.waitFor(() => checkEquipped('목록 조회 실패'))
})

it('아티팩트는 접두사와 중복 착용 항목 없이 등급 색으로 구분하고 원래 장비로 돌아갈 수 있다', async () => {
  const item = { status: 'ready', itemRarity: '유니크' }
  const worn = { ...item, id: 'standard', itemId: 'a'.repeat(32), itemName: '타오르는 황혼의 공명' }
  const rare = {
    ...item,
    id: 'rare',
    itemId: 'b'.repeat(32),
    itemName: '[PC방] [이벤트] 합성 발톱',
    itemRarity: '레어'
  }
  server.use(
    http.get(ENCHANT_OPTIONS_URL, ({ request }) => {
      const includeRare = new URL(request.url).searchParams.get('includeRareArtifacts') === 'true'

      return HttpResponse.json({
        ...enchantOptionsFixture,
        simulatorCatalog: {
          emblems: { 붉은빛: [], 노란빛: [], 녹색빛: [], 푸른빛: [], 다색: [] },
          platinum: { normal: [], buff: [] },
          artifacts: { RED: includeRare ? [worn, rare] : [worn], BLUE: [], GREEN: [] }
        }
      })
    })
  )
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)

  const label = '아티팩트 레드 선택'
  const options = await openSelect(label)
  expect(options.map((option) => option.textContent)).toEqual([
    '미착용',
    '타오르는 황혼의 공명',
    '합성 발톱'
  ])
  expect(options.map(iconsIn)).toEqual([
    [],
    [iconUrl('5d87be5ea086559ac4cebbf3419be5ec')],
    [iconUrl(rare.itemId)]
  ])
  expect(options[1]?.querySelector(`b.${rarityTextClasses.unique}`)?.textContent).toBe(
    '타오르는 황혼의 공명'
  )
  expect(options[2]?.querySelector(`b.${rarityTextClasses.rare}`)?.textContent).toBe('합성 발톱')
  await act(async () => options[2]!.click())
  await vi.waitFor(() => expect(bodies.at(-1)?.artifacts).toEqual({ RED: 'rare' }))
  expect(control(label).textContent).toBe('합성 발톱')
  await pick(label, '타오르는 황혼의 공명')
  await waitForScores(UNCHANGED_SCORES)
  expect(resetButton().disabled).toBe(true)
  expect(control(label).textContent).toBe('타오르는 황혼의 공명')
})

it('시뮬레이터를 다시 열면 숨긴 착용 아티팩트와 링크에서 복원한 아티팩트를 현재 값에만 표시한다', async () => {
  const label = '아티팩트 레드 선택'
  const worn = {
    id: 'hidden-worn',
    itemId: 'a'.repeat(32),
    itemName: '타오르는 황혼의 공명',
    itemRarity: '유니크',
    status: 'ready'
  }
  const restored = {
    ...worn,
    id: 'hidden',
    itemId: 'b'.repeat(32),
    itemName: '[이벤트] 합성 발톱',
    itemRarity: '레어'
  }
  let hidden = false
  server.use(
    http.get(ENCHANT_OPTIONS_URL, () =>
      HttpResponse.json({
        ...enchantOptionsFixture,
        simulatorCatalog: {
          emblems: { 붉은빛: [], 노란빛: [], 녹색빛: [], 푸른빛: [], 다색: [] },
          platinum: { normal: [], buff: [] },
          artifacts: { RED: hidden ? [] : [worn, restored], BLUE: [], GREEN: [] },
          hiddenArtifacts: { RED: hidden ? [worn, restored] : [], BLUE: [], GREEN: [] }
        }
      })
    )
  )
  await render(characterDetailFixture('buffer'))
  await vi.waitFor(() =>
    expect(control(label).matches(':disabled, [aria-disabled="true"]')).toBe(false)
  )
  expect((await openSelect(label)).map((option) => option.textContent)).toContain('합성 발톱')

  hidden = true
  const savedChanges = encodeChanges({ ...NO_CHANGES, artifacts: { RED: restored.id } })
  await render(characterDetailFixture('dealer'), scoresFor, undefined, { savedChanges })
  await vi.waitFor(() => expect(bodies.at(-1)?.artifacts).toEqual({ RED: restored.id }))
  expect(control(label).textContent).toBe('합성 발톱')
  const options = await openSelect(label)
  expect(options.map((option) => option.textContent)).toEqual(['미착용'])
  await act(async () => options[0]!.click())
  await vi.waitFor(() => expect(bodies.at(-1)?.artifacts).toEqual({ RED: null }))
  await act(async () => resetButton().click())
  expect(control(label).textContent).toBe('타오르는 황혼의 공명')
  expect((await openSelect(label)).map((option) => option.textContent)).toEqual(['미착용'])
})

it('노란빛 일괄 적용 후 목가슴 한 칸만 비우면 나머지 소켓은 그대로 요청한다', async () => {
  const detail = characterDetailFixture('dealer')
  const option = {
    id: 'yellow-emblem',
    itemId: 'a'.repeat(32),
    itemName: '합성 노란빛 엠블렘',
    itemRarity: '유니크',
    status: 'ready'
  }
  server.use(
    http.get(ENCHANT_OPTIONS_URL, () =>
      HttpResponse.json({
        ...enchantOptionsFixture,
        simulatorCatalog: {
          emblems: { 붉은빛: [], 노란빛: [option], 녹색빛: [], 푸른빛: [], 다색: [] },
          platinum: { normal: [], buff: [] },
          artifacts: { RED: [], BLUE: [], GREEN: [] }
        }
      })
    )
  )
  const avatar = ['FACE', 'BREAST'].map((slotId) => ({
    slotId,
    slotName: null,
    itemId: null,
    itemName: null,
    itemRarity: '레어',
    optionAbility: null,
    clone: null,
    emblems: []
  }))
  await render({ ...detail, avatar })
  await waitForScores(UNCHANGED_SCORES)
  await pick('노란빛 엠블렘 일괄 선택', '합성 노란빛 엠블렘')
  await act(async () => actionButton('부위별 소켓').click())
  expect(control('목가슴 노란빛 1').textContent).toBe('합성 노란빛 엠블렘')
  await pick('목가슴 노란빛 1', '빈칸')
  expect(control('노란빛 엠블렘 일괄 선택').textContent).toBe('혼합')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.avatarEmblems).toEqual([
      { slotId: 'BREAST', slotNo: 2, optionId: 'yellow-emblem' },
      { slotId: 'FACE', slotNo: 1, optionId: 'yellow-emblem' },
      { slotId: 'FACE', slotNo: 2, optionId: 'yellow-emblem' }
    ])
  )
})

it('카탈로그를 받은 뒤 유효한 프리셋 엠블렘만 요청하고 부위와 소켓별로 표시한다', async () => {
  const detail = characterDetailFixture('dealer')
  const avatar = {
    slotName: null,
    itemId: null,
    itemName: null,
    itemRarity: '레어',
    optionAbility: null,
    clone: null,
    emblems: []
  }
  const avatarEmblems = [
    { slotId: 'HAIR', slotNo: 1, optionId: 'red-emblem' },
    { slotId: 'HAIR', slotNo: 2, optionId: 'red-emblem' },
    { slotId: 'JACKET', slotNo: 1, optionId: 'platinum-emblem' }
  ] as const
  const savedChanges = encodeChanges({
    ...NO_CHANGES,
    avatarEmblems: [...avatarEmblems, { slotId: 'HEADGEAR', slotNo: 1, optionId: 'deleted-emblem' }]
  })
  const option = {
    itemId: 'a'.repeat(32),
    itemName: '합성 엠블렘',
    itemRarity: '레어',
    status: 'ready'
  } as const
  const response = Promise.withResolvers<Response>()
  server.use(http.get(ENCHANT_OPTIONS_URL, () => response.promise))

  await render(
    {
      ...detail,
      avatar: ['HAIR', 'HEADGEAR', 'JACKET'].map((slotId) => ({ ...avatar, slotId }))
    },
    scoresFor,
    undefined,
    { savedChanges }
  )
  await waitForScores(UNCHANGED_SCORES)
  expect(bodies).toEqual([{ equipment: [] }])
  expect(actionButton('변경 0').disabled).toBe(true)
  expect(resetButton().disabled).toBe(true)

  await act(async () =>
    response.resolve(
      HttpResponse.json({
        ...enchantOptionsFixture,
        simulatorCatalog: {
          emblems: {
            붉은빛: [{ ...option, id: 'red-emblem' }],
            노란빛: [],
            녹색빛: [],
            푸른빛: [],
            다색: []
          },
          platinum: { normal: [{ ...option, id: 'platinum-emblem' }], buff: [] },
          artifacts: { RED: [], BLUE: [], GREEN: [] }
        }
      })
    )
  )
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [], avatarEmblems }))
  expect(resetButton().disabled).toBe(false)
  await act(async () => actionButton('변경 3').click())
  const dialog = document.querySelector('[role="dialog"]')
  expect([...dialog!.querySelectorAll('strong')].map((el) => el.textContent).slice(0, 3)).toEqual([
    '머리 엠블렘 1',
    '머리 엠블렘 2',
    '상의 플래티넘'
  ])
})

it('모바일 빠른 편집에서 시트를 열지 않고 여러 부위의 수치와 조율을 바꾸고 편집 구역을 옮긴다', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === '(width < 768px)', media: query })
  )
  vi.stubGlobal('scrollTo', vi.fn())
  await render(characterDetailFixture('dealer'))
  await waitForScores(UNCHANGED_SCORES)
  await press('빠른 편집', '강화, 증폭')
  await step('상의 수치 올리기', 1)
  await step('하의 수치 올리기', 2)
  await pick('하의 강화 방식', '증폭')
  expect(control('무기 장비 선택, 강화 +10, 개방률 100%').textContent).toContain('개방률 100%')
  await press('빠른 편집', '조율')
  await press('상의 조율', 'II')
  await press('하의 조율', 'III')
  expect(control('상의 장비 선택, 강화 +1, 조율 II').textContent).toContain('강화 +1')
  const pants = control('하의 장비 선택, 증폭 +2, 조율 III')
  expect(pants.textContent).toContain('조율 III')
  expect(pants.textContent).toContain('증폭 +2')
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  await waitForScores(['1,050,003', '+50,003'])
  expect(bodies.at(-1)?.equipment).toMatchObject([
    { slotId: 'JACKET', reinforce: 1, amplified: false, tune: 2 },
    { slotId: 'PANTS', reinforce: 2, amplified: true, tune: 3 }
  ])
  await press('편집 구역', '서약')
  expect(windowSection('서약')).not.toBeNull()
  expect(windowSection('묵언의 진의')).not.toBeNull()
  expect(windowSection('장비')).toBeNull()
  await press('편집 구역', '아바타, 스위칭')
  expect(scoreRows()).toEqual(['1,050,003', '+50,003'])
  expect(fameStat()).toContain('명성')
  expect(windowSection('서약')).toBeNull()
  expect(windowSection('묵언의 진의')).toBeNull()
  await step('유니크 짙편린 부위 수 올리기', 1)
  expect(numberValue('유니크 짙편린 부위 수')).toBe('1')
  expect(document.querySelector('[role="dialog"]')).toBeNull()
})

it('모바일은 장비를 고르지 않고 풀조율을 적용한 뒤 일괄 변경 시트에서 결과를 확인한다', async () => {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === '(width < 768px)', media: query })
  )
  await render(characterDetailFixture('dealer'), (body) => {
    const added = body.equipment.length > 0 ? 100 : 0

    return HttpResponse.json({
      baseline: score(BASELINE),
      simulated: score(BASELINE + added),
      fame: { baseline: 50_000, simulated: 50_000 + added }
    })
  })
  await waitForScores(UNCHANGED_SCORES)
  await act(async () => actionButton('풀조율').click())
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.equipment).toContainEqual(
      expect.objectContaining({ slotId: 'JACKET', tune: 3 })
    )
  )
  await openBulk()
  const sheet = document.querySelector<HTMLElement>('[role="dialog"]')!
  expect(sheet.querySelector('[aria-label="장비 일괄 변경"]')).not.toBeNull()
  expect(sheet.querySelector('[aria-label="마법부여 일괄 변경"]')).not.toBeNull()
  await expect
    .poll(() => sheet.querySelector('footer')?.textContent)
    .toContain('장비 점수1,000,100+100')
  expect(sheet.querySelector('footer')?.textContent).toContain('명성50,100+100')
})
