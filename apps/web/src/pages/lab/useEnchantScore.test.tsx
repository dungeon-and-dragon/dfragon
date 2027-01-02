// @vitest-environment jsdom
import type { SlotItemCategory } from '@dfragon/lib/lab-items'
import { HttpResponse, http } from 'msw'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EnchantRole } from '#entities/character'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { characterUrl } from '#entities/character-detail/api/character-detail.handlers'
import { simulationScore } from '#pages/character-simulator/api/simulation.fixture'
import { TopLoadingProvider } from '#shared/ui/TopLoadingBar'
import { server } from '#testing/test-support/msw-server'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import type { LabItem, LabItemGroup } from './api/useLabItems'
import { quoteOf, quoteOptionsOf, type QuoteChanges, type QuoteSection } from './enchant-quote'
import type { CharacterComparison } from './equipped-slot'
import { EnchantScore } from './EnchantComparison'
import { useEnchantScore } from './useEnchantScore'

const BASELINE = simulationScore('equipment', { value: 1_000_000 })

function item(itemName: string, itemId: string | null = null): LabItem {
  return {
    itemName,
    itemId,
    itemRarity: null,
    iconUrl: null,
    description: null,
    unitPrice: null,
    checkedAt: null,
    cost: null,
    tooltip: null,
    fame: null,
    performanceKey: null
  }
}

function slotItem(
  category: SlotItemCategory,
  card: LabItem,
  gameItemName = card.itemName
): CharacterComparison['slotItems'][number] {
  const { itemName, itemId, itemRarity, iconUrl, unitPrice, cost } = card
  const option = {
    id: `${category}-option`,
    cards: [{ itemName, itemId, itemRarity, iconUrl, unitPrice, cost, gameItemName }]
  }

  return { category, tiers: [{ tier: '종결', options: [option] }] }
}

const earring = item('귀걸이 카드')
const alternateEarring = item('다른 귀걸이 카드')
const thirdEarring = item('세 번째 귀걸이 카드')
const title = item('새 칭호', 'synthetic-title')
const creature = item('새 크리쳐 알', 'synthetic-creature-egg')
const aura = item('새 오라', 'synthetic-aura')
const earringGroup: LabItemGroup = {
  category: 'EARRING',
  role: 'dealer',
  tier: '종결',
  items: [earring, alternateEarring, thirdEarring]
}
const groups: LabItemGroup[] = [
  earringGroup,
  { category: 'WAIST', role: 'dealer', tier: '종결', items: [item('제외할 벨트 카드')] },
  { category: 'TITLE', role: 'all', tier: '종결', items: [title] },
  { category: 'CREATURE', role: 'all', tier: '종결', items: [creature] },
  { category: 'AURA', role: 'all', tier: '종결', items: [aura] }
]
const compared: CharacterComparison = {
  detail: { ...characterDetailFixture('dealer'), card: { role: 'dealer', score: BASELINE } },
  slots: [
    {
      slotId: 'EARRING',
      role: 'dealer',
      tiers: [
        {
          tier: '종결',
          options: [earring, alternateEarring, thirdEarring].map((card, index) => ({
            id: `earring-${index + 1}`,
            display: [{ name: '모든 속성 강화', value: 50 + index }],
            skillLevel: null,
            cards: [card]
          }))
        }
      ]
    }
  ],
  slotItems: [
    slotItem('title', title),
    slotItem('creature', creature, '새 크리쳐'),
    slotItem('aura', aura)
  ]
}
const excluded = { included: false }
const accessoryExclusions = { WAIST: excluded, TITLE: excluded, CREATURE: excluded, AURA: excluded }

let root: Root
let container: HTMLDivElement

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  vi.useRealTimers()
  await act(async () => root.unmount())
  container.remove()
})

function sections(changes: QuoteChanges, comparison = compared): QuoteSection[] {
  return quoteOf(quoteOptionsOf(groups, 'dealer', comparison), '종결', changes).sections
}

function Score({
  comparison,
  role,
  quote,
  debounceInitial
}: {
  comparison: CharacterComparison | null
  role: EnchantRole
  quote: QuoteSection[]
  debounceInitial: boolean
}) {
  const { score } = useEnchantScore(comparison, role, quote, debounceInitial)

  return <output>{JSON.stringify(score)}</output>
}

