import { expect, it } from 'vitest'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { characterDetailViewSchema } from '#entities/character'
import type { LabEnchantOption } from '#entities/item'
import type { LabItem, LabItemGroup } from './api/useLabItems'
import { quoteOf, quoteOptionsOf } from './enchant-quote'
import { enchantStats, findEnchantOption } from './enchant-stats'
import type { CharacterComparison } from './equipped-slot'

type CardStage = NonNullable<NonNullable<LabItem['tooltip']>['card']>['enchants'][number]

function card(itemName: string, enchants: CardStage[] = []): LabItem {
  return {
    itemName,
    itemId: null,
    itemRarity: null,
    iconUrl: null,
    description: null,
    unitPrice: null,
    checkedAt: null,
    cost: null,
    tooltip: { typeDetail: null, availableLevel: null, fame: null, card: { slots: [], enchants } },
    fame: null,
    performanceKey: null
  }
}

function option(
  item: LabItem,
  display: LabEnchantOption['display'],
  skillLevel: LabEnchantOption['skillLevel'] = null
): LabEnchantOption {
  return { id: item.itemName, display, skillLevel, cards: [item] }
}

it('견적에서 선택된 마법부여만 세고 최종 데미지 증가를 곱한다', () => {
  const shoulder = card('머리어깨 카드', [
    { upgrade: 0, status: [{ name: '최종 데미지 증가', value: '3%' }], reinforceSkill: [] }
  ])
  const waist = card('벨트 카드', [
    { upgrade: 0, status: [{ name: '최종 데미지 증가', value: '2%' }], reinforceSkill: [] }
  ])
  const weaponBox = card('딜러 무기 보주 선택 상자', [
    { upgrade: 0, status: [{ name: '단일 속성 강화', value: '15' }], reinforceSkill: [] }
  ])
  const weaponCard = card('무기 카드', [
    { upgrade: 0, status: [{ name: '모든 속성 강화', value: '15' }], reinforceSkill: [] }
  ])
  const support = card('보조장비 카드')
  const groups: LabItemGroup[] = [
    { category: 'SHOULDER', role: 'dealer', tier: '배럭', items: [shoulder] },
    { category: 'WAIST', role: 'dealer', tier: '배럭', items: [waist] },
    { category: 'WEAPON', role: 'dealer', tier: '배럭', items: [weaponCard, weaponBox] },
    { category: 'SUPPORT', role: 'dealer', tier: '배럭', items: [support] },
    { category: 'TITLE', role: 'all', tier: '배럭', items: [waist] }
  ]
  const shoulderOption = option(shoulder, [{ name: '최종 데미지 증가', value: '2%' }])
  const slots: CharacterComparison['slots'] = [
    { slotId: 'SHOULDER', role: 'dealer', tiers: [{ tier: '준종결', options: [shoulderOption] }] },
    {
      slotId: 'WEAPON',
      role: 'dealer',
      tiers: [
        { tier: '배럭', options: [option(weaponBox, [{ name: '모든 속성 강화', value: 15 }])] }
      ]
    },
    {
      slotId: 'SUPPORT',
      role: 'dealer',
      tiers: [
        {
          tier: '배럭',
          options: [
            option(support, [
              { name: '공격력 증폭', value: '3%' },
              { name: '모든 속성 강화', value: 12 }
            ])
          ]
        }
      ]
    }
  ]

  const { sections } = quoteOf(quoteOptionsOf(groups, 'dealer', null), '배럭', {
    WAIST: { included: false },
    WEAPON: { itemName: weaponBox.itemName }
  })
  const stats = enchantStats(sections, 'dealer', slots)

  expect(findEnchantOption(slots, 'dealer', 'SHOULDER', shoulder)).toEqual(shoulderOption)
  expect(enchantStats(sections, 'dealer', []).complete).toBe(false)
  expect(stats.complete).toBe(true)
  expect(stats.finalDamage).toBeCloseTo(4.04)
  expect(stats).toMatchObject({
    allElements: 12,
    amplification: 3,
    passive: 0,
    allStats: 0,
    count: 4
  })
})

