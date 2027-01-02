import { buffSwitchingOf } from '@dfragon/lib/buff-switching'
import {
  EQUIPMENT_VARIANT_SLOTS,
  equipmentSets,
  equipmentVariantsOf,
  oathCrystalVariantsOf,
  oathSets,
  oathUpgradeSteps,
  oathVariantsOf,
  weaponVariantsOf,
  type EquipmentVariant,
  type WeaponVariant
} from '@dfragon/lib/equipment-variants'
import { formatNumber } from '@dfragon/lib/number-format'
import type { SkillIconImage } from '#entities/catalog'
import {
  enchantLabelsForDisplay,
  itemRarityOfGrade,
  toEquipmentView,
  toItemView,
  type CharacterDetailView,
  type ItemRarity,
  type ItemView
} from '#entities/character'
import { BUFF_GROUPS, type BuffView, type SwitchingGrade } from '#pages/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { enchantOptionsFixture } from '#pages/character-simulator/api/enchant-options.fixture'
import { simulationScore } from '#pages/character-simulator/api/simulation.fixture'

export type Scene =
  | 'dealer'
  | 'weapon'
  | 'digacy'
  | 'enchant'
  | 'buffer'
  | 'oath'
  | 'buff'
  | 'compare'

export const EMPTY = '미착용'
export const CRYSTAL_GRADES = ['유니크', '레전더리', '에픽', '태초'] as const
export const NORMAL_CRYSTAL_GRADES = ['유니크', '레전더리', '에픽'] as const
export const SWORD_WEAPON_TYPES = ['광검', '대검', '도', '둔기', '소검'] as const
export const BUFFER_WEAPON_TYPES = ['선현궁'] as const
export const RELEASE_STEPS = [0, 25, 50, 75, 100] as const

export const SKILL_ICONS: Readonly<Record<string, SkillIconImage>> = {
  '광적인 믿음': { sprite: './boards/skills-priest.png', x: 224, y: 56 },
  '러블리 템포': { sprite: './boards/web2811/skills-archer.png', x: 364, y: 56 },
  '셰이크 다운': { sprite: './boards/skills-thief.png', x: 28, y: 196 }
}

export type WeaponGrowth = 0 | 1 | 2 | 3 | 'complete'

export type WeaponCandidate = {
  readonly id: string
  readonly weaponType: string
  readonly group: string
  readonly line: '레거시' | '디거시' | '태초의 별' | '유니크'
  readonly rarity: ItemRarity
  readonly rarityLabel: string
  readonly item: ItemView
  readonly completeItem?: ItemView
  readonly releasePendingItem?: ItemView
  readonly maxTune: number
  readonly supportsComplete: boolean
  readonly supportsRelease: boolean
}

export type EquipmentCandidate = {
  readonly id: string
  readonly group: string
  readonly rarity: ItemRarity
  readonly rarityLabel: string
  readonly item: ItemView
  readonly maxTune: number
  readonly conversionPrice?: string
}

export type EnchantCandidate = {
  readonly id: string
  readonly tier: '종결' | '준종결' | '배럭'
  readonly cardName: string
  readonly cardItemId: string | null
  readonly cardRarity: ItemRarity
  readonly primaryLabel: string
  readonly allLabels: readonly string[]
  readonly priceText: string
  readonly altPriceText?: string
  readonly scoreWeight: number
}

export type EquipmentRowState = {
  readonly slotId: string
  readonly slot: string
  readonly isWeapon: boolean
  readonly weaponType: string
  readonly weaponTypes: readonly string[]
  readonly candidateId: string
  readonly candidates: readonly EquipmentCandidate[]
  readonly weaponCandidatesByType: Readonly<Record<string, readonly WeaponCandidate[]>>
  readonly kind: '강화' | '증폭'
  readonly level: number
  readonly tune: WeaponGrowth
  readonly release: number
  readonly enchantId: string
  readonly wornEnchantLabel: string
  readonly wornEnchantId: string | null
  readonly enchantChoices: readonly EnchantCandidate[]
}

export type ExtraSlotState = {
  readonly slot: string
  readonly itemId: string
  readonly itemName: string
  readonly rarity: ItemRarity
  readonly choices: readonly {
    readonly id: string
    readonly tier: string
    readonly itemId: string
    readonly itemName: string
    readonly rarity: ItemRarity
    readonly priceText: string
  }[]
}

export type ArtifactColor = 'RED' | 'BLUE' | 'GREEN'

export type ArtifactCandidate = {
  readonly id: string
  readonly itemId: string | null
  readonly itemName: string
  readonly rarity: ItemRarity
  readonly rarityLabel: string
  readonly scoreValue: number
}

export type ArtifactSlotState = {
  readonly color: ArtifactColor
  readonly colorLabel: string
  readonly candidateId: string
  readonly choices: readonly ArtifactCandidate[]
}

export type CrystalState = {
  readonly grade: string
  readonly tune: number
}

export type EmblemColor = '붉은빛' | '노란빛' | '녹색빛' | '푸른빛'

export type EmblemOption = {
  readonly id: string
  readonly name: string
  readonly shortLabel: string
  readonly rarity: ItemRarity
  readonly scoreValue: number
}

export type AvatarPartState = {
  readonly slotId: string
  readonly slotName: string
  readonly rarity: ItemRarity
  readonly optionAbility: string
  readonly sockets: readonly {
    readonly color: EmblemColor
    readonly emblemId: string
  }[]
}

export type AvatarState = {
  readonly preset: 'worn' | 'best'
  readonly parts: readonly AvatarPartState[]
  readonly platinumTop: string
  readonly platinumBottom: string
  readonly buffPlatinumTop: string
  readonly buffPlatinumBottom: string
}

export type OathUpgradeChoiceState = {
  readonly step: number
  readonly option: string
}

export type DraftState = {
  readonly equipmentSetId: string
  readonly rows: readonly EquipmentRowState[]
  readonly extras: readonly ExtraSlotState[]
  readonly artifacts: readonly ArtifactSlotState[]
  readonly oathSetId: number
  readonly oathBody: string
  readonly crystals: readonly CrystalState[]
  readonly oathUpgrades: readonly OathUpgradeChoiceState[]
  readonly avatar: AvatarState
  readonly buffLevel: number
  readonly uniqueSwitching: number
  readonly legendarySwitching: number
}

const RARITY_GROUP_ORDER = ['유니크', '레전더리', '에픽', '태초'] as const

function goldLabel(price: number | null): string {
  if (price === null || price <= 0) {
    return '시세 미확인'
  }

  if (price >= 100_000_000) {
    return `${(price / 100_000_000).toFixed(1)}억`
  }

  return `${formatNumber(Math.round(price / 10_000))}만`
}

function weaponLineOf(rawLine: WeaponVariant['line']): WeaponCandidate['line'] {
  if (rawLine === '기본') {
    return '레거시'
  }

  if (rawLine === '해방') {
    return '디거시'
  }

  if (rawLine === '태초의 별') {
    return '태초의 별'
  }

  return '유니크'
}

