// @vitest-environment jsdom
import { HttpResponse, http, type RequestHandler } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { skillWindowHandlers } from '#entities/catalog/api/skill-window.handlers'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { fromBase64Url, toBase64Url } from '#shared/lib/base64url'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'
import { conversionPricesHandlers } from './api/conversion-prices.handlers'
import { enchantOptionsHandlers } from './api/enchant-options.handlers'
import { simulationUrl } from './api/simulation.handlers'
import {
  skillDescriptionsFixture,
  skillLevelingCatalogFixture,
  skillLevelingJobSkillsFixture,
  skillLevelingRatesFixture,
  skillRatesCatalogFixture
} from './api/skill-rates.fixture'
import {
  skillDescriptionsRoute,
  skillLevelingResponse,
  skillLevelingResponseWith,
  skillLevelingResponseWithoutJobSkills,
  skillRatesRoute
} from './api/skill-rates.handlers'
import { SKILL_DESCRIPTIONS_PATH } from './api/useSkillDescriptions'
import { CharacterSkillRatesScreen } from './CharacterSimulatorScreen'
import { NO_CHANGES, type SimulationBody } from './model/simulator-draft'
import { encodeChanges } from './model/simulator-share'

// 캐릭터 상세 fixture의 API 스킬 ID다.
const BAPTISM_FLAME = 'fc7a3f4c2852c832a2f20af63d5d212f'
const SACRED_FIRE = '4b2c90ec226fd40e967875aa5eabefb2'
const BEHEADING = 'c27418ae613c647527200a7ca17d97fd'
// 퍼쿨 응답 fixture의 전직 스킬 목록에만 있는 배우지 않은 스킬의 API 스킬 ID다.
const UNLEARNED = '5d6e7f80910a1b2c3d4e5f6071829304'
// 착용 무기를 레거시 태초 낫으로 바꾼 값이다.
const WEAPON_CHANGE = {
  reinforce: 10,
  amplified: false,
  enchantId: null,
  potency: null,
  release: null,
  variantId: '413aebce4d4cc7c7346aa6e32e27a6dd',
  tune: 0
}
const NO_FAME = { baseline: null, simulated: null }
const LEVEL_LABEL_SUFFIX = / (\d+)레벨$/

let container: HTMLDivElement
let root: Root
let bodies: SimulationBody[]
let saves: (string | undefined)[]

beforeEach(() => {
  server.use(
    oathCatalogHandlers.notUploaded,
    conversionPricesHandlers.prices,
    ...enchantOptionsHandlers.options(),
    ...skillWindowHandlers([skillLevelingCatalogFixture])
  )
  bodies = []
  saves = []
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function render(
  savedChanges?: string,
  respond: typeof skillLevelingResponse = skillLevelingResponse,
  overrides: readonly RequestHandler[] = []
): Promise<void> {
  const detail = characterDetailFixture('dealer')
  const { serverId, characterId } = detail.character
  const detailUrl = characterUrl({ serverId, characterId })
  const equipmentSimulationUrl = simulationUrl({ serverId, characterId })

  server.use(
    http.get(detailUrl, () => HttpResponse.json(detail)),
    ...overrides,
    http.post(equipmentSimulationUrl, () =>
      HttpResponse.json({ baseline: null, simulated: null, fame: NO_FAME })
    ),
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
          <CharacterSkillRatesScreen
            serverId={serverId}
            characterId={characterId}
            savedChanges={savedChanges}
            onChangesSave={(saved) => saves.push(saved)}
          />
        </TestQueryClient>
      </TestRouter>
    )
  )
}

function stubNarrowScreen(): void {
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: query === '(width < 768px)', media: query })
  )
}

async function reopen(savedChanges: string | undefined): Promise<void> {
  await act(async () => root.unmount())
  root = createRoot(container)
  bodies = []
  await render(savedChanges)
}

function viewChip(name: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll<HTMLButtonElement>('[aria-label="보기"] button')].find(
    (button) => button.textContent === name
  )
}

async function showView(name: '장비' | '스킬'): Promise<void> {
  await vi.waitFor(() => expect(viewChip(name)).toBeDefined())
  await act(async () => viewChip(name)!.click())
}

function cell(name: string): HTMLButtonElement {
  const found = [
    ...container.querySelectorAll<HTMLButtonElement>('[aria-label="스킬 창"] button')
  ].find((button) => button.getAttribute('aria-label')?.replace(LEVEL_LABEL_SUFFIX, '') === name)

  expect(found, name).toBeDefined()

  return found!
}

function levelOf(name: string): number {
  return Number(cell(name).getAttribute('aria-label')?.match(LEVEL_LABEL_SUFFIX)?.[1])
}