async function render(
  quotes: QuoteSection[][],
  comparison: CharacterComparison | null = compared,
  role: EnchantRole = 'dealer',
  debounceInitial = false
) {
  await act(async () => {
    root.render(
      <TestQueryClient>
        {quotes.map((quote, index) => (
          <Score
            key={index}
            quote={quote}
            comparison={comparison}
            role={role}
            debounceInitial={debounceInitial}
          />
        ))}
      </TestQueryClient>
    )
  })
}

function scores() {
  return Array.from(container.querySelectorAll('output'), (output) => JSON.parse(output.value))
}

function simulation(
  respond: (body: unknown) => Response | Promise<Response>,
  comparison = compared
) {
  const bodies: unknown[] = []
  server.use(
    http.post(characterUrl(comparison.detail.character, '/simulation'), async ({ request }) => {
      const body: unknown = await request.json()
      bodies.push(body)

      return respond(body)
    })
  )

  return bodies
}

function response(simulated: number) {
  return HttpResponse.json({
    baseline: BASELINE,
    simulated: simulationScore('equipment', { value: simulated })
  })
}

it('세 견적은 병렬로 계산하고 같은 변경의 요청을 공유한다', async () => {
  const waiting = Promise.withResolvers<void>()
  const bodies = simulation(async (body) => {
    await waiting.promise

    if (body !== null && typeof body === 'object' && 'creature' in body) {
      return HttpResponse.json({
        baseline: BASELINE,
        simulated: simulationScore('equipment', {
          value: null,
          skipped: { kind: 'simulation', message: '근사 점수' },
          approximate: { value: 1_200_000, source: 'synthetic', warning: '근사 점수' }
        })
      })
    }

    return response(1_100_000)
  })

  const all = sections({ WAIST: excluded })
  await render([all, sections({ WAIST: excluded }), sections(accessoryExclusions)])
  await vi.waitFor(() => expect(bodies).toHaveLength(2))
  expect(scores()).toEqual(Array(3).fill({ status: 'loading' }))
  const equipment = [
    {
      slotId: 'EARRING',
      enchantId: 'earring-1',
      reinforce: 8,
      amplified: true,
      variantId: null,
      tune: null,
      potency: null,
      release: null
    }
  ]
  expect(bodies).toEqual(
    expect.arrayContaining([
      { equipment, title: 'title-option', creature: 'creature-option', aura: 'aura-option' },
      { equipment }
    ])
  )

  waiting.resolve()
  const success = { status: 'success', baseline: 1_000_000 }
  const approximate = {
    ...success,
    simulated: 1_200_000,
    scoreNote: expect.stringContaining('근사값'),
    deltaNote: expect.stringContaining('근사값')
  }
  await vi.waitFor(() =>
    expect(scores()).toEqual([approximate, approximate, { ...success, simulated: 1_100_000 }])
  )
  expect(bodies).toHaveLength(2)
})

it('버퍼 견적의 선택지를 적용하고 버프 점수를 표시한다', async () => {
  const comparison: CharacterComparison = {
    detail: characterDetailFixture('buffer'),
    slots: compared.slots.map((slot) => ({ ...slot, role: 'buffer' })),
    slotItems: []
  }
  const { sections } = quoteOf(
    quoteOptionsOf([{ ...earringGroup, role: 'buffer' }], 'buffer', comparison),
    '종결'
  )
  const bodies = simulation(
    () =>
      HttpResponse.json({
        baseline: simulationScore('buff', { value: 4_000_000 }),
        simulated: simulationScore('buff', { value: 4_200_000 })
      }),
    comparison
  )

  await render([sections], comparison, 'buffer')
  await vi.waitFor(() =>
    expect(scores()).toEqual([{ status: 'success', baseline: 4_000_000, simulated: 4_200_000 }])
  )
  expect(bodies).toMatchObject([{ equipment: [{ slotId: 'EARRING', enchantId: 'earring-1' }] }])
})

