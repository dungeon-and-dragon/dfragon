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
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { conversionPricesHandlers } from './api/conversion-prices.handlers'
import { enchantOptionsHandlers } from './api/enchant-options.handlers'
import { simulationUrl } from './api/simulation.handlers'
import {
  skillRatesBaseLevelCatalogFixture,
  skillRatesCatalogFixture,
  skillRatesSimulatedFixture
} from './api/skill-rates.fixture'
import {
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
const WEAPON_TYPE_NOTICE =
  '무기 종류를 바꾸면 지금 배운 스킬 그대로 계산합니다. 새 무기 종류의 마스터리를 배우지 않았으면 그 효과는 빠집니다.'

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

beforeEach(() => {
  server.use(
    oathCatalogHandlers.notUploaded,
    conversionPricesHandlers.prices,
    ...enchantOptionsHandlers.options(),
    ...skillWindowHandlers([skillRatesCatalogFixture])
  )
  bodies = []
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
  Screen = CharacterSkillRatesScreen
): Promise<CharacterDetailView> {
  const detail = characterDetailFixture('dealer')
  const { serverId, characterId } = detail.character
  server.use(
    http.get(characterUrl({ serverId, characterId }), () => HttpResponse.json(detail)),
    http.post(simulationUrl({ serverId, characterId }), () =>
      HttpResponse.json({ baseline: null, simulated: null, fame: NO_FAME })
    ),
    skillRatesRoute(detail, (body) => {
      bodies.push(body)

      return respond(body)
    })
  )
  await act(async () =>
    root.render(
      <TestRouter>
        <TestQueryClient>
          <Screen serverId={serverId} characterId={characterId} savedChanges={savedChanges} />
        </TestQueryClient>
      </TestRouter>
    )
  )

  return detail
}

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
    (candidate) => candidate.querySelector('td span.truncate')?.textContent === skillName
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
    (row) => row.querySelector('td span.truncate')?.textContent ?? ''
  )
}

function weaponTypeNotice(): HTMLParagraphElement | undefined {
  return [...panel().querySelectorAll('p')].find(
    (paragraph) => paragraph.textContent === WEAPON_TYPE_NOTICE
  )
}

async function pressWeaponType(name: string): Promise<void> {
  const button = [
    ...container.querySelectorAll<HTMLButtonElement>(':not(aside)[aria-label="무기 종류"] button')
  ].find((candidate) => candidate.textContent === name)
  expect(button, name).toBeDefined()
  await act(async () => button!.click())
}

async function sortBy(label: string): Promise<void> {
  const button = [...panel().querySelectorAll<HTMLButtonElement>('thead button')].find(
    (candidate) => candidate.textContent === label
  )

  expect(button, label).toBeDefined()
  await act(async () => button!.click())
}

it('스킬 퍼쿨 화면은 장비 시뮬레이터 화면에 지금 장비의 퍼쿨 표를 더하고 넓은 화면 표시를 단다', async () => {
  await render(skillRatesResponse())

  await vi.waitFor(() => expect(panel().querySelectorAll('tbody tr')).toHaveLength(3))
  expect(container.querySelector('h1')?.textContent).toBe('스킬 퍼쿨')
  expect(container.querySelector('section[aria-labelledby] h2')?.textContent).toBe('장비')
  expect(container.querySelector('[data-page-width="split"]')).not.toBeNull()
  expect(bodies).toEqual([{ equipment: [] }])
  expect(headings()).toEqual(HEADINGS)
  expect(panel().querySelector('.section-title')?.textContent).toBe('스킬 퍼쿨낫')
  expect(textsOf('세례의 불길')).toEqual({
    스킬: '세례의 불길Lv 512.0초',
    퍼쿨: '22,333',
    변화: '0.0%',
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
    스킬: '세례의 불길Lv 513.2초',
    변화: '-9.1%'
  })
  expect(cellsOf('세례의 불길').변화?.classList).toContain('text-fg-danger')
  expect(textsOf('성화')).toMatchObject({ 스킬: '성화Lv 137.5초', 퍼쿨: '8,320', 변화: '+20.0%' })
  expect(cellsOf('성화').변화?.classList).toContain('text-fg-success')
  expect(textsOf('참수')).toMatchObject({
    스킬: '참수Lv 38412,000%',
    퍼쿨: MISSING_VALUE,
    변화: MISSING_VALUE
  })
})

it('무기 종류를 바꾸면 표 위에 배운 스킬 그대로 계산한다는 안내를 보이고, 착용 종류로 돌아오면 숨긴다', async () => {
  await render(skillRatesResponse())
  await vi.waitFor(() => expect(panel().querySelectorAll('tbody tr')).toHaveLength(3))
  const weaponRow = [...container.querySelectorAll('tbody tr')].find(
    (row) => row.querySelector('td')?.textContent === '무기'
  )
  await act(async () => weaponRow!.querySelector('button')!.click())

  expect(weaponTypeNotice()).toBeUndefined()

  await pressWeaponType('염주')

  expect(weaponTypeNotice()?.classList).toContain('text-fg-muted')

  await pressWeaponType('낫')

  expect(weaponTypeNotice()).toBeUndefined()
})

it('착용 무기가 없어 지금 표가 없으면 바꾼 뒤 퍼쿨만 보이고 변화 칸은 비운다', async () => {
  await render(
    () =>
      HttpResponse.json({ skillRates: { baseline: null, simulated: skillRatesSimulatedFixture } }),
    WEAPON_CHANGED
  )

  await vi.waitFor(() => expect(textsOf('세례의 불길').퍼쿨).toBe('20,303'))
  expect(textsOf('세례의 불길').변화).toBe(MISSING_VALUE)
  expect(panel().querySelector('[role="alert"]')).toBeNull()
})

it('바꾼 장비로 계산하지 못하면 실패 문구와 함께 지금 장비의 표를 보인다', async () => {
  await render(skillRatesResponse(null), WEAPON_CHANGED)

  await vi.waitFor(() =>
    expect(panel().querySelector('[role="alert"]')?.textContent).toBe(
      '바꾼 장비로 퍼쿨을 계산하지 못했습니다.'
    )
  )
  expect(textsOf('세례의 불길')).toMatchObject({ 퍼쿨: '22,333', 변화: '0.0%' })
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

it('장비 시뮬레이터 화면은 퍼쿨 패널이 없고 퍼쿨을 요청하지 않으며 넓은 화면 표시를 달지 않는다', async () => {
  await render(skillRatesResponse(), undefined, CharacterSimulatorScreen)

  await vi.waitFor(() => expect(container.querySelector('h1')?.textContent).toBe('장비 시뮬레이터'))
  await vi.waitFor(() => expect(container.querySelector('table')).not.toBeNull())
  expect(container.querySelector('[data-page-width]')).toBeNull()
  expect([...container.querySelectorAll('h2')].map((heading) => heading.textContent)).not.toContain(
    '스킬 퍼쿨'
  )
  expect(bodies).toEqual([])
})