async function press(name: string, { secondary = false, shift = false } = {}): Promise<void> {
  const event = new MouseEvent(secondary ? 'contextmenu' : 'click', {
    bubbles: true,
    cancelable: true,
    shiftKey: shift
  })

  await act(async () => cell(name).dispatchEvent(event))
}

function tableRowNames(): string[] {
  return [...container.querySelectorAll('tbody tr td [data-skill-name]')].map(
    (name) => name.textContent
  )
}

function skillCellInTable(name: string): Element | null {
  const row = [...container.querySelectorAll('tbody tr')].find(
    (candidate) => candidate.querySelector('td [data-skill-name]')?.textContent === name
  )

  expect(row, name).toBeDefined()

  return row!.querySelector('td')
}

// Base UI Tooltip은 trigger의 mouseenter를 직접 듣는다.
function hover(element: Element, type: 'mouseenter' | 'mouseleave' = 'mouseenter'): Promise<void> {
  return act(async () => {
    element.dispatchEvent(new MouseEvent(type))
  })
}

function tooltipText(): string | undefined {
  return document.querySelector('.tooltip')?.textContent
}

function remainingSp(): string {
  const label = [...container.querySelectorAll('span')].find(
    (span) => span.textContent === '남은 SP'
  )

  expect(label).toBeDefined()

  return label!.nextElementSibling!.textContent
}

function detailRows(scope: Element): Record<string, Element> {
  return Object.fromEntries(
    [...scope.querySelectorAll('dl > div')].map((row) => [
      row.querySelector('dt')?.textContent ?? '',
      row.querySelector('dd')!
    ])
  )
}

function button(scope: ParentNode, label: string): HTMLButtonElement {
  const found = scope.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)
  expect(found, label).not.toBeNull()

  return found!
}

function resetButtonIn(scope: Element | null | undefined): HTMLButtonElement {
  const found = [...(scope?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
    (candidate) => candidate.textContent === '초기화'
  )

  expect(found).toBeDefined()

  return found!
}

function headerReset(): HTMLButtonElement {
  return resetButtonIn(container.querySelector('header'))
}

function skillReset(): HTMLButtonElement {
  return resetButtonIn(container.querySelector('[aria-label="보기"]')?.closest('.section-title'))
}

function savedChanges(): Record<string, unknown> | undefined {
  const saved = saves.at(-1)

  if (saved === undefined) {
    return undefined
  }

  return JSON.parse(fromBase64Url(saved))
}

async function waitForSkillLevels(skillLevels: SimulationBody['skillLevels']): Promise<void> {
  await vi.waitFor(() => expect(bodies.at(-1)?.skillLevels).toEqual(skillLevels))
}

it('좌클릭은 1 올리고 우클릭은 1 내리며, Shift를 누르면 습득 상한과 기본 레벨까지 바꾸고 바꾼 레벨을 퍼쿨 요청에 싣는다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('세례의 불길')).toBe(43))
  expect(remainingSp()).toBe('70')
  await vi.waitFor(() => expect(bodies).toEqual([{ equipment: [] }]))

  await press('세례의 불길')
  expect(levelOf('세례의 불길')).toBe(44)
  expect(remainingSp()).toBe('50')
  await waitForSkillLevels([{ skillId: BAPTISM_FLAME, level: 44 }])

  await press('세례의 불길', { shift: true })
  expect(levelOf('세례의 불길')).toBe(46)
  expect(remainingSp()).toBe('10')

  await press('성화', { secondary: true })
  expect(levelOf('성화')).toBe(9)
  await waitForSkillLevels([
    { skillId: BAPTISM_FLAME, level: 46 },
    { skillId: SACRED_FIRE, level: 9 }
  ])

  await press('세례의 불길', { secondary: true, shift: true })
  expect(levelOf('세례의 불길')).toBe(1)
  await waitForSkillLevels([
    { skillId: BAPTISM_FLAME, level: 1 },
    { skillId: SACRED_FIRE, level: 9 }
  ])
})

it('고른 스킬의 조작 칸에서 [+], [-]로 레벨을 바꾸고, 바꾼 레벨은 편집 영역에만 보인다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))
  await press('성화', { secondary: true })
  const aside = container.querySelector('aside')!

  expect(aside.querySelector('h2')?.textContent).toBe('성화')

  await act(async () => button(aside, '성화 레벨 올리기').click())
  await act(async () => button(aside, '성화 레벨 올리기').click())

  expect(levelOf('성화')).toBe(11)
  expect(cell('성화').textContent).toBe('')
  await waitForSkillLevels([{ skillId: SACRED_FIRE, level: 11 }])
  await vi.waitFor(() =>
    expect(skillCellInTable('성화')?.nextElementSibling?.textContent).toBe('7,466')
  )
  expect(skillCellInTable('성화')?.textContent).not.toContain('Lv')
  expect(detailRows(aside)['최종 레벨']?.textContent).toBe('14')

  await act(async () => button(aside, '성화 레벨 내리기').click())
  await act(async () => button(aside, '성화 레벨 내리기').click())

  expect(levelOf('성화')).toBe(9)
  expect(cell('성화').textContent).toBe('')
})