it('버프 패시브는 카드마다 한 번만 더하고 여러 주스탯을 올스탯 하나로 계산한다', () => {
  const jacket = card('상의 카드', [
    {
      upgrade: 2,
      status: [
        { name: '힘', value: '100' },
        { name: '지능', value: '100' },
        { name: '체력', value: '100' },
        { name: '정신력', value: '100' },
        { name: '버프 패시브 스킬', value: '2' }
      ],
      reinforceSkill: [
        { jobName: '프리스트(남)', skills: [{ name: '수호의 은총', value: '3' }] },
        { jobName: '프리스트(여)', skills: [{ name: '계시 : 아리아', value: '3' }] }
      ]
    },
    { upgrade: 0, status: [{ name: '힘', value: '80' }], reinforceSkill: [] }
  ])
  const pants = card('하의 카드', [
    {
      upgrade: 0,
      status: [{ name: '버프 패시브 스킬', value: '2' }],
      reinforceSkill: []
    }
  ])
  const shoes = card('신발 카드')
  const groups: LabItemGroup[] = [
    { category: 'JACKET', role: 'buffer', tier: '준종결', items: [jacket] },
    { category: 'PANTS', role: 'buffer', tier: '준종결', items: [pants] },
    { category: 'SHOES', role: 'buffer', tier: '준종결', items: [shoes] }
  ]
  const slots: CharacterComparison['slots'] = [
    {
      slotId: 'JACKET',
      role: 'dealer',
      tiers: [{ tier: '준종결', options: [option(jacket, [{ name: '올스탯', value: 1 }])] }]
    },
    {
      slotId: 'SHOES',
      role: 'buffer',
      tiers: [{ tier: '준종결', options: [option(shoes, [{ name: '올스탯', value: 125 }], 4)] }]
    }
  ]
  const { sections } = quoteOf(quoteOptionsOf(groups, 'buffer', null), '준종결')

  expect(enchantStats(sections, 'buffer', slots)).toEqual({
    finalDamage: 0,
    allElements: 0,
    amplification: 0,
    passive: 9,
    allStats: 225,
    count: 3,
    complete: true
  })
})

it('캐릭터 견적에 포함한 카드만 교체하고 후보가 없는 부위도 착용 옵션을 더한다', () => {
  const shoulder = card('머리어깨 카드', [
    { upgrade: 0, status: [{ name: '최종 데미지 증가', value: '5%' }], reinforceSkill: [] }
  ])
  const weapon = card('무기 카드', [
    {
      upgrade: 0,
      status: [
        { name: '최종 데미지 증가', value: '1%' },
        { name: '모든 속성 강화', value: '15' }
      ],
      reinforceSkill: []
    }
  ])
  const groups: LabItemGroup[] = [
    { category: 'SHOULDER', role: 'dealer', tier: '배럭', items: [shoulder] },
    { category: 'WEAPON', role: 'dealer', tier: '배럭', items: [weapon] },
    { category: 'TITLE', role: 'all', tier: '배럭', items: [shoulder] },
    { category: 'CREATURE', role: 'all', tier: '배럭', items: [shoulder] },
    { category: 'AURA', role: 'all', tier: '배럭', items: [shoulder] }
  ]
  const detail = characterDetailViewSchema.parse({
    ...characterDetailFixture('dealer'),
    equipment: {
      equipment: [
        ...['SHOULDER', 'JACKET', 'PANTS', 'WAIST', 'SHOES', 'WRIST', 'RING'].map((slotId) => ({
          slotId,
          enchant: {
            status: [
              { name: '최종 데미지 증가', value: '2%' },
              { name: '화속성 강화', value: 20 }
            ]
          }
        })),
        { slotId: 'WEAPON', enchant: { status: [{ name: '최종 데미지 증가', value: '3%' }] } },
        { slotId: 'TITLE', enchant: { status: [{ name: '최종 데미지 증가', value: '9%' }] } }
      ]
    }
  })
  const comparison: CharacterComparison = { detail, slots: [], slotItems: [] }
  const { sections } = quoteOf(quoteOptionsOf(groups, 'dealer', comparison), '배럭', {
    SHOULDER: { included: false }
  })
  const stats = enchantStats(sections, 'dealer', comparison.slots, detail)

  expect(stats.finalDamage.toFixed(2)).toBe('16.02')
  expect(stats).toMatchObject({ allElements: 15, count: 8, complete: true })
})

it('착용 마법부여에서 여러 주스탯과 직업별 버프 패시브를 한 번씩 더한다', () => {
  const detail = characterDetailViewSchema.parse({
    ...characterDetailFixture('buffer'),
    equipment: {
      equipment: [
        {
          slotId: 'JACKET',
          enchant: {
            status: [
              { name: '힘', value: 160 },
              { name: '지능', value: 160 },
              { name: '버프 패시브 스킬', value: 3 }
            ],
            reinforceSkill: [
              { skills: [{ name: '수호의 은총', value: 3 }] },
              { skills: [{ name: '계시 : 아리아', value: 3 }] }
            ]
          }
        },
        { slotId: 'PANTS', enchant: { status: [{ name: '버프 패시브 스킬', value: 2 }] } }
      ]
    }
  })
  const comparison: CharacterComparison = { detail, slots: [], slotItems: [] }
  const { sections } = quoteOf(quoteOptionsOf([], 'buffer', comparison), '종결')

  expect(enchantStats(sections, 'buffer', comparison.slots, detail)).toMatchObject({
    passive: 5,
    allStats: 160,
    count: 2,
    complete: true
  })
})