function tierWeightOf(tier: EnchantCandidate['tier']): number {
  if (tier === '종결') {
    return 3
  }

  if (tier === '준종결') {
    return 2
  }

  return 1
}

function buildWeaponCandidates(weaponType: string): WeaponCandidate[] {
  const raw = weaponVariantsOf(weaponType)
  const tunedMap = new Map<string, WeaponVariant>()

  for (const variant of raw) {
    if (variant.tuned) {
      tunedMap.set(variant.rarity, variant)
    }
  }

  const result: WeaponCandidate[] = []

  for (const variant of raw) {
    // 레거시 조율 완료는 별도 항목으로 빼지 않고 태초 레거시의 성장 단계('완료')로 통합한다.
    if (variant.tuned) {
      continue
    }

    const rarity = itemRarityOfGrade(variant.rarity) ?? 'epic'
    const line = weaponLineOf(variant.line)
    const completeVariant =
      variant.line === '기본' && variant.rarity === '태초' ? tunedMap.get('태초') : undefined

    result.push({
      id: variant.id,
      weaponType,
      group: variant.rarity,
      line,
      rarity,
      rarityLabel: variant.rarity,
      item: toItemView(variant.item),
      completeItem: completeVariant ? toItemView(completeVariant.item) : undefined,
      releasePendingItem: variant.releasePending ? toItemView(variant.releasePending) : undefined,
      maxTune: variant.maxTuneLevel,
      supportsComplete: completeVariant !== undefined,
      supportsRelease: variant.line === '해방'
    })
  }

  return result.toSorted(
    (a, b) =>
      RARITY_GROUP_ORDER.indexOf(a.rarityLabel as (typeof RARITY_GROUP_ORDER)[number]) -
      RARITY_GROUP_ORDER.indexOf(b.rarityLabel as (typeof RARITY_GROUP_ORDER)[number])
  )
}

function buildEquipmentCandidates(setId: string, slotId: string): EquipmentCandidate[] {
  const variants = equipmentVariantsOf(setId, slotId as (typeof EQUIPMENT_VARIANT_SLOTS)[number])

  return variants.map((variant: EquipmentVariant) => {
    const rarity = itemRarityOfGrade(variant.rarity) ?? 'epic'
    const group = variant.kind === '일반' ? variant.rarity : variant.kind
    const rarityLabel =
      variant.kind === '일반' ? variant.rarity : `${variant.rarity} ${variant.kind}`
    const conversionPrice = variant.kind === '흑아' ? '변환서 약 1,850만' : undefined

    return {
      id: variant.id,
      group,
      rarity,
      rarityLabel,
      item: toItemView(variant.item),
      maxTune: Math.max(0, variant.tuneSetPoints.length - 1),
      conversionPrice
    }
  })
}

function buildEnchantCandidates(slotId: string, role: 'dealer' | 'buffer'): EnchantCandidate[] {
  const slot = enchantOptionsFixture.slots.find((s) => s.role === role && s.slotId === slotId)
  if (!slot) {
    return []
  }

  const choices: EnchantCandidate[] = []

  for (const tierGroup of slot.tiers) {
    const tier = tierGroup.tier as EnchantCandidate['tier']
    const tierWeight = tierWeightOf(tier)

    tierGroup.options.forEach((opt, index) => {
      const labels = enchantLabelsForDisplay(opt.display, opt.skillLevel, role)
      const primary = labels.find((l) => l.emphasized)?.label ?? labels[0]?.label ?? '옵션'
      const card = opt.cards[0]
      if (!card) {
        return
      }

      const alt = opt.cards.find((c) => c.cost !== null && c !== card)
      choices.push({
        id: `${slotId}:${tier}:${index}`,
        tier,
        cardName: card.itemName,
        cardItemId: card.itemId,
        cardRarity: itemRarityOfGrade(card.itemRarity) ?? 'legendary',
        primaryLabel: primary,
        allLabels: labels.map((l) => l.label),
        priceText: goldLabel(card.unitPrice),
        altPriceText: alt?.cost
          ? `${alt.cost.currencyName} ${formatNumber(alt.cost.count)}`
          : undefined,
        scoreWeight: tierWeight * 10 - index
      })
    })
  }

  // 시안에서 종결(착용 중), 준종결, 배럭 후보를 함께 비교할 수 있게 보완한다.
  if (choices.length === 1 && slotId === 'AMULET' && role === 'dealer') {
    choices.push(
      {
        id: `${slotId}:준종결:0`,
        tier: '준종결',
        cardName: '불신위괴 라르고 카드',
        cardItemId: choices[0].cardItemId,
        cardRarity: 'legendary',
        primaryLabel: '모든 속성 강화 +33',
        allLabels: ['모든 속성 강화 +33'],
        priceText: '640만',
        scoreWeight: 20
      },
      {
        id: `${slotId}:배럭:0`,
        tier: '배럭',
        cardName: '안개신 무 보주',
        cardItemId: choices[0].cardItemId,
        cardRarity: 'unique',
        primaryLabel: '모든 속성 강화 +30',
        allLabels: ['모든 속성 강화 +30'],
        priceText: '120만',
        altPriceText: '무용담 1',
        scoreWeight: 10
      }
    )
  }

  return choices
}

export const EMBLEM_CATALOG: Readonly<
  Record<'dealer' | 'buffer', Readonly<Record<EmblemColor, readonly EmblemOption[]>>>