it('남은 SP가 모자라거나 습득 상한에 닿았거나 선행 스킬을 배우지 않은 칸은 올라가지 않고 그 상태를 보인다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('참수')).toBe(38))
  const aside = container.querySelector('aside')!

  await press('참수')
  expect(levelOf('참수')).toBe(38)
  expect(cell('참수').textContent).toBe('')
  expect(button(aside, '참수 레벨 올리기').disabled).toBe(true)

  expect(cell('배우지 않은 스킬').textContent).toBe('')
  await press('배우지 않은 스킬')
  expect(cell('배우지 않은 스킬').textContent).toBe('')
  expect(detailRows(aside)['선행 스킬']?.className).toContain('text-fg-danger')

  await press('세례의 불길', { shift: true })
  await press('성화')
  expect(levelOf('성화')).toBe(10)
  expect(detailRows(aside)['한 레벨 SP']?.className).toContain('text-fg-danger')
  expect(button(aside, '성화 레벨 올리기').disabled).toBe(true)
  expect(remainingSp()).toBe('10')
})

it('바꾼 스킬 레벨은 주소에 남고, 그 주소로 다시 열면 같은 레벨로 처음부터 같은 요청을 보낸다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('세례의 불길')).toBe(43))
  await press('세례의 불길', { shift: true })
  await press('성화', { secondary: true })
  await waitForSkillLevels([
    { skillId: BAPTISM_FLAME, level: 46 },
    { skillId: SACRED_FIRE, level: 9 }
  ])
  const changedBody = bodies.at(-1)

  await reopen(saves.at(-1))

  await vi.waitFor(() => expect(bodies.at(-1)).toEqual(changedBody))
  expect(bodies).toHaveLength(1)
  await showView('스킬')
  expect(levelOf('세례의 불길')).toBe(46)
  expect(levelOf('성화')).toBe(9)
  expect(remainingSp()).toBe('40')
})

it('주소의 스킬 레벨 가운데 정수가 아니거나 계산할 수 없게 크거나 묶음에 없는 스킬만 버리고, 상한을 넘은 레벨도 그대로 계산한다', async () => {
  const saved = encodeChanges({
    ...NO_CHANGES,
    skillLevels: { 3: 50, 4: 1_000_000, 5: 10.5, 999: 3 }
  })

  await render(saved)

  await waitForSkillLevels([{ skillId: BAPTISM_FLAME, level: 50 }])
  expect(bodies).toHaveLength(1)

  await showView('스킬')
  await press('세례의 불길', { secondary: true })

  expect(savedChanges()?.skillLevels).toEqual({ 3: 49 })
})

it('스킬 보기의 초기화는 스킬만, 헤더의 초기화는 장비와 스킬을 모두 캐릭터 원래 값으로 되돌리고 주소에서도 지운다', async () => {
  await render(encodeChanges({ ...NO_CHANGES, equipment: { WEAPON: WEAPON_CHANGE } }))
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('세례의 불길')).toBe(43))
  expect(skillReset().disabled).toBe(true)

  await press('세례의 불길')
  await waitForSkillLevels([{ skillId: BAPTISM_FLAME, level: 44 }])
  await vi.waitFor(() =>
    expect(skillCellInTable('세례의 불길')?.nextElementSibling?.textContent).toBe('22,819')
  )
  await act(async () => skillReset().click())

  expect(levelOf('세례의 불길')).toBe(43)
  expect(skillReset().disabled).toBe(true)
  expect(savedChanges()).toMatchObject({ equipment: { WEAPON: WEAPON_CHANGE } })
  expect(savedChanges()?.skillLevels).toEqual({})
  // 장비만 바꾼 본문은 처음에 받은 결과가 있어 다시 요청하지 않고 그 결과를 보인다.
  await vi.waitFor(() =>
    expect(skillCellInTable('세례의 불길')?.nextElementSibling?.textContent).toBe('22,333')
  )

  await press('성화')
  await act(async () => headerReset().click())

  expect(levelOf('성화')).toBe(10)
  expect(saves.at(-1)).toBeUndefined()
  await vi.waitFor(() => expect(bodies.at(-1)).toEqual({ equipment: [] }))
})