it('착용 마법석의 올스탯이 높아도 교체할 카드의 버프 패시브가 오르면 견적에 남긴다', () => {
  const stage = (upgrade: number, value: string) => ({
    upgrade,
    status: [{ name: '지능', value }],
    reinforceSkill: []
  })
  const top = card('상위 마법석 카드', [stage(0, '170'), stage(1, '190')])
  const next = card('패시브 마법석 카드', [stage(0, '120')])
  const groups: LabItemGroup[] = [
    { category: 'MAGIC_STON', role: 'buffer', tier: '종결', items: [top] },
    { category: 'MAGIC_STON', role: 'buffer', tier: '준종결', items: [next] }
  ]
  const detail = characterDetailViewSchema.parse({
    ...characterDetailFixture('buffer'),
    equipment: {
      equipment: [{ slotId: 'MAGIC_STON', enchant: { status: stage(0, '170').status } }]
    }
  })
  const comparison: CharacterComparison = {
    detail,
    slotItems: [],
    slots: [
      {
        slotId: 'MAGIC_STON',
        role: 'buffer',
        tiers: [
          { tier: '종결', options: [option(top, [{ name: '올스탯', value: 190 }])] },
          { tier: '준종결', options: [option(next, [{ name: '올스탯', value: 120 }], 3)] }
        ]
      }
    ]
  }
  const options = quoteOptionsOf(groups, 'buffer', comparison)
  const quote = quoteOf(options, '준종결')
  expect(quote.includedCount).toBe(1)
  expect(enchantStats(quote.sections, 'buffer', comparison.slots, detail)).toMatchObject({
    passive: 3,
    allStats: 120
  })
})

it('모든 속성 강화 13을 착용해도 시뮬레이션에서 속성 강화 15인 선택 상자는 제외하지 않는다', () => {
  const weapon = card('무기 카드', [
    { upgrade: 0, status: [{ name: '모든 속성 강화', value: '13' }], reinforceSkill: [] },
    { upgrade: 1, status: [{ name: '모든 속성 강화', value: '15' }], reinforceSkill: [] }
  ])
  const box = card('선택 상자', [
    { upgrade: 0, status: [{ name: '단일 속성 강화', value: '15' }], reinforceSkill: [] }
  ])
  const detail = characterDetailViewSchema.parse({
    ...characterDetailFixture('dealer'),
    equipment: {
      equipment: [
        { slotId: 'WEAPON', enchant: { status: [{ name: '모든 속성 강화', value: 13 }] } }
      ]
    }
  })
  const groups: LabItemGroup[] = [
    { category: 'WEAPON', role: 'dealer', tier: '종결', items: [weapon] },
    { category: 'WEAPON', role: 'dealer', tier: '준종결', items: [box] }
  ]
  const slots: CharacterComparison['slots'] = [
    {
      slotId: 'WEAPON',
      role: 'dealer',
      tiers: [
        {
          tier: '종결',
          options: [
            {
              ...option(weapon, [{ name: '모든 속성 강화', value: 15 }]),
              cards: [weapon, box]
            }
          ]
        }
      ]
    }
  ]
  const options = quoteOptionsOf(groups, 'dealer', { detail, slots, slotItems: [] })
  const quote = quoteOf(options, '준종결')
  expect(quote.includedCount).toBe(1)
  expect(enchantStats(quote.sections, 'dealer', slots, detail).allElements).toBe(0)
})

it('암속성 강화와 같은 수치의 선택 보주를 보유해도 모든 속성 강화 카드는 견적에 포함한다', () => {
  const weapon = card('무기 카드', [
    { upgrade: 0, status: [{ name: '모든 속성 강화', value: '15' }], reinforceSkill: [] }
  ])
  const box = card('선택 상자', [
    { upgrade: 0, status: [{ name: '단일 속성 강화', value: '15' }], reinforceSkill: [] }
  ])
  const detail = characterDetailViewSchema.parse({
    ...characterDetailFixture('dealer'),
    equipment: {
      equipment: [{ slotId: 'WEAPON', enchant: { status: [{ name: '암속성 강화', value: 15 }] } }]
    }
  })
  const groups: LabItemGroup[] = [
    { category: 'WEAPON', role: 'dealer', tier: '준종결', items: [weapon, box] }
  ]
  const slots: CharacterComparison['slots'] = [
    {
      slotId: 'WEAPON',
      role: 'dealer',
      tiers: [
        {
          tier: '준종결',
          options: [
            { ...option(weapon, [{ name: '모든 속성 강화', value: 15 }]), cards: [weapon, box] }
          ]
        }
      ]
    }
  ]
  const options = quoteOptionsOf(groups, 'dealer', { detail, slots, slotItems: [] })
  const quote = quoteOf(options, '준종결')
  expect(quote.includedCount).toBe(1)
  expect(enchantStats(quote.sections, 'dealer', slots, detail).allElements).toBe(15)
  const single = quoteOf(options, '준종결', { WEAPON: { itemName: box.itemName } })
  expect(single.includedCount).toBe(0)
  expect(enchantStats(single.sections, 'dealer', slots, detail).allElements).toBe(0)
})