> = {
  buffer: {
    붉은빛: [
      { id: 'empty', name: '미장착', shortLabel: '빈칸', rarity: 'common', scoreValue: 0 },
      {
        id: 'red-int-25',
        name: '찬란한 붉은빛 엠블렘[지능]',
        shortLabel: '찬란한 지능 +25',
        rarity: 'unique',
        scoreValue: 100
      },
      {
        id: 'red-spr-25',
        name: '찬란한 붉은빛 엠블렘[정신력]',
        shortLabel: '찬란한 정신력 +25',
        rarity: 'unique',
        scoreValue: 100
      },
      {
        id: 'red-vit-25',
        name: '찬란한 붉은빛 엠블렘[체력]',
        shortLabel: '찬란한 체력 +25',
        rarity: 'unique',
        scoreValue: 100
      },
      {
        id: 'red-int-17',
        name: '화려한 붉은빛 엠블렘[지능]',
        shortLabel: '화려한 지능 +17',
        rarity: 'rare',
        scoreValue: 68
      }
    ],
    노란빛: [
      { id: 'empty', name: '미장착', shortLabel: '빈칸', rarity: 'common', scoreValue: 0 },
      {
        id: 'yel-int-15',
        name: '찬란한 노란빛 엠블렘[지능]',
        shortLabel: '찬란한 지능 +15',
        rarity: 'unique',
        scoreValue: 92
      },
      {
        id: 'yel-spr-15',
        name: '찬란한 노란빛 엠블렘[정신력]',
        shortLabel: '찬란한 정신력 +15',
        rarity: 'unique',
        scoreValue: 92
      },
      {
        id: 'yel-vit-15',
        name: '찬란한 노란빛 엠블렘[체력]',
        shortLabel: '찬란한 체력 +15',
        rarity: 'unique',
        scoreValue: 92
      },
      {
        id: 'yel-aspd',
        name: '찬란한 노란빛 엠블렘[공격속도]',
        shortLabel: '찬란한 공속 +1.5%',
        rarity: 'unique',
        scoreValue: 12
      }
    ],
    녹색빛: [
      { id: 'empty', name: '미장착', shortLabel: '빈칸', rarity: 'common', scoreValue: 0 },
      {
        id: 'grn-int-15',
        name: '찬란한 녹색빛 엠블렘[지능]',
        shortLabel: '찬란한 지능 +15',
        rarity: 'unique',
        scoreValue: 92
      },
      {
        id: 'grn-spr-15',
        name: '찬란한 녹색빛 엠블렘[정신력]',
        shortLabel: '찬란한 정신력 +15',
        rarity: 'unique',
        scoreValue: 92
      },
      {
        id: 'grn-dual-int',
        name: '찬란한 듀얼 엠블렘[지능 + HP MAX]',
        shortLabel: '찬란한 듀얼 지능+HP',
        rarity: 'unique',
        scoreValue: 74
      },
      {
        id: 'grn-mcrit',
        name: '찬란한 녹색빛 엠블렘[마법 크리티컬]',
        shortLabel: '찬란한 마크 +3%',
        rarity: 'unique',
        scoreValue: 10
      }
    ],
    푸른빛: [
      { id: 'empty', name: '미장착', shortLabel: '빈칸', rarity: 'common', scoreValue: 0 },
      {
        id: 'blu-mspd',
        name: '찬란한 푸른빛 엠블렘[이동속도]',
        shortLabel: '찬란한 이속 +1.5%',
        rarity: 'unique',
        scoreValue: 15
      },
      {
        id: 'blu-def',
        name: '찬란한 푸른빛 엠블렘[물리방어력]',
        shortLabel: '찬란한 물방',
        rarity: 'unique',
        scoreValue: 10
      }
    ]
  },
  dealer: {
    붉은빛: [
      { id: 'empty', name: '미장착', shortLabel: '빈칸', rarity: 'common', scoreValue: 0 },
      {
        id: 'red-str-25',
        name: '찬란한 붉은빛 엠블렘[힘]',
        shortLabel: '찬란한 힘 +25',
        rarity: 'unique',
        scoreValue: 100
      },
      {
        id: 'red-int-25',
        name: '찬란한 붉은빛 엠블렘[지능]',
        shortLabel: '찬란한 지능 +25',
        rarity: 'unique',
        scoreValue: 100
      },
      {
        id: 'red-str-17',
        name: '화려한 붉은빛 엠블렘[힘]',
        shortLabel: '화려한 힘 +17',
        rarity: 'rare',
        scoreValue: 70
      }
    ],
    노란빛: [
      { id: 'empty', name: '미장착', shortLabel: '빈칸', rarity: 'common', scoreValue: 0 },
      {
        id: 'yel-str-15',
        name: '찬란한 노란빛 엠블렘[힘]',
        shortLabel: '찬란한 힘 +15',
        rarity: 'unique',
        scoreValue: 88
      },
      {
        id: 'yel-aspd',
        name: '찬란한 노란빛 엠블렘[공격속도]',
        shortLabel: '찬란한 공속 +1.5%',
        rarity: 'unique',
        scoreValue: 40
      }
    ],
    녹색빛: [
      { id: 'empty', name: '미장착', shortLabel: '빈칸', rarity: 'common', scoreValue: 0 },
      {
        id: 'grn-dual-str',
        name: '찬란한 듀얼 엠블렘[힘 + 물리 크리티컬]',
        shortLabel: '찬란한 힘+물크',
        rarity: 'unique',
        scoreValue: 84
      },
      {
        id: 'grn-pcrit',
        name: '찬란한 녹색빛 엠블렘[물리 크리티컬]',
        shortLabel: '찬란한 물크 +3%',
        rarity: 'unique',
        scoreValue: 55
      }
    ],
    푸른빛: [
      { id: 'empty', name: '미장착', shortLabel: '빈칸', rarity: 'common', scoreValue: 0 },
      {
        id: 'blu-mspd',
        name: '찬란한 푸른빛 엠블렘[이동속도]',
        shortLabel: '찬란한 이속 +1.5%',
        rarity: 'unique',
        scoreValue: 25
      },
      {
        id: 'blu-hit',
        name: '찬란한 푸른빛 엠블렘[적중률]',
        shortLabel: '찬란한 적중률 +1.5%',
        rarity: 'unique',
        scoreValue: 20
      }
    ]
  }
}

export const PLATINUM_CATALOG: Readonly<Record<'dealer' | 'buffer', readonly string[]>> = {
  dealer: ['미장착', '플래티넘 엠블렘[광적인 믿음]', '플래티넘 엠블렘[이단심판관의 성화]'],
  buffer: ['미장착', '플래티넘 엠블렘[러블리 템포]', '플래티넘 엠블렘[기분 전환]']
}

export const BUFF_PLATINUM_CATALOG: Readonly<Record<'dealer' | 'buffer', readonly string[]>> = {
  dealer: ['미장착', '플래티넘 엠블렘[광적인 믿음]'],
  buffer: ['미장착', '플래티넘 엠블렘[러블리 템포]']
}