it('바꾼 레벨로 퍼쿨을 계산하지 못하면 고른 스킬에 착용 상태의 퍼쿨과 최종 레벨을 보이지 않는다', async () => {
  const detail = characterDetailFixture('dealer')

  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))
  await press('성화', { secondary: true })
  const aside = container.querySelector('aside')!

  await vi.waitFor(() => expect(detailRows(aside)['퍼쿨']).toBeDefined())
  expect(detailRows(aside)['최종 레벨']).toBeDefined()

  server.use(
    skillRatesRoute(detail, () =>
      HttpResponse.json({ skillRates: { baseline: skillLevelingRatesFixture, simulated: null } })
    )
  )
  await act(async () => button(aside, '성화 레벨 올리기').click())
  await act(async () => button(aside, '성화 레벨 올리기').click())

  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')).not.toBeNull())
  expect(detailRows(aside)['퍼쿨']).toBeUndefined()
  expect(detailRows(aside)['최종 레벨']).toBeUndefined()
})

it('장비와 스킬 보기를 오가도 바꾼 장비와 스킬이 함께 유지되고 함께 요청된다', async () => {
  await render(encodeChanges({ ...NO_CHANGES, equipment: { WEAPON: WEAPON_CHANGE } }))
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('세례의 불길')).toBe(43))
  await press('세례의 불길')

  await showView('장비')
  expect(container.querySelector('[aria-label="스킬 창"]')).toBeNull()
  await showView('스킬')

  expect(levelOf('세례의 불길')).toBe(44)
  await waitForSkillLevels([{ skillId: BAPTISM_FLAME, level: 44 }])
  expect(bodies.at(-1)?.equipment.map(({ slotId }) => slotId)).toEqual(['WEAPON'])
})

it('공유 주소의 스킬 레벨, 개화, 강화, 서약 세트 선택지와 플래티넘 레벨은 퍼쿨 요청에만 싣는다', async () => {
  const address = encodeChanges({
    ...NO_CHANGES,
    oath: { ...NO_CHANGES.oath, set: 16202 },
    oathSetOption: '페어리 : 페어리 랜드',
    platinumLevels: { ...NO_CHANGES.platinumLevels, title: 75 },
    skillLevels: { 5: 11 },
    skillUpgrades: { evolution: { 3: 0 }, enhancement: { 4: 2 } }
  })
  const equipmentBodies: unknown[] = []
  const { character } = characterDetailFixture('dealer')
  await render(address, skillLevelingResponse, [
    http.post(simulationUrl(character), async ({ request }) => {
      equipmentBodies.push(await request.json())

      return HttpResponse.json({ baseline: null, simulated: null, fame: NO_FAME })
    })
  ])
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      oathSet: 16202,
      oathSetOption: '페어리 : 페어리 랜드',
      platinumLevels: { title: 75 },
      skillLevels: [{ skillId: SACRED_FIRE, level: 11 }],
      skillEvolutions: [{ skillId: BAPTISM_FLAME, type: null }],
      skillEnhancements: [{ skillId: BEHEADING, type: 2 }]
    })
  )
  await vi.waitFor(() => expect(equipmentBodies).toEqual([{ equipment: [], oathSet: 16202 }]))
})

it('좁은 화면에서는 칸을 눌러도 레벨을 바꾸지 않고 시트를 열며, 시트의 [+], [-]로 레벨을 바꾼다', async () => {
  stubNarrowScreen()
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('세례의 불길')).toBe(43))

  await press('세례의 불길')

  expect(levelOf('세례의 불길')).toBe(43)
  const sheet = document.querySelector<HTMLElement>('[role="dialog"]')!
  expect(sheet.querySelector('h2')?.textContent).toBe('세례의 불길')

  await act(async () => button(sheet, '세례의 불길 레벨 올리기').click())

  expect(levelOf('세례의 불길')).toBe(44)
  await waitForSkillLevels([{ skillId: BAPTISM_FLAME, level: 44 }])
})

it('찍기 규칙이 없는 옛 묶음이면 장비, 스킬 전환을 숨기고 스킬 레벨을 보내지 않는다', async () => {
  server.use(...skillWindowHandlers([skillRatesCatalogFixture]))
  await render(encodeChanges({ ...NO_CHANGES, skillLevels: { 3: 44 } }))

  await vi.waitFor(() => expect(bodies).toEqual([{ equipment: [] }]))
  await vi.waitFor(() => expect(container.querySelector('tbody tr')).not.toBeNull())
  expect(container.querySelector('[aria-label="보기"]')).toBeNull()
})