it('견적 편집이 멈춘 뒤 마지막 변경만 요청하고 이전 응답을 표시하지 않는다', async () => {
  const previous = Promise.withResolvers<Response>()
  const bodies = simulation((body) =>
    JSON.stringify(body).includes('earring-1') ? previous.promise : response(1_300_000)
  )
  const original = sections(accessoryExclusions)
  await render([original, original])
  await vi.waitFor(() => expect(bodies).toHaveLength(1))

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  await render([
    sections({ ...accessoryExclusions, EARRING: { itemName: alternateEarring.itemName } }),
    original
  ])
  await act(() => vi.advanceTimersByTimeAsync(200))
  await render([
    sections({ ...accessoryExclusions, EARRING: { itemName: thirdEarring.itemName } }),
    original
  ])
  await act(() => vi.advanceTimersByTimeAsync(299))
  expect(scores()).toEqual([{ status: 'loading' }, { status: 'loading' }])
  expect(bodies).toHaveLength(1)
  await act(() => vi.advanceTimersByTimeAsync(1))

  const updated = {
    status: 'success',
    baseline: 1_000_000,
    simulated: 1_300_000
  }
  await vi.waitFor(() => expect(bodies).toHaveLength(2))
  await vi.waitFor(() => expect(scores()).toEqual([updated, { status: 'loading' }]))
  vi.useRealTimers()
  expect(bodies[1]).toMatchObject({ equipment: [{ enchantId: 'earring-3' }] })
  await act(async () => previous.resolve(response(900_000)))
  await vi.waitFor(() => expect(scores()).toEqual([updated, { ...updated, simulated: 900_000 }]))
})

it('여러 견적이 바뀌면 직전 점수와 증감을 보이고 마지막 응답까지 막대 하나를 유지한다', async () => {
  const second = Promise.withResolvers<Response>()
  const third = Promise.withResolvers<Response>()
  const bodies = simulation((body) => {
    const request = JSON.stringify(body)
    if (request.includes('earring-2')) {
      return second.promise
    }

    if (request.includes('earring-3')) {
      return third.promise
    }

    return response(1_100_000)
  })
  async function display(...cards: LabItem[]) {
    await act(async () =>
      root.render(
        <TestQueryClient>
          <TopLoadingProvider>
            {cards.map(({ itemName }, index) => (
              <EnchantScore
                key={index}
                comparison={compared}
                role="dealer"
                sections={sections({ ...accessoryExclusions, EARRING: { itemName } })}
              />
            ))}
          </TopLoadingProvider>
        </TestQueryClient>
      )
    )
  }

  const bars = () => container.querySelectorAll('[role="progressbar"]')
  const values = () =>
    [...container.querySelectorAll('strong')].map((node) => node.parentElement?.textContent)
  const initial = '1,100,000(+100,000)'
  await display(earring, earring)
  await vi.waitFor(() => expect(values()).toEqual([initial, initial]))
  expect(bodies).toHaveLength(1)
  await display(alternateEarring, thirdEarring)
  expect(values()).toEqual([initial, initial])
  expect(bars()).toHaveLength(1)
  await vi.waitFor(() => expect(bodies).toHaveLength(3))
  expect(container.querySelector('.skeleton')).toBeNull()
  expect(values()).toEqual([initial, initial])

  second.resolve(response(1_200_000))
  await vi.waitFor(() => expect(values()).toEqual(['1,200,000(+200,000)', initial]))
  expect(bars()).toHaveLength(1)
  third.resolve(new HttpResponse(null, { status: 500 }))
  await vi.waitFor(() => expect(bars()).toHaveLength(0))
  expect(container.textContent).toBe('1,200,000(+200,000)-')
  await display(earring, alternateEarring)
  expect(values()).toEqual([initial, '1,200,000(+200,000)'])
  expect(bars()).toHaveLength(0)
  expect(bodies).toHaveLength(3)
})

it('바꿀 부위가 없다가 다시 포함하면 현재 점수에서 계산을 시작한다', async () => {
  const bodies = simulation(() => response(1_100_000))
  await render([sections({ ...accessoryExclusions, EARRING: excluded })])
  await render([sections(accessoryExclusions)])
  expect(scores()).toEqual([{ status: 'success', baseline: 1_000_000, simulated: 1_000_000 }])
  expect(bodies).toHaveLength(0)
  await vi.waitFor(() => expect(scores()[0].simulated).toBe(1_100_000))
})