function initialAvatar(role: 'dealer' | 'buffer'): AvatarState {
  if (role === 'buffer') {
    return {
      preset: 'worn',
      platinumTop: '플래티넘 엠블렘[러블리 템포]',
      platinumBottom: '플래티넘 엠블렘[러블리 템포]',
      buffPlatinumTop: '플래티넘 엠블렘[러블리 템포]',
      buffPlatinumBottom: '플래티넘 엠블렘[러블리 템포]',
      parts: [
        {
          slotId: 'HEADGEAR',
          slotName: '모자',
          rarity: 'rare',
          optionAbility: '정신력 55 증가',
          sockets: [
            { color: '붉은빛', emblemId: 'red-spr-25' },
            { color: '붉은빛', emblemId: 'red-spr-25' }
          ]
        },
        {
          slotId: 'HAIR',
          slotName: '머리',
          rarity: 'rare',
          optionAbility: '정신력 55 증가',
          sockets: [
            { color: '붉은빛', emblemId: 'red-spr-25' },
            { color: '붉은빛', emblemId: 'red-spr-25' }
          ]
        },
        {
          slotId: 'FACE',
          slotName: '얼굴',
          rarity: 'rare',
          optionAbility: '공격속도 6.0% 증가',
          sockets: [
            { color: '노란빛', emblemId: 'yel-aspd' },
            { color: '노란빛', emblemId: 'yel-aspd' }
          ]
        },
        {
          slotId: 'NECK',
          slotName: '목가슴',
          rarity: 'rare',
          optionAbility: '공격속도 6.0% 증가',
          sockets: [
            { color: '노란빛', emblemId: 'yel-spr-15' },
            { color: '노란빛', emblemId: 'empty' }
          ]
        },
        {
          slotId: 'JACKET',
          slotName: '상의',
          rarity: 'rare',
          optionAbility: '러블리 템포 스킬 Lv +1',
          sockets: [
            { color: '녹색빛', emblemId: 'grn-dual-int' },
            { color: '녹색빛', emblemId: 'grn-dual-int' }
          ]
        },
        {
          slotId: 'PANTS',
          slotName: '하의',
          rarity: 'rare',
          optionAbility: 'HP MAX 400 증가',
          sockets: [
            { color: '녹색빛', emblemId: 'grn-mcrit' },
            { color: '녹색빛', emblemId: 'grn-mcrit' }
          ]
        },
        {
          slotId: 'WAIST',
          slotName: '허리',
          rarity: 'rare',
          optionAbility: '회피율 5.5% 증가',
          sockets: [
            { color: '푸른빛', emblemId: 'blu-mspd' },
            { color: '푸른빛', emblemId: 'blu-mspd' }
          ]
        },
        {
          slotId: 'SHOES',
          slotName: '신발',
          rarity: 'rare',
          optionAbility: '이동속도 6.0% 증가',
          sockets: [
            { color: '푸른빛', emblemId: 'blu-mspd' },
            { color: '푸른빛', emblemId: 'blu-mspd' }
          ]
        },
        {
          slotId: 'SKIN',
          slotName: '피부',
          rarity: 'uncommon',
          optionAbility: '물리 피해 추가 감소 3.5%',
          sockets: [
            { color: '붉은빛', emblemId: 'red-spr-25' },
            { color: '붉은빛', emblemId: 'red-spr-25' }
          ]
        },
        {
          slotId: 'AURORA',
          slotName: '오라',
          rarity: 'rare',
          optionAbility: '모험가 오라',
          sockets: [
            { color: '붉은빛', emblemId: 'red-spr-25' },
            { color: '붉은빛', emblemId: 'red-spr-25' }
          ]
        }
      ]
    }
  }

  return {
    preset: 'worn',
    platinumTop: '플래티넘 엠블렘[이단심판관의 성화]',
    platinumBottom: '플래티넘 엠블렘[이단심판관의 성화]',
    buffPlatinumTop: '플래티넘 엠블렘[광적인 믿음]',
    buffPlatinumBottom: '플래티넘 엠블렘[광적인 믿음]',
    parts: [
      {
        slotId: 'HEADGEAR',
        slotName: '모자',
        rarity: 'rare',
        optionAbility: '캐스팅속도 14.0% 증가',
        sockets: [
          { color: '붉은빛', emblemId: 'red-str-25' },
          { color: '붉은빛', emblemId: 'red-str-25' }
        ]
      },
      {
        slotId: 'HAIR',
        slotName: '머리',
        rarity: 'rare',
        optionAbility: '캐스팅속도 14.0% 증가',
        sockets: [
          { color: '붉은빛', emblemId: 'red-str-25' },
          { color: '붉은빛', emblemId: 'red-str-17' }
        ]
      },
      {
        slotId: 'FACE',
        slotName: '얼굴',
        rarity: 'rare',
        optionAbility: '공격속도 6.0% 증가',
        sockets: [
          { color: '노란빛', emblemId: 'yel-aspd' },
          { color: '노란빛', emblemId: 'yel-aspd' }
        ]
      },
      {
        slotId: 'NECK',
        slotName: '목가슴',
        rarity: 'rare',
        optionAbility: '공격속도 6.0% 증가',
        sockets: [
          { color: '노란빛', emblemId: 'yel-str-15' },
          { color: '노란빛', emblemId: 'yel-aspd' }
        ]
      },
      {
        slotId: 'JACKET',
        slotName: '상의',
        rarity: 'rare',
        optionAbility: '이단심판관의 성화 스킬 Lv +1',
        sockets: [
          { color: '녹색빛', emblemId: 'grn-dual-str' },
          { color: '녹색빛', emblemId: 'grn-dual-str' }
        ]
      },
      {
        slotId: 'PANTS',
        slotName: '하의',
        rarity: 'rare',
        optionAbility: 'HP MAX 400 증가',
        sockets: [
          { color: '녹색빛', emblemId: 'grn-pcrit' },
          { color: '녹색빛', emblemId: 'grn-pcrit' }
        ]
      },
      {
        slotId: 'WAIST',
        slotName: '허리',
        rarity: 'rare',
        optionAbility: '회피율 5.5% 증가',
        sockets: [
          { color: '푸른빛', emblemId: 'blu-mspd' },
          { color: '푸른빛', emblemId: 'blu-mspd' }
        ]
      },
      {
        slotId: 'SHOES',
        slotName: '신발',
        rarity: 'rare',
        optionAbility: '힘 55 증가',
        sockets: [
          { color: '푸른빛', emblemId: 'blu-mspd' },
          { color: '푸른빛', emblemId: 'blu-mspd' }
        ]
      },
      {
        slotId: 'SKIN',
        slotName: '피부',
        rarity: 'uncommon',
        optionAbility: '물리 피해 추가 감소 3.5%',
        sockets: [
          { color: '붉은빛', emblemId: 'red-str-25' },
          { color: '붉은빛', emblemId: 'red-str-25' }
        ]
      },
      {
        slotId: 'AURORA',
        slotName: '오라',
        rarity: 'rare',
        optionAbility: '모험가 오라',
        sockets: [
          { color: '붉은빛', emblemId: 'red-str-25' },
          { color: '붉은빛', emblemId: 'red-str-25' }
        ]
      }
    ]
  }
}

export function bestAvatarOf(base: AvatarState, role: 'dealer' | 'buffer'): AvatarState {
  const bestByColor: Record<EmblemColor, string> =
    role === 'buffer'
      ? {
          붉은빛: 'red-spr-25',
          노란빛: 'yel-spr-15',
          녹색빛: 'grn-spr-15',
          푸른빛: 'blu-mspd'
        }
      : {
          붉은빛: 'red-str-25',
          노란빛: 'yel-str-15',
          녹색빛: 'grn-dual-str',
          푸른빛: 'blu-mspd'
        }

  return {
    preset: 'best',
    platinumTop: PLATINUM_CATALOG[role][role === 'buffer' ? 1 : 2],
    platinumBottom: PLATINUM_CATALOG[role][role === 'buffer' ? 1 : 2],
    buffPlatinumTop: BUFF_PLATINUM_CATALOG[role][1],
    buffPlatinumBottom: BUFF_PLATINUM_CATALOG[role][1],
    parts: base.parts.map((part) => ({
      ...part,
      rarity: part.slotId === 'SKIN' ? part.rarity : 'rare',
      sockets: part.sockets.map((socket) => ({
        ...socket,
        emblemId: bestByColor[socket.color]
      }))
    }))
  }
}