it('배우지 않은 스킬을 찍으면 퍼쿨 응답의 전직 스킬 목록으로 찾은 API 스킬 ID로 요청에 싣고, 바꾼 뒤 표에 그 스킬 행이 생긴다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))
  await vi.waitFor(() => expect(bodies).toEqual([{ equipment: [] }]))
  expect(tableRowNames()).not.toContain('배우지 않은 스킬')

  await press('성화')
  await press('배우지 않은 스킬')

  expect(levelOf('배우지 않은 스킬')).toBe(1)
  await waitForSkillLevels([
    { skillId: UNLEARNED, level: 1 },
    { skillId: SACRED_FIRE, level: 11 }
  ])
  await vi.waitFor(() => expect(tableRowNames()).toContain('배우지 않은 스킬'))
})

it('배우지 않은 스킬을 바꾼 주소로 다시 열면 첫 퍼쿨 응답에서 전직 스킬 목록을 받은 뒤 그 스킬을 실은 요청을 한 번 더 보낸다', async () => {
  await render(encodeChanges({ ...NO_CHANGES, skillLevels: { 2: 1, 5: 11 } }))

  await waitForSkillLevels([
    { skillId: UNLEARNED, level: 1 },
    { skillId: SACRED_FIRE, level: 11 }
  ])
  expect(bodies.map(({ skillLevels }) => skillLevels)).toEqual([
    [{ skillId: SACRED_FIRE, level: 11 }],
    [
      { skillId: UNLEARNED, level: 1 },
      { skillId: SACRED_FIRE, level: 11 }
    ]
  ])
  await vi.waitFor(() => expect(tableRowNames()).toContain('배우지 않은 스킬'))
})

it('퍼쿨 응답에 전직 스킬 목록이 없는 옛 API면 배우지 않은 스킬은 화면에서만 올리고 퍼쿨 요청에는 배운 스킬만 싣는다', async () => {
  await render(undefined, skillLevelingResponseWithoutJobSkills)
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))

  await press('성화')
  await press('배우지 않은 스킬')

  expect(levelOf('배우지 않은 스킬')).toBe(1)
  await waitForSkillLevels([{ skillId: SACRED_FIRE, level: 11 }])
  await vi.waitFor(() =>
    expect(skillCellInTable('성화')?.nextElementSibling?.textContent).toBe('7,466')
  )
  expect(tableRowNames()).not.toContain('배우지 않은 스킬')
})

it('뒤 응답의 전직 스킬 목록이 달라져도 처음 받은 목록으로 배우지 않은 스킬을 퍼쿨 요청에 싣는다', async () => {
  // API 배포 전후처럼 응답마다 목록이 다르면, 응답을 따라 목록을 바꿀 때 요청 본문이 번갈아 바뀐다.
  const withoutUnlearned = skillLevelingResponseWith(
    skillLevelingJobSkillsFixture.filter(({ skillId }) => skillId !== UNLEARNED)
  )

  let responded = 0
  await render(undefined, (body) => {
    responded++

    if (responded === 1) {
      return skillLevelingResponse(body)
    }

    return withoutUnlearned(body)
  })
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))
  await vi.waitFor(() => expect(bodies).toHaveLength(1))

  await press('성화')
  await waitForSkillLevels([{ skillId: SACRED_FIRE, level: 11 }])
  await vi.waitFor(() =>
    expect(skillCellInTable('성화')?.nextElementSibling?.textContent).toBe('7,466')
  )
  await press('배우지 않은 스킬')

  await waitForSkillLevels([
    { skillId: UNLEARNED, level: 1 },
    { skillId: SACRED_FIRE, level: 11 }
  ])
  await vi.waitFor(() => expect(tableRowNames()).toContain('배우지 않은 스킬'))
  expect(bodies).toHaveLength(3)
})

function upgradeButton(scope: ParentNode, group: string, name: string): HTMLButtonElement {
  const found = [
    ...scope.querySelectorAll<HTMLButtonElement>(`[role="group"][aria-label="${group}"] button`)
  ].find((candidate) => candidate.textContent === name)

  expect(found, `${group} ${name}`).toBeDefined()

  return found!
}

function upgradeSection(label: string): HTMLElement {
  return container.querySelector<HTMLElement>(`section[aria-label="${label}"]`)!
}

function upgradeRow(label: string, skillName: string): HTMLElement {
  const found = [...upgradeSection(label).querySelectorAll('li')].find((row) =>
    row.textContent.startsWith(skillName)
  )

  expect(found, `${label} ${skillName}`).toBeDefined()

  return found!
}

function branchIn(row: HTMLElement, name: string): HTMLButtonElement {
  const found = [...row.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === name
  )

  expect(found, name).toBeDefined()

  return found!
}

async function pickInList(label: string, skillName: string, name: string): Promise<void> {
  await act(async () => branchIn(upgradeRow(label, skillName), name).click())
}

async function pick(scope: ParentNode, group: string, name: string): Promise<void> {
  await act(async () => upgradeButton(scope, group, name).click())
}

