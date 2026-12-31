import { expect, it } from 'vitest'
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