function makeSwitchingView(
  skillName: string,
  grades: readonly SwitchingGrade[]
): NonNullable<BuffView['switching']> {
  const flatSlots = BUFF_GROUPS.flatMap((group) => group.slots.map(([, slot]) => slot))

  return flatSlots.map((slot, index) => {
    const grade = grades[index] ?? 'empty'
    const isSpecial = index >= 9
    let itemName = '미장착'

    if (grade === 'legendary') {
      itemName = isSpecial
        ? `극한의 심연의 ${slot} : ${skillName}`
        : `극한의 심연의 편린 ${slot} : ${skillName}`
    } else if (grade === 'unique') {
      itemName = isSpecial
        ? `짙은 뒤틀린 심연의 ${slot} : ${skillName}`
        : `짙은 심연의 편린 ${slot} : ${skillName}`
    }

    return { slot, grade, itemName }
  })
}

function buildBuffView(role: 'dealer' | 'buffer', skillName: string, level: number): BuffView {
  if (role === 'buffer') {
    return {
      skillName,
      level,
      switching: null,
      leveling: [
        {
          slot: '칭호',
          gain: 3,
          target: 3,
          itemName: '모험가의 의지[빛]',
          detail: `${skillName} 스킬 Lv +3`
        },
        {
          slot: '아바타 상의',
          gain: 2,
          target: 2,
          itemName: '레어 상의 아바타',
          detail: '옵션 +1, 플래티넘 +1'
        },
        {
          slot: '아바타 하의',
          gain: 1,
          target: 1,
          itemName: '레어 하의 아바타',
          detail: '플래티넘 +1'
        }
      ]
    }
  }

  return {
    skillName,
    level,
    switching: makeSwitchingView(skillName, [
      'unique',
      'unique',
      'unique',
      'unique',
      'unique',
      'unique',
      'unique',
      'unique',
      'unique',
      'unique',
      'empty',
      'empty'
    ]),
    leveling: [
      {
        slot: '칭호',
        gain: 2,
        target: 3,
        itemName: '봉인의 수호자[어둠]',
        detail: `옵션 +1, 마법부여 +1`
      },
      {
        slot: '아바타 상의',
        gain: 2,
        target: 2,
        itemName: '레어 상의 아바타',
        detail: '옵션 +1, 플래티넘 +1'
      },
      {
        slot: '아바타 하의',
        gain: 1,
        target: 1,
        itemName: '레어 하의 아바타',
        detail: '플래티넘 +1'
      },
      {
        slot: '크리쳐',
        gain: 1,
        target: 1,
        itemName: '쁘띠 크리쳐',
        detail: `${skillName} 스킬 Lv +1`
      }
    ]
  }
}

export function activeWeaponCandidate(row: EquipmentRowState): WeaponCandidate | undefined {
  const list = row.weaponCandidatesByType[row.weaponType] ?? []
  const matched = list.find((c) => c.id === row.candidateId)
  if (matched) {
    return matched
  }

  return list[0]
}

export function resolvedRowItem(row: EquipmentRowState): ItemView {
  if (row.isWeapon) {
    const candidate = activeWeaponCandidate(row)
    if (!candidate) {
      return { itemId: null, itemName: EMPTY, rarity: null }
    }

    if (candidate.supportsComplete && row.tune === 'complete' && candidate.completeItem) {
      return candidate.completeItem
    }

    if (candidate.supportsRelease && row.release < 100 && candidate.releasePendingItem) {
      return candidate.releasePendingItem
    }

    return candidate.item
  }

  const candidate = row.candidates.find((c) => c.id === row.candidateId)
  if (candidate) {
    return candidate.item
  }

  return { itemId: null, itemName: EMPTY, rarity: null }
}

export function weaponSummaryText(row: EquipmentRowState): string {
  const candidate = activeWeaponCandidate(row)
  if (!candidate) {
    return EMPTY
  }

  if (candidate.supportsRelease) {
    return `${row.weaponType} ${candidate.rarityLabel} ${candidate.line} 개방률 ${formatNumber(row.release)}%`
  }

  if (row.tune === 'complete') {
    return `${row.weaponType} ${candidate.rarityLabel} ${candidate.line} 완료`
  }

  const tuneText = row.tune > 0 ? ` ${['', 'I', 'II', 'III'][row.tune]}` : ''

  return `${row.weaponType} ${candidate.rarityLabel} ${candidate.line}${tuneText}`
}

export function activeEnchantOf(row: EquipmentRowState): {
  label: string
  tier: string | null
  candidate: EnchantCandidate | null
} {
  const candidate = row.enchantChoices.find((c) => c.id === row.enchantId) ?? null
  if (candidate) {
    return { label: candidate.primaryLabel, tier: candidate.tier, candidate }
  }

  return { label: row.wornEnchantLabel, tier: null, candidate: null }
}

function initialArmorKind(
  slotId: string,
  wornKind: 'enhance' | 'amplify' | undefined
): '강화' | '증폭' {
  if (slotId === 'JACKET' || slotId === 'SHOULDER' || wornKind === 'amplify') {
    return '증폭'
  }

  return '강화'
}

function initialArmorLevel(slotId: string, wornValue: number | undefined): number {
  if (slotId === 'JACKET') {
    return 12
  }

  if (slotId === 'SHOULDER') {
    return 11
  }

  if (wornValue !== undefined) {
    return wornValue
  }

  return 10
}