function aside(): HTMLElement {
  return container.querySelector('aside')!
}

it('고른 스킬의 조작 칸에서 개화를 바꾸면 퍼쿨 표에 바로 보이고, 바꾼 개화를 퍼쿨 요청에 싣는다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(skillCellInTable('참수')).not.toBeNull())
  await press('참수')
  expect(upgradeButton(aside(), '스킬 개화', '처형').getAttribute('aria-pressed')).toBe('true')
  const requested = bodies.length

  await pick(aside(), '스킬 개화', '단죄')

  expect(upgradeButton(aside(), '스킬 개화', '단죄').getAttribute('aria-pressed')).toBe('true')
  expect(skillCellInTable('참수')?.textContent).toContain('개화 Ⅰ')
  expect(bodies).toHaveLength(requested)
  expect(savedChanges()?.skillUpgrades).toEqual({ evolution: { 4: 1 }, enhancement: {} })
  await vi.waitFor(() =>
    expect(bodies.at(-1)).toEqual({
      equipment: [],
      skillEvolutions: [{ skillId: BEHEADING, type: 1 }]
    })
  )

  await pick(aside(), '스킬 개화', '처형')

  expect(skillCellInTable('참수')?.textContent).not.toContain('개화')
  expect(saves.at(-1)).toBeUndefined()
})

it('스킬을 고르지 않아도 왼쪽 패널에서 강화하지 않은 스킬까지 골라 강화한다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))

  expect(aside().contains(upgradeSection('스킬 개화'))).toBe(true)
  expect(aside().contains(upgradeSection('스킬 강화'))).toBe(true)

  await pickInList('스킬 강화', '참수', '데미지 증가')
  await pickInList('스킬 강화', '성화', '데미지 증가')

  expect(savedChanges()?.skillUpgrades).toEqual({ evolution: {}, enhancement: { 4: 0, 5: 1 } })

  await showView('장비')
  expect(container.querySelector('section[aria-label="스킬 강화"]')).toBeNull()
})

it('왼쪽 패널을 내려 둔 채 다른 스킬을 고르거나 보기를 바꾸면 맨 위로 올리고, 목록에서 고를 때는 그대로 둔다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))

  aside().scrollTop = 300
  await pickInList('스킬 강화', '참수', '데미지 증가')
  expect(aside().scrollTop).toBe(300)

  await press('성화')
  expect(aside().scrollTop).toBe(0)

  aside().scrollTop = 300
  await press('성화', { secondary: true })
  expect(aside().scrollTop).toBe(300)

  await showView('장비')
  expect(container.querySelector('aside')).toBeNull()
  await showView('스킬')
  expect(aside().scrollTop).toBe(0)
})

it('좁은 화면에서는 스킬 창 아래에 개화와 강화 목록을 둔다', async () => {
  stubNarrowScreen()
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))

  const skillWindow = container.querySelector('[aria-label="스킬 창"]')!

  for (const label of ['스킬 개화', '스킬 강화']) {
    const sections = container.querySelectorAll(`section[aria-label="${label}"]`)

    expect(sections, label).toHaveLength(1)
    expect(sections[0]!.closest('aside'), label).toBeNull()
    expect(
      skillWindow.compareDocumentPosition(sections[0]!) & Node.DOCUMENT_POSITION_FOLLOWING,
      label
    ).not.toBe(0)
  }
})

it('강화를 세 개 고른 캐릭터는 하나를 지워야 다른 스킬을 강화할 수 있다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))
  await press('성화', { secondary: true })
  await press('성화')
  const blocked = upgradeButton(aside(), '스킬 강화', '쿨타임 감소')

  expect(upgradeSection('스킬 강화').textContent).toContain('3 / 3')
  expect(blocked.getAttribute('aria-disabled')).toBe('true')
  await act(async () => blocked.click())
  expect(saves.at(-1)).toBeUndefined()

  await pickInList('스킬 강화', '참수', '데미지 증가')
  expect(upgradeSection('스킬 강화').textContent).toContain('2 / 3')
  await pick(aside(), '스킬 강화', '쿨타임 감소')

  expect(upgradeSection('스킬 강화').textContent).toContain('3 / 3')
  expect(skillCellInTable('참수')?.textContent).toContain('강화 해제')
  expect(skillCellInTable('성화')?.textContent).toContain('강화 쿨타임 감소')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.skillEnhancements).toEqual([
      { skillId: SACRED_FIRE, type: 2 },
      { skillId: BEHEADING, type: null }
    ])
  )
})