it('커스텀 견적의 첫 계산도 편집이 멈출 때까지 기다린다', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const bodies = simulation(() => response(1_100_000))
  await render([sections(accessoryExclusions)], compared, 'dealer', true)
  await act(() => vi.advanceTimersByTimeAsync(299))
  expect(scores()).toEqual([{ status: 'loading' }])
  expect(bodies).toEqual([])

  await act(() => vi.advanceTimersByTimeAsync(1))
  await vi.waitFor(() =>
    expect(scores()).toEqual([{ status: 'success', baseline: 1_000_000, simulated: 1_100_000 }])
  )
  expect(bodies).toHaveLength(1)
})

it('캐릭터나 적용할 변경이 없거나 견적을 계산할 수 없으면 요청을 보내지 않는다', async () => {
  const bodies = simulation(() => response(1_100_000))
  const quote = sections(accessoryExclusions)
  await render([quote], null)
  expect(scores()).toEqual([{ status: 'hidden' }])

  await render([sections({ ...accessoryExclusions, EARRING: excluded })])
  expect(scores()).toEqual([{ status: 'success', baseline: 1_000_000, simulated: 1_000_000 }])

  await render([quote], compared, 'buffer')
  expect(scores()).toEqual([{ status: 'unavailable' }])

  await render([sections({ TITLE: excluded, CREATURE: excluded, AURA: excluded })])
  expect(scores()).toEqual([{ status: 'unavailable' }])

  const { detail } = compared
  const equipment = detail.equipment.equipment.filter(({ slotId }) => slotId !== 'EARRING')
  await render([quote], {
    ...compared,
    detail: { ...detail, equipment: { ...detail.equipment, equipment } }
  })
  expect(scores()).toEqual([{ status: 'unavailable' }])
  expect(bodies).toEqual([])
})

it('현재 점수만 근사값이면 변경 후 점수는 정확한 값으로 두고 증감에만 이유를 표시한다', async () => {
  simulation(() =>
    HttpResponse.json({
      baseline: simulationScore('equipment', {
        value: null,
        skipped: { kind: 'simulation', message: '근사 점수' },
        approximate: { value: 900000, source: 'missing_switching_item', warning: '근사 점수' }
      }),
      simulated: BASELINE
    })
  )
  await render([sections(accessoryExclusions)])
  await vi.waitFor(() =>
    expect(scores()).toEqual([
      {
        status: 'success',
        baseline: 900000,
        simulated: 1000000,
        deltaNote: expect.stringContaining('판별하지 못한 버프 강화 아이템')
      }
    ])
  )
})

function shoeStage(upgrade: number, damage: number, attack: number, stat: number) {
  return {
    upgrade,
    status: [
      { name: '최종 데미지 증가', value: damage + '%' },
      { name: '공격력', value: String(attack) },
      { name: '올스탯', value: String(stat) }
    ],
    reinforceSkill: []
  }
}

const shoeTiers = [
  {
    tier: '종결',
    stages: [shoeStage(0, 1, 15, 50), shoeStage(1, 2, 15, 50), shoeStage(2, 3, 15, 50)]
  },
  {
    tier: '준종결',
    stages: [shoeStage(0, 2, 6, 30), shoeStage(1, 2, 8, 35), shoeStage(2, 2, 10, 40)]
  },
  { tier: '배럭', stages: [shoeStage(0, 1, 10, 40)] }
] as const

function shoeQuote(worn: ReturnType<typeof shoeStage>) {
  const detail = characterDetailFixture('dealer')
  const shoe = {
    ...detail.equipment.equipment[0]!,
    slotId: 'SHOES',
    itemId: 'shoes',
    enchant: { status: worn.status, reinforceSkill: [] }
  }
  const cards = shoeTiers.map(({ tier, stages }) => ({
    ...item(tier + ' 신발 카드'),
    unitPrice: 1000,
    tooltip: {
      typeDetail: null,
      availableLevel: null,
      fame: null,
      card: { slots: ['신발'], enchants: [...stages].reverse() }
    }
  }))
  const comparison: CharacterComparison = {
    ...compared,
    detail: { ...compared.detail, equipment: { ...detail.equipment, equipment: [shoe] } },
    slots: [
      {
        slotId: 'SHOES',
        role: 'dealer',
        tiers: shoeTiers.map(({ tier, stages }, index) => ({
          tier,
          options: [
            {
              id: 'shoes-' + index,
              display: stages.at(-1)!.status,
              skillLevel: null,
              cards: [cards[index]!]
            }
          ]
        }))
      }
    ]
  }
  const options = quoteOptionsOf(
    shoeTiers.map(({ tier }, index) => ({
      category: 'SHOES',
      role: 'dealer',
      tier,
      items: [cards[index]!]
    })),
    'dealer',
    comparison
  )

  return { options, comparison }
}