function buildRows(detail: CharacterDetailView, role: 'dealer' | 'buffer'): EquipmentRowState[] {
  const view = toEquipmentView(detail)
  const sets = equipmentSets()
  const setId = view.set?.id ?? sets[0].setItemId
  const weaponTypes: readonly string[] =
    role === 'buffer' ? BUFFER_WEAPON_TYPES : SWORD_WEAPON_TYPES
  const weaponCandidatesByType: Record<string, WeaponCandidate[]> = {}

  for (const type of weaponTypes) {
    weaponCandidatesByType[type] = buildWeaponCandidates(type)
  }

  const rows: EquipmentRowState[] = []
  const weaponType = weaponTypes[0]
  const weaponCandidates = weaponCandidatesByType[weaponType]
  const primordialLegacy =
    weaponCandidates.find((c) => c.line === '레거시' && c.rarityLabel === '태초') ??
    weaponCandidates[weaponCandidates.length - 1]
  const weaponEnchantChoices = buildEnchantCandidates('WEAPON', role)
  const wornWeaponEnchant = weaponEnchantChoices[0] ?? null

  rows.push({
    slotId: 'WEAPON',
    slot: '무기',
    isWeapon: true,
    weaponType,
    weaponTypes,
    candidateId: primordialLegacy.id,
    candidates: [],
    weaponCandidatesByType,
    kind: role === 'buffer' ? '증폭' : '강화',
    level: role === 'buffer' ? 12 : 13,
    tune: 2,
    release: 100,
    enchantId: wornWeaponEnchant?.id ?? 'worn',
    wornEnchantLabel: wornWeaponEnchant?.primaryLabel ?? '모든 속성 강화 +15',
    wornEnchantId: wornWeaponEnchant?.id ?? null,
    enchantChoices: weaponEnchantChoices
  })

  for (const slotId of EQUIPMENT_VARIANT_SLOTS) {
    const worn = view.items.find((i) => i.slotId === slotId)
    const slotName = worn?.slotName ?? slotId
    const candidates = buildEquipmentCandidates(setId, slotId)
    const matchedCandidate =
      candidates.find((c) => c.item.itemId === worn?.itemId) ??
      candidates.find((c) => c.rarityLabel === '에픽') ??
      candidates[0]
    const enchantChoices = buildEnchantCandidates(slotId, role)
    // 상의, 머리어깨 등은 종결과 동일하게 설정해 '현재=종결 중복 제거' 동작을 확인한다.
    const sameAsBest = slotId === 'JACKET' || slotId === 'SHOULDER' || slotId === 'AMULET'
    const matchedEnchant = sameAsBest
      ? (enchantChoices.find((c) => c.tier === '종결') ?? null)
      : (enchantChoices.find((c) => c.tier === '준종결') ?? enchantChoices[0] ?? null)

    rows.push({
      slotId,
      slot: slotName,
      isWeapon: false,
      weaponType: '',
      weaponTypes: [],
      candidateId: matchedCandidate.id,
      candidates,
      weaponCandidatesByType: {},
      kind: initialArmorKind(slotId, worn?.reinforce?.kind),
      level: initialArmorLevel(slotId, worn?.reinforce?.value),
      tune: slotId === 'JACKET' || slotId === 'SHOULDER' ? 3 : 1,
      release: 100,
      enchantId: matchedEnchant?.id ?? 'worn',
      wornEnchantLabel: matchedEnchant?.primaryLabel ?? worn?.enchants[0]?.label ?? '없음',
      wornEnchantId: matchedEnchant?.id ?? null,
      enchantChoices
    })
  }

  return rows
}

function buildExtras(detail: CharacterDetailView): ExtraSlotState[] {
  const view = toEquipmentView(detail)
  const worn = {
    title: view.items.find((i) => i.slotId === 'TITLE'),
    creature: view.creature,
    aura: view.aura
  }
  const labels = { title: '칭호', creature: '크리쳐', aura: '오라' } as const

  return enchantOptionsFixture.slotItems.map(({ category, tiers }) => {
    const current = worn[category]
    const choices = tiers.flatMap((t) =>
      t.options.flatMap((o, idx) =>
        o.cards.slice(0, 1).map((c) => ({
          id: `${category}:${t.tier}:${idx}`,
          tier: t.tier,
          itemId: c.itemId ?? '',
          itemName: c.gameItemName ?? c.itemName,
          rarity: itemRarityOfGrade(c.itemRarity) ?? 'rare',
          priceText: goldLabel(c.unitPrice)
        }))
      )
    )
    const first = choices[0]

    const itemId = current?.itemId ?? first?.itemId ?? ''
    const itemName = current?.itemName ?? first?.itemName ?? EMPTY
    const rarity = current?.rarity ?? first?.rarity ?? 'rare'

    return {
      slot: labels[category],
      itemId,
      itemName,
      rarity,
      choices
    }
  })
}

const ARTIFACT_PREFIX = /^(?:\[[^[\]]*\]\s*)+/

function cleanArtifactName(name: string | null | undefined): string {
  if (!name) {
    return EMPTY
  }

  return name.replace(ARTIFACT_PREFIX, '')
}

function buildArtifacts(detail: CharacterDetailView): ArtifactSlotState[] {
  const view = toEquipmentView(detail)
  const specs: readonly {
    color: ArtifactColor
    label: string
    uniqueName: string
    legendaryName: string
  }[] = [
    {
      color: 'RED',
      label: '레드',
      uniqueName: '타오르는 황혼의 공명',
      legendaryName: '태양을 삼킨 붉은 송곳니'
    },
    {
      color: 'BLUE',
      label: '블루',
      uniqueName: '기민한 적룡의 날개',
      legendaryName: '폭풍을 가르는 푸른 날개'
    },
    {
      color: 'GREEN',
      label: '그린',
      uniqueName: '빛을 머금은 이슬',
      legendaryName: '생명을 품은 초록 결정'
    }
  ]

  return specs.map(({ color, label, uniqueName, legendaryName }) => {
    const worn = view.artifacts.find((a) => a.slotColor === color)
    const wornItemId = worn?.itemId ?? null
    const wornName = cleanArtifactName(worn?.itemName)
    const wornRarity = worn?.rarity ?? 'unique'
    const uniqueLabel = wornName === EMPTY ? uniqueName : wornName

    const choices: ArtifactCandidate[] = [
      {
        id: `${color}:empty`,
        itemId: null,
        itemName: EMPTY,
        rarity: 'common',
        rarityLabel: '미착용',
        scoreValue: 0
      },
      {
        id: `${color}:unique`,
        itemId: wornItemId,
        itemName: uniqueLabel,
        rarity: wornRarity === 'legendary' ? 'unique' : wornRarity,
        rarityLabel: '유니크',
        scoreValue: 65
      },
      {
        id: `${color}:legendary`,
        itemId: wornItemId,
        itemName: legendaryName,
        rarity: 'legendary',
        rarityLabel: '레전더리',
        scoreValue: 110
      }
    ]

    const initialId = wornName === EMPTY ? `${color}:empty` : `${color}:unique`

    return {
      color,
      colorLabel: label,
      candidateId: initialId,
      choices
    }
  })
}