it('공유 주소의 강화 중 전직 목록에 없는 스킬은 후보와 계산 요청에서 제외한다', async () => {
  const { job } = skillLevelingCatalogFixture
  const advancements = job.advancements.map((advancement) => ({
    ...advancement,
    enhancementSkillIds: [4]
  }))
  const catalog = { ...skillLevelingCatalogFixture, job: { ...job, advancements } }
  const saved = encodeChanges({
    ...NO_CHANGES,
    skillUpgrades: { evolution: {}, enhancement: { 4: 2, 5: 1 } }
  })

  await render(saved, skillLevelingResponse, skillWindowHandlers([catalog]))
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('성화')).toBe(10))

  expect(upgradeSection('스킬 강화').textContent).toContain('참수')
  expect(upgradeSection('스킬 강화').textContent).not.toContain('성화')
  await vi.waitFor(() =>
    expect(bodies.at(-1)?.skillEnhancements).toEqual([{ skillId: BEHEADING, type: 2 }])
  )
})

it('배우지 않은 스킬은 강화하지 못하고, 레벨을 찍으면 강화할 수 있다', async () => {
  const saved = encodeChanges({
    ...NO_CHANGES,
    skillLevels: { 5: 0 },
    skillUpgrades: { evolution: {}, enhancement: { 4: 0 } }
  })
  await render(saved)
  await showView('스킬')
  await vi.waitFor(() => expect(cell('성화')).toBeDefined())
  await press('성화', { secondary: true })
  const damage = () => upgradeButton(aside(), '스킬 강화', '데미지 증가')

  expect(damage().getAttribute('aria-disabled')).toBe('true')

  await press('성화')
  expect(damage().getAttribute('aria-disabled')).toBeNull()
})

it('바꾼 개화와 강화는 주소에 남아 다시 열면 처음부터 같은 요청을 보내고, 스킬 초기화로 지운다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(levelOf('참수')).toBe(38))
  await pickInList('스킬 강화', '참수', '쿨타임 감소')
  await pickInList('스킬 개화', '세례의 불길', '정화의 세례')
  const request = {
    equipment: [],
    skillEvolutions: [{ skillId: BAPTISM_FLAME, type: null }],
    skillEnhancements: [{ skillId: BEHEADING, type: 2 }]
  }

  await vi.waitFor(() => expect(bodies.at(-1)).toEqual(request))

  await reopen(saves.at(-1))
  await vi.waitFor(() => expect(bodies).toEqual([request]))

  await showView('스킬')
  await act(async () => skillReset().click())
  expect(saves.at(-1)).toBeUndefined()
  expect(upgradeSection('스킬 개화').textContent).toContain('5 / 5')
  expect(
    branchIn(upgradeRow('스킬 강화', '참수'), '데미지 증가').getAttribute('aria-pressed')
  ).toBe('true')
})

it('개화와 강화를 더하기 전에 공유한 주소도 바꾼 스킬 레벨을 그대로 연다', async () => {
  const { skillUpgrades: _added, ...oldChanges } = { ...NO_CHANGES, skillLevels: { 5: 11 } }
  await render(toBase64Url(JSON.stringify(oldChanges)))

  await vi.waitFor(() =>
    expect(bodies).toEqual([{ equipment: [], skillLevels: [{ skillId: SACRED_FIRE, level: 11 }] }])
  )
})

it('주소의 개화와 강화에 없는 갈래가 있으면 그 값만 버린다', async () => {
  const changes = {
    ...NO_CHANGES,
    skillUpgrades: { evolution: { 3: 7, 4: 1 }, enhancement: 'x' }
  }
  await render(toBase64Url(JSON.stringify(changes)))

  await vi.waitFor(() =>
    expect(bodies).toEqual([{ equipment: [], skillEvolutions: [{ skillId: BEHEADING, type: 1 }] }])
  )
})

it('스킬 창 아이콘에 마우스를 올리면 장비로 오른 레벨의 설명과 수치를 보이고, 레벨을 바꾸면 열린 설명도 바뀐다', async () => {
  const { serverId, characterId } = characterDetailFixture('dealer').character
  const url = characterUrl({ serverId, characterId }, SKILL_DESCRIPTIONS_PATH)
  const requests: string[] = []
  await render(undefined, skillLevelingResponse, [
    http.get(url, () => {
      requests.push('all')

      return HttpResponse.json({ skills: skillDescriptionsFixture })
    }),
    http.get(`${url}/:skillId`, ({ params }) => {
      requests.push(String(params.skillId))

      return HttpResponse.json({ skills: skillDescriptionsFixture.slice(0, 1) })
    })
  ])
  await showView('스킬')
  await vi.waitFor(() => expect(skillCellInTable('세례의 불길')).not.toBeNull())
  expect(requests).toEqual([])
  const trigger = cell('세례의 불길').parentElement!

  await hover(trigger)
  await vi.waitFor(() => expect(tooltipText()).toContain('전방에 불길을 일으켜 적을 공격한다.'))
  expect(requests).toEqual([BAPTISM_FLAME])
  expect(tooltipText()).toContain('Lv 46')
  expect(tooltipText()).toContain('기본 쿨타임20초')
  expect(tooltipText()).toContain('MP620')
  expect(tooltipText()).toContain('불길 공격력 : 5,500%\n폭발 공격력 : 6,500.5%')
  expect(tooltipText()).toContain('불길 크기 : 보통')

  await press('세례의 불길')
  await vi.waitFor(() => expect(tooltipText()).toContain('Lv 47'))
  expect(tooltipText()).toContain('불길 공격력 : 5,600%')

  await hover(trigger, 'mouseleave')
  await vi.waitFor(() => expect(tooltipText()).toBeUndefined())
  await hover(trigger)
  await vi.waitFor(() => expect(tooltipText()).toContain('Lv 47'))
  expect(requests).toEqual([BAPTISM_FLAME])
})