it.each([shoeStage(0, 2, 6, 30), shoeStage(1, 2, 8, 35)])(
  '준종결 신발 $upgrade 업은 배럭을 제외하고 같은 등급 풀업과 수동 교체를 허용한다',
  async (worn) => {
    const { options, comparison } = shoeQuote(worn)
    const budget = quoteOf(options, '배럭')
    expect(budget.totalGold).toBe(0)
    expect(budget.counts.owned).toBe(1)
    expect(quoteOf(options, '준종결').totalGold).toBe(1000)
    const bodies = simulation(() => response(990000), comparison)
    await render([budget.sections], comparison)
    expect(scores()[0]).toMatchObject({ baseline: 1000000, simulated: 1000000 })
    expect(bodies).toEqual([])
    const manual = quoteOf(options, '배럭', { SHOES: { included: true } })
    expect(manual.totalGold).toBe(1000)
    await render([manual.sections], comparison)
    await vi.waitFor(() =>
      expect(bodies).toEqual([
        { equipment: [expect.objectContaining({ slotId: 'SHOES', enchantId: 'shoes-2' })] }
      ])
    )
  }
)

it('종결 신발 0업의 최종 데미지가 1%면 2% 준종결 교체를 막지 않는다', () => {
  const { options } = shoeQuote(shoeStage(0, 1, 15, 50))
  expect(quoteOf(options, '준종결').totalGold).toBe(1000)
  expect(quoteOf(options, '배럭').totalGold).toBe(0)
})

it('준종결 풀업은 유지하고 부가 옵션이 다른 미확정 신발은 견적에 남긴다', () => {
  const full = shoeQuote(shoeStage(2, 2, 10, 40))
  expect(quoteOf(full.options, '준종결').totalGold).toBe(0)
  const unknown = shoeQuote(shoeStage(0, 2, 5, 30))
  expect(quoteOf(unknown.options, '배럭').totalGold).toBe(1000)
})

it('캐릭터 비교에서 점수를 계산할 수 있는 칭호와 오라의 가격과 선택지를 함께 쓴다', async () => {
  const cheapTitle = { ...item('칭호 상자', 'box'), unitPrice: 100 }
  const cheapAura = { ...item('오라 상자', 'aura-box'), unitPrice: 200 }
  const candidates: LabItemGroup[] = [
    {
      category: 'TITLE',
      role: 'all',
      tier: '준종결',
      items: [cheapTitle, { ...title, unitPrice: 300 }]
    },
    {
      category: 'AURA',
      role: 'all',
      tier: '준종결',
      items: [cheapAura, { ...aura, unitPrice: 400 }]
    }
  ]
  expect(quoteOf(quoteOptionsOf(candidates, 'dealer', null), '준종결').totalGold).toBe(300)
  const options = quoteOptionsOf(candidates, 'dealer', compared)
  const preset = quoteOf(options, '준종결')
  expect(preset.totalGold).toBe(700)
  const custom = quoteOf(options, '준종결', { TITLE: { itemName: cheapTitle.itemName } })
  expect(custom.totalGold).toBe(500)
  const bodies = simulation(() => response(1_100_000))
  await render([preset.sections, custom.sections])
  await vi.waitFor(() =>
    expect(scores()).toEqual([
      { status: 'success', baseline: 1_000_000, simulated: 1_100_000 },
      { status: 'unavailable' }
    ])
  )
  expect(bodies).toEqual([{ equipment: [], title: 'title-option', aura: 'aura-option' }])
})