export function buildExample(scene: Scene) {
  const role: 'dealer' | 'buffer' = scene === 'buffer' ? 'buffer' : 'dealer'
  const detail = storyCharacterDetail(role)
  const sets = equipmentSets()
  const view = toEquipmentView(detail)
  const equipmentSetId = view.set?.id ?? sets[0].setItemId
  const switching = buffSwitchingOf({
    role,
    jobName: detail.character.jobName,
    buff: detail.buff.equipment,
    skillStyle: detail.skillStyle
  })
  const allOathSets = oathSets()
  const oathSetId =
    allOathSets.find((s) => s.name === detail.oath?.setInfo?.setName)?.setId ?? allOathSets[0].setId
  const oathVariants = oathVariantsOf(oathSetId)
  const oathBody =
    detail.oath?.info?.itemName ?? oathVariants[oathVariants.length - 1]?.item.itemName ?? EMPTY
  const crystals: CrystalState[] = Array.from({ length: 11 }, (_, idx) => {
    const c = detail.oath?.crystal.find((x) => x.slotNo === idx)
    if (c) {
      const grade = c.itemRarity ?? '에픽'
      const tune = c.tune?.level ?? 1

      return { grade, tune }
    }

    if (idx < 2) {
      return { grade: '태초', tune: 0 }
    }

    return { grade: '에픽', tune: 1 }
  })
  const skillName = switching?.skillName ?? (role === 'buffer' ? '러블리 템포' : '광적인 믿음')
  const buffLevel = switching?.level ?? (role === 'buffer' ? 31 : 19)
  const buffView = buildBuffView(role, skillName, buffLevel)

  const initialStepCount = detail.oath?.info?.oathUpgrade?.options.length ?? 4
  const oathUpgrades: OathUpgradeChoiceState[] = oathUpgradeSteps()
    .slice(0, initialStepCount)
    .map((s) => ({ step: s.step, option: s.options[0].option }))

  const baseScore = simulationScore(role === 'dealer' ? 'equipment' : 'buff').value ?? 1_365_155
  const uniqueSwitching = role === 'buffer' ? 0 : 10
  const worn: DraftState = {
    equipmentSetId,
    rows: buildRows(detail, role),
    extras: buildExtras(detail),
    artifacts: buildArtifacts(detail),
    oathSetId,
    oathBody,
    crystals,
    oathUpgrades,
    avatar: initialAvatar(role),
    buffLevel,
    uniqueSwitching,
    legendarySwitching: 0
  }

  return {
    role,
    detail,
    equipmentSets: sets,
    oathSets: allOathSets,
    buffView,
    worn,
    baseScore
  } as const
}

export type SimulatorExample = ReturnType<typeof buildExample>

export function switchSetRows(
  rows: readonly EquipmentRowState[],
  nextSetId: string
): EquipmentRowState[] {
  return rows.map((row) => {
    if (row.isWeapon) {
      return row
    }

    const nextCandidates = buildEquipmentCandidates(nextSetId, row.slotId)
    const prev = row.candidates.find((c) => c.id === row.candidateId)
    const matched =
      nextCandidates.find((c) => c.rarityLabel === prev?.rarityLabel) ?? nextCandidates[0]
    const nextCandidateId = matched?.id ?? row.candidateId

    return {
      ...row,
      candidates: nextCandidates,
      candidateId: nextCandidateId
    }
  })
}

export function applyDigacy(draft: DraftState): DraftState {
  return {
    ...draft,
    rows: draft.rows.map((row) => {
      if (!row.isWeapon) {
        return row
      }

      const list = row.weaponCandidatesByType[row.weaponType] ?? []
      const digacy = list.find((c) => c.supportsRelease)
      if (!digacy) {
        return row
      }

      return { ...row, candidateId: digacy.id, tune: 0, release: 100 }
    })
  }
}

export function applyFullTune(draft: DraftState): DraftState {
  return {
    ...draft,
    rows: draft.rows.map((row) => {
      if (row.isWeapon) {
        const candidate = activeWeaponCandidate(row)
        if (!candidate || candidate.supportsRelease) {
          return row
        }

        if (candidate.supportsComplete) {
          return { ...row, tune: 'complete' }
        }

        return { ...row, tune: candidate.maxTune as WeaponGrowth }
      }

      const candidate = row.candidates.find((c) => c.id === row.candidateId)
      if (!candidate || candidate.maxTune === 0) {
        return row
      }

      return { ...row, tune: candidate.maxTune as WeaponGrowth }
    })
  }
}

export function applyBulkReinforce(
  draft: DraftState,
  kind: '강화' | '증폭',
  level: number
): DraftState {
  const rows = draft.rows.map((row) => (row.isWeapon ? row : { ...row, kind, level }))

  return { ...draft, rows }
}

export function summarizeAvatarEmblems(
  avatar: AvatarState,
  role: 'dealer' | 'buffer'
): { color: EmblemColor; items: { label: string; count: number; empty: boolean }[] }[] {
  const colors: EmblemColor[] = ['붉은빛', '노란빛', '녹색빛', '푸른빛']

  return colors.map((color) => {
    const counts = new Map<string, { label: string; count: number; empty: boolean }>()

    for (const part of avatar.parts) {
      for (const socket of part.sockets) {
        if (socket.color !== color) {
          continue
        }

        const opt = EMBLEM_CATALOG[role][color].find((e) => e.id === socket.emblemId)
        const label = opt?.shortLabel ?? '빈칸'
        const existing = counts.get(label)
        if (existing) {
          existing.count += 1
        } else {
          counts.set(label, { label, count: 1, empty: socket.emblemId === 'empty' })
        }
      }
    }

    return { color, items: [...counts.values()] }
  })
}

export type DiffEntry = {
  readonly key: string
  readonly label: string
  readonly before: string
  readonly after: string
}