it('퍼쿨 표의 아이콘에 마우스를 올려도 설명을 보이고, 설명이 없는 스킬은 이름만 보인다', async () => {
  await render()
  await vi.waitFor(() => expect(skillCellInTable('세례의 불길')).not.toBeNull())
  const iconOf = (name: string) =>
    skillCellInTable(name)!.querySelector(`[aria-label="${name}"]`)!.parentElement!

  await hover(iconOf('세례의 불길'))
  await vi.waitFor(() => expect(tooltipText()).toContain('불길 공격력 : 5,500%'))
  await hover(iconOf('세례의 불길'), 'mouseleave')
  await vi.waitFor(() => expect(tooltipText()).toBeUndefined())

  await hover(iconOf('참수'))
  await vi.waitFor(() => expect(tooltipText()).toBe('참수'))
})

it('조작 칸과 개화 목록의 아이콘도 장비로 오른 레벨의 설명을 보인다', async () => {
  await render()
  await showView('스킬')
  await vi.waitFor(() => expect(skillCellInTable('세례의 불길')).not.toBeNull())
  await press('세례의 불길')
  const editorIcon = container.querySelector('aside [style*="background-image"]')!.parentElement!
  const listRow = [...container.querySelectorAll('section[aria-label="스킬 개화"] li')].find(
    (row) => row.textContent.includes('세례의 불길')
  )
  const listIcon = listRow!.querySelector('[style*="background-image"]')!.parentElement!

  for (const icon of [editorIcon, listIcon]) {
    await hover(icon)
    await vi.waitFor(() => expect(tooltipText()).toContain('Lv 47'))
    expect(tooltipText()).toContain('불길 공격력 : 5,600%')
    await hover(icon, 'mouseleave')
    await vi.waitFor(() => expect(tooltipText()).toBeUndefined())
  }
})

it('설명을 받지 못해도 퍼쿨 표와 스킬 창을 쓰고, 아이콘에는 이름만 보인다', async () => {
  const { serverId, characterId } = characterDetailFixture('dealer').character
  const descriptionsFailed = vi.fn(() => new HttpResponse(null, { status: 404 }))
  const url = characterUrl({ serverId, characterId }, SKILL_DESCRIPTIONS_PATH)
  await render(undefined, skillLevelingResponse, [
    http.get(`${url}/${BAPTISM_FLAME}`, descriptionsFailed)
  ])
  await showView('스킬')
  await vi.waitFor(() => expect(skillCellInTable('세례의 불길')).not.toBeNull())
  await press('세례의 불길')
  expect(levelOf('세례의 불길')).toBe(44)

  await hover(cell('세례의 불길').parentElement!)
  await vi.waitFor(() => expect(descriptionsFailed).toHaveBeenCalled())
  expect(tooltipText()).toBe('세례의 불길')
})

it('API 스킬 ID를 모르는 스킬의 설명 창은 이름을 보여 주고 설명을 요청하지 않는다', async () => {
  const { serverId, characterId } = characterDetailFixture('dealer').character
  const url = characterUrl({ serverId, characterId }, SKILL_DESCRIPTIONS_PATH)
  const load = vi.fn(() => HttpResponse.json({ skills: [] }))
  await render(undefined, skillLevelingResponseWithoutJobSkills, [
    http.get(url, load),
    http.get(`${url}/:skillId`, load)
  ])
  await showView('스킬')
  await vi.waitFor(() => expect(skillCellInTable('세례의 불길')).not.toBeNull())

  await hover(cell('배우지 않은 스킬').parentElement!)

  await vi.waitFor(() => expect(tooltipText()).toBe('배우지 않은 스킬'))
  expect(load).not.toHaveBeenCalled()
})