export function computeDiff(
  example: SimulatorExample,
  worn: DraftState,
  draft: DraftState
): DiffEntry[] {
  const entries: DiffEntry[] = []

  if (worn.equipmentSetId !== draft.equipmentSetId) {
    const before =
      example.equipmentSets.find((s) => s.setItemId === worn.equipmentSetId)?.setItemName ?? ''
    const after =
      example.equipmentSets.find((s) => s.setItemId === draft.equipmentSetId)?.setItemName ?? ''
    entries.push({ key: 'set', label: '장비 세트', before, after })
  }

  for (let i = 0; i < draft.rows.length; i += 1) {
    const before = worn.rows[i]
    const after = draft.rows[i]
    if (!before || !after) {
      continue
    }

    if (after.isWeapon) {
      const bText = weaponSummaryText(before)
      const aText = weaponSummaryText(after)
      if (bText !== aText) {
        entries.push({ key: 'weapon', label: '무기', before: bText, after: aText })
      }
    } else if (before.candidateId !== after.candidateId || before.tune !== after.tune) {
      const bItem = resolvedRowItem(before).itemName ?? EMPTY
      const aItem = resolvedRowItem(after).itemName ?? EMPTY
      const bTune =
        typeof before.tune === 'number' && before.tune > 0
          ? ` ${['', 'I', 'II', 'III'][before.tune]}`
          : ''
      const aTune =
        typeof after.tune === 'number' && after.tune > 0
          ? ` ${['', 'I', 'II', 'III'][after.tune]}`
          : ''
      entries.push({
        key: `item-${after.slotId}`,
        label: after.slot,
        before: `${bItem}${bTune}`,
        after: `${aItem}${aTune}`
      })
    }

    if (before.kind !== after.kind || before.level !== after.level) {
      entries.push({
        key: `reinf-${after.slotId}`,
        label: `${after.slot} 강화, 증폭`,
        before: `${before.kind} +${formatNumber(before.level)}`,
        after: `${after.kind} +${formatNumber(after.level)}`
      })
    }

    if (before.enchantId !== after.enchantId) {
      entries.push({
        key: `enc-${after.slotId}`,
        label: `${after.slot} 마법부여`,
        before: activeEnchantOf(before).label,
        after: activeEnchantOf(after).label
      })
    }
  }

  for (let i = 0; i < draft.artifacts.length; i += 1) {
    const before = worn.artifacts[i]
    const after = draft.artifacts[i]
    if (!before || !after || before.candidateId === after.candidateId) {
      continue
    }

    const bItem = before.choices.find((c) => c.id === before.candidateId)
    const aItem = after.choices.find((c) => c.id === after.candidateId)
    entries.push({
      key: `artifact-${after.color}`,
      label: `아티팩트 ${after.colorLabel}`,
      before: bItem ? `${bItem.itemName} (${bItem.rarityLabel})` : EMPTY,
      after: aItem ? `${aItem.itemName} (${aItem.rarityLabel})` : EMPTY
    })
  }

  if (worn.oathSetId !== draft.oathSetId) {
    const before = example.oathSets.find((s) => s.setId === worn.oathSetId)?.name ?? ''
    const after = example.oathSets.find((s) => s.setId === draft.oathSetId)?.name ?? ''
    entries.push({ key: 'oath-set', label: '서약 세트', before, after })
  }

  if (worn.oathBody !== draft.oathBody) {
    entries.push({
      key: 'oath-body',
      label: '서약 본체',
      before: worn.oathBody,
      after: draft.oathBody
    })
  }

  const changedCrystals = draft.crystals.filter(
    (c, idx) => c.grade !== worn.crystals[idx]?.grade || c.tune !== worn.crystals[idx]?.tune
  ).length
  if (changedCrystals > 0) {
    entries.push({
      key: 'oath-crystals',
      label: '광휘 결정',
      before: `${worn.crystals.filter((c) => c.grade === '태초').length}태초`,
      after: `${draft.crystals.filter((c) => c.grade === '태초').length}태초 (${changedCrystals}칸 변경)`
    })
  }

  const oathUpgradeChanged =
    worn.oathUpgrades.length !== draft.oathUpgrades.length ||
    draft.oathUpgrades.some((u, idx) => worn.oathUpgrades[idx]?.option !== u.option)
  if (oathUpgradeChanged) {
    entries.push({
      key: 'oath-step',
      label: '묵언의 진의',
      before: `${worn.oathUpgrades.length}단계`,
      after: `${draft.oathUpgrades.length}단계`
    })
  }

  const emblemChanged =
    worn.avatar.platinumTop !== draft.avatar.platinumTop ||
    worn.avatar.platinumBottom !== draft.avatar.platinumBottom ||
    worn.avatar.buffPlatinumTop !== draft.avatar.buffPlatinumTop ||
    worn.avatar.buffPlatinumBottom !== draft.avatar.buffPlatinumBottom ||
    draft.avatar.parts.some((p, pi) =>
      p.sockets.some((s, si) => s.emblemId !== worn.avatar.parts[pi]?.sockets[si]?.emblemId)
    )
  if (emblemChanged) {
    entries.push({
      key: 'avatar',
      label: '아바타, 엠블렘',
      before: worn.avatar.preset === 'best' ? '종결 아바타' : '현재 착용',
      after: draft.avatar.preset === 'best' ? '종결 아바타와 엠블렘' : '개별 엠블렘 변경'
    })
  }

  if (worn.buffLevel !== draft.buffLevel) {
    entries.push({
      key: 'buff-level',
      label: '버프 강화',
      before: `Lv. ${worn.buffLevel}`,
      after: `Lv. ${draft.buffLevel}`
    })
  }

  if (
    worn.uniqueSwitching !== draft.uniqueSwitching ||
    worn.legendarySwitching !== draft.legendarySwitching
  ) {
    entries.push({
      key: 'switching',
      label: '짙편린',
      before: `유니크 ${worn.uniqueSwitching}, 레전더리 ${worn.legendarySwitching}`,
      after: `유니크 ${draft.uniqueSwitching}, 레전더리 ${draft.legendarySwitching}`
    })
  }

  return entries
}

export function computeMetrics(example: SimulatorExample, draft: DraftState) {
  const { worn, role, baseScore, detail } = example

  function scoreOf(state: DraftState): number {
    let total = 0

    for (const row of state.rows) {
      total += row.level * 3_100 + (row.kind === '증폭' ? 12_400 : 0)
      if (row.isWeapon) {
        const candidate = activeWeaponCandidate(row)
        if (candidate?.supportsRelease) {
          // 디거시 개방률 100%는 레거시 조율 완료와 동일 기준선(특히 버퍼)으로 시뮬레이션한다.
          total += 42_000 + Math.round((row.release / 100) * 18_000)
        } else if (row.tune === 'complete') {
          total += 60_000
        } else {
          total += 42_000 + row.tune * 4_800
        }
      } else if (typeof row.tune === 'number') {
        total += row.tune * 4_400
      }

      const enc = activeEnchantOf(row).candidate
      total += (enc?.scoreWeight ?? 20) * 420
    }

    for (const artifact of state.artifacts) {
      const choice = artifact.choices.find((c) => c.id === artifact.candidateId)
      total += (choice?.scoreValue ?? 0) * 180
    }

    for (const c of state.crystals) {
      const idx = CRYSTAL_GRADES.indexOf(c.grade as (typeof CRYSTAL_GRADES)[number])
      total += (idx + 1) * 7_100 + c.tune * 1_200
    }

    total += state.oathUpgrades.length * 8_900

    for (const part of state.avatar.parts) {
      for (const socket of part.sockets) {
        const opt = EMBLEM_CATALOG[role][socket.color].find((e) => e.id === socket.emblemId)
        total += (opt?.scoreValue ?? 0) * (role === 'buffer' ? 280 : 120)
      }
    }

    if (state.avatar.platinumTop !== '미장착') {
      total += 12_000
    }

    if (state.avatar.platinumBottom !== '미장착') {
      total += 12_000
    }

    if (state.avatar.buffPlatinumTop !== '미장착') {
      total += 7_400
    }

    if (state.avatar.buffPlatinumBottom !== '미장착') {
      total += 7_400
    }

    total += state.buffLevel * 7_400 + state.uniqueSwitching * 4_100
    // 레전더리 짙편린은 수치가 미정이므로 점수에 임의 가산하지 않는다.

    return total
  }

  const delta = scoreOf(draft) - scoreOf(worn)
  const fameDelta = Math.round(delta / 110)

  return {
    fame: (detail.character.fame ?? 136_647) + fameDelta,
    fameDelta,
    score: baseScore + delta,
    scoreDelta: delta,
    buffLevel: draft.buffLevel,
    buffDelta: draft.buffLevel - worn.buffLevel
  }
}

export function setPointOf(draft: DraftState): number {
  const base = 2_480
  const tuneBonus = draft.rows.reduce((sum, row) => {
    if (row.isWeapon || typeof row.tune !== 'number') {
      return sum
    }

    return sum + row.tune * 15
  }, 0)

  return base + tuneBonus
}

export function oathCrystalIconId(setId: number, grade: string): string | null {
  const match = oathCrystalVariantsOf(setId).find((v) => v.rarity === grade)
  if (match) {
    return match.item.itemId
  }

  return null
}
