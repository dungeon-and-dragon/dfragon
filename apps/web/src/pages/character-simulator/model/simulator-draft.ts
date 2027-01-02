import type { EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import type { LabItemTier, SlotItemCategory } from '@dfragon/lib/lab-items'
import {
  blackFangConversionNameOf,
  EQUIPMENT_VARIANT_SLOTS,
  type EquipmentSet,
  type OathUpgradeSelection,
  type EquipmentVariant,
  type EquipmentVariantSlot,
  emptySlotVariantOf,
  equipmentSets,
  equipmentVariantsOf,
  findEquipmentVariant,
  findWeaponVariant,
  jobWeaponTypesOf,
  resolveEquipmentItems,
  switchEquipmentSet,
  WEAPON_RELEASE_MAX,
  type WeaponVariant,
  weaponItemOf,
  weaponMaxTuneLevelOf,
  weaponVariantsOf
} from '@dfragon/lib/equipment-variants'
import type { BuffSwitching } from '@dfragon/lib/buff-switching'
import {
  type PlatinumCategory,
  platinumLevelOf,
  withoutPlatinumLevel
} from '@dfragon/lib/platinum-items'
import type { UpgradeType } from '#entities/catalog'
import {
  type CharacterDetailView,
  type EnchantOption,
  type EnchantRole,
  type ItemView,
  itemRarityOfGrade,
  toItemView
} from '#entities/character'
import type {
  EquipmentSimulationChange,
  SimulationCatalogChanges
} from '#entities/character-detail'
import type { LoadedResult } from '#shared/lib/useLoadedResult'
import type {
  EnchantOptions,
  LabEnchantCard,
  LabSlotItemCard,
  LabSlotItemOption
} from '#entities/item'
import { EMPTY_SLOT_NAME } from './empty-slot'
import { equippedEnchantLabels, optionEnchantLabels } from './enchant-label'
import type { AvatarPresetChange } from './simulator-avatar'
import {
  catalogRequestOf,
  editSimulatorCatalog,
  type SimulatorCatalogAction
} from './simulator-catalog'
import {
  changeUpgradeOption,
  changeUpgradeUnlock,
  type SimulatorOathUpgrade
} from './simulator-oath-upgrade'
import {
  type CrystalCombination,
  type CrystalDraft,
  combineCrystals,
  fillEmptyCrystals,
  swapPrimevalCrystal,
  changeCrystal,
  changeOathBody,
  changeOathSet,
  hasOathChanges,
  NO_OATH_CHANGES,
  type NormalCrystal,
  type OathChanges,
  type OathCrystalChange,
  oathCrystalChanges,
  type SimulatorOath,
  type SimulatorOathBody,
  type SimulatorOathCrystal
} from './simulator-oath'
import {
  type BuffLevelChange,
  changeBuffLevel,
  switchingChangesAfter,
  type SwitchingEquipmentChange
} from './simulator-switching'

type EquipmentItem = CharacterDetailView['equipment']['equipment'][number]
type SetItem = CharacterDetailView['equipment']['setItemInfo'][number]
type SimulatorDetail = Pick<
  CharacterDetailView,
  'character' | 'equipment' | 'card' | 'creature' | 'avatar'
>
type WornItem = Parameters<typeof toItemView>[0]

const TITLE_SLOT_ID = 'TITLE'
export const WEAPON_SLOT_ID = 'WEAPON'
const AURA_SLOT_ID = 'AURORA'
// 캐릭터 상세 장비 탭과 같은 부위 이름이다. 칭호는 응답의 부위 이름을 쓴다.
const SLOT_ITEM_NAMES: Readonly<Record<SlotItemCategory, string>> = {
  title: '칭호',
  creature: '크리쳐',
  aura: '오라'
}

// API가 현재 수치보다 높게 올리는 변경을 거절하는 상한이다. 이미 더 높은 장비는 그 수치까지 둔다.
export const REINFORCE_LIMIT = 20
// 점수 엔진이 강화, 증폭 수치를 다시 계산하는 장비 레벨이다.
const SIMULATED_ITEM_LEVEL = 115
const EXALTED_KIND = '유일'
const BLACK_FANG_KIND = '흑아'
export const FULL_POTENCY = 100
// 응답의 정밀도 값 끝에 붙어 올 수 있는 퍼센트 기호다.
const POTENCY_PERCENT_SUFFIX = /%$/
const RELEASE_LINE = '해방'
// 무기 선택지는 아이템 이름 대신 계열 이름으로 부르고, 등급은 글자 색으로만 나타낸다.
const WEAPON_LINE_NAMES: Readonly<Record<NonNullable<WeaponVariant['line']>, string>> = {
  기본: '레거시',
  해방: '디거시',
  '태초의 별': '태초의 별'
}
const UNIQUE_WEAPON_NAME = '유니크'
// 장비 세트 선택에 두지 않는 세트다. 차원 속의 이야기 세트.
const HIDDEN_EQUIPMENT_SET_IDS: ReadonlySet<string> = new Set(['b9403caf99c157682d1d468d899e9aaa'])
export { EMPTY_SLOT_NAME } from './empty-slot'
// 응답 순서와 같은 장비 부위 순서와, 비어 있는 부위에 쓰는 응답의 부위 이름이다.
const EQUIPMENT_SLOT_NAMES: Readonly<Record<EnchantGradeSlot | typeof TITLE_SLOT_ID, string>> = {
  WEAPON: '무기',
  TITLE: '칭호',
  JACKET: '상의',
  SHOULDER: '머리어깨',
  PANTS: '하의',
  SHOES: '신발',
  WAIST: '벨트',
  AMULET: '목걸이',
  WRIST: '팔찌',
  RING: '반지',
  SUPPORT: '보조장비',
  MAGIC_STON: '마법석',
  EARRING: '귀걸이'
}
export const TUNED_WEAPON_NAME = '레거시 조율 완료'

export type EnchantChoice = Readonly<{
  id: string
  tier: LabItemTier
  options: EnchantOption[]
  cards: LabEnchantCard[]
}>

export type EnchantChoicesStatus = LoadedResult<EnchantOptions>['status']

/**
 * maxTune이 0이면 조율할 수 없는 아이템이다. 무기 선택지는 variant 대신 weapon이 있고, name은 아이템 이름이 아니라 계열
 * 이름이다.
 */
export type VariantChoice = Readonly<{
  id: string
  itemId: string
  name: string
  rarity: ItemView['rarity']
  maxTune: number
  exalted: boolean
  variant: EquipmentVariant | null
  weapon: WeaponVariant | null
}>

export type WeaponTypeChoice = Readonly<{
  type: string
  variants: readonly VariantChoice[]
}>

/**
 * wornVariantId, wornTune, wornPotency, wornRelease는 지금 기준의 아이템, 조율, 정밀도, 해방 수치다. 장비 세트를 고르면 그
 * 세트로 옮긴 값이고, wornVariantId가 null이면 선택지에 없는 착용 아이템이다. wornMaxTune은 선택지에 없는 착용 아이템의 조율
 * 상한이다(무기). empty는 비어 있는 부위이고, 선택지의 아이템을 고른 뒤에만 강화, 증폭, 마법부여를 고를 수 있다. weaponTypes는 무기
 * 줄에만 있는 고를 수 있는 무기 종류이고, variants는 그 종류들의 선택지를 모두 담는다. wornSetPoint, wornSetItemId는 착용 아이템의 세트 포인트와
 * 세트이고, 선택지에 없는 착용 아이템의 세트 포인트를 셀 때 쓴다. wornEnchantCard는 착용한 마법부여와 표시가 같은 선택지의
 * 카드이고, 찾지 못하면 null이다.
 */
export type SimulatorSlot = ItemView &
  Readonly<{
    slotId: EnchantGradeSlot
    slotName: string | null
    reinforce: number
    amplified: boolean
    reinforceLimit: number
    reinforceEditable: boolean
    enchants: EnchantOption[]
    enchantChoices: EnchantChoice[]
    enchantChoicesStatus: EnchantChoicesStatus
    wornEnchantCard: LabEnchantCard | null
    variants: readonly VariantChoice[]
    wornVariantId: string | null
    wornTune: number
    wornPotency: number | null
    wornRelease: number | null
    wornMaxTune: number
    wornSetPoint: number | null
    wornSetItemId: string | null
    empty: boolean
    weaponTypes: readonly WeaponTypeChoice[]
    wornWeaponType: string | null
  }>

/** name, platinumLevel, itemId, rarity는 엔진에 넘길 게임 아이템이고, cards는 화면에 보일 실험실 아이템과 가격이다. */
export type SlotItemChoice = Readonly<{
  id: string
  tier: LabItemTier
  name: string
  platinumLevel: number | null
  itemId: string
  rarity: ItemView['rarity']
  cards: LabSlotItemCard[]
}>

export type SimulatorSlotItem = ItemView &
  Readonly<{
    category: SlotItemCategory
    slotName: string
    platinumLevel: number | null
    choices: readonly SlotItemChoice[]
    choicesStatus: EnchantChoicesStatus
    wornChoiceId: string | null
  }>

export type SimulatorRow =
  | Readonly<{ kind: 'equipment'; slot: SimulatorSlot }>
  | Readonly<{ kind: 'slotItem'; slotItem: SimulatorSlotItem }>

/**
 * 장비 세트 줄이다. mainSetId는 캐릭터의 주 세트이고, 세트를 고르지 않았을 때 선택된 세트다. 주 세트가 없으면(장비가 비었거나
 * 세트 목록 밖 세트) null이다. rarity, point는 상세 응답이 준 주 세트의 등급과 세트 포인트다.
 */
export type SimulatorEquipmentSet = Readonly<{
  mainSetId: string | null
  rarity: ItemView['rarity']
  point: number | null
  sets: readonly EquipmentSet[]
}>

/**
 * 부위의 원하는 상태다. `enchantId`가 null이면 착용한 마법부여를 그대로 두고, `variantId`가 null이면 선택지에 없는 착용
 * 아이템을 그대로 둔다. `potency`는 유일 장비일 때만, `release`는 해방 계열 무기일 때만 값이 있다.
 */
export type SlotDraft = Readonly<{
  reinforce: number
  amplified: boolean
  enchantId: string | null
  variantId: string | null
  tune: number
  potency: number | null
  release: number | null
}>

export type WeaponTuneStage = number | 'complete'

/** 0은 캐릭터가 고른 갈래를 지운 것이다. */
export type SavedSkillUpgrades = Readonly<Record<string, UpgradeType | 0>>

export type SkillUpgradeChanges = Readonly<{
  evolution: SavedSkillUpgrades
  enhancement: SavedSkillUpgrades
}>

export const NO_SKILL_UPGRADES: SkillUpgradeChanges = { evolution: {}, enhancement: {} }

export function hasSkillUpgradeChanges({ evolution, enhancement }: SkillUpgradeChanges): boolean {
  return Object.keys(evolution).length > 0 || Object.keys(enhancement).length > 0
}

export type PlatinumLevelChanges = Readonly<Record<PlatinumCategory, number | null>>

export const NO_PLATINUM_LEVELS: PlatinumLevelChanges = {
  title: null,
  creature: null,
  weaponAvatar: null
}

/**
 * 고른 장비 세트, 기준과 다른 장비 부위, 바꾸려고 고른 칭호, 크리쳐, 오라 묶음 id, 아바타 프리셋, 버프 강화 스킬 레벨,
 * 짙편린 등록 수, 서약, 서약 세트 선택지, 플래티넘 레벨, 스킬 레벨과 스킬 개화, 강화의 바꾼 것만 담는다. 스킬 변경의 key는 스킬 창 데이터 묶음의 skillId다.
 */
export type SimulatorChanges = Readonly<{
  equipmentSet: string | null
  equipment: Readonly<Partial<Record<EnchantGradeSlot, SlotDraft>>>
  slotItems: Readonly<Partial<Record<SlotItemCategory, string>>>
  avatarPreset: AvatarPresetChange
  buffLevel: BuffLevelChange
  switchingEquipment: SwitchingEquipmentChange
  oath: OathChanges
  oathSetOption: string | null
  platinumLevels: PlatinumLevelChanges
  skillLevels: Readonly<Record<string, number>>
  skillUpgrades: SkillUpgradeChanges
}> &
  SimulationCatalogChanges

export const NO_CHANGES: SimulatorChanges = {
  equipmentSet: null,
  equipment: {},
  slotItems: {},
  avatarPreset: null,
  buffLevel: null,
  switchingEquipment: null,
  oath: NO_OATH_CHANGES,
  oathSetOption: null,
  platinumLevels: NO_PLATINUM_LEVELS,
  skillLevels: {},
  skillUpgrades: NO_SKILL_UPGRADES
}

/** skillId는 API의 32자리 스킬 ID이고, type이 null이면 고른 갈래를 지운다. */
export type SkillUpgradeChange = Readonly<{ skillId: string; type: UpgradeType | null }>

/** skillId는 API의 32자리 스킬 ID이고, level은 계산에 쓰는 레벨이다. */
export type SkillLevelChange = Readonly<{ skillId: string; level: number }>

export type SimulationChange = EquipmentSimulationChange

export type SimulationBody = Readonly<
  {
    equipmentSet?: string
    equipment: SimulationChange[]
    oathSet?: number
    oathBody?: string
    oathUpgrade?: readonly OathUpgradeSelection[]
    oath?: OathCrystalChange[]
    avatarPreset?: NonNullable<AvatarPresetChange>
    buffLevel?: number
    switchingEquipment?: number
    oathSetOption?: string
    platinumLevels?: Readonly<Partial<Record<PlatinumCategory, number>>>
    skillLevels?: readonly SkillLevelChange[]
    skillEvolutions?: readonly SkillUpgradeChange[]
    skillEnhancements?: readonly SkillUpgradeChange[]
  } & Partial<Record<SlotItemCategory, string>> &
    SimulationCatalogChanges
>

/** rows와 oath는 세트를 옮기기 전의 줄과 서약이고, slot, body, crystal은 지금 기준으로 옮긴 것이다. */
export type SimulatorAction =
  | SimulatorCatalogAction
  | Readonly<{
      type: 'equipmentSet'
      rows: readonly SimulatorRow[]
      equipmentSet: SimulatorEquipmentSet
      setItemId: string
    }>
  | Readonly<{ type: 'change'; slot: SimulatorSlot; draft: Partial<SlotDraft> }>
  | Readonly<{ type: 'slotItem'; slotItem: SimulatorSlotItem; id: string | null }>
  | Readonly<{ type: 'avatarPreset'; preset: AvatarPresetChange; resetEmblems?: boolean }>
  | Readonly<{ type: 'buffLevel'; switching: BuffSwitching; level: number }>
  | Readonly<{
      type: 'switchingEquipment' | 'legendarySwitching'
      switching: BuffSwitching
      count: number
    }>
  | Readonly<{ type: 'oathSet'; oath: SimulatorOath; setId: number }>
  | Readonly<{ type: 'oathBody'; body: SimulatorOathBody; id: string }>
  | Readonly<{
      type: 'oathUpgradeUnlock'
      upgrade: SimulatorOathUpgrade
      step: number
      unlocked: boolean
    }>
  | Readonly<{
      type: 'oathUpgradeOption'
      upgrade: SimulatorOathUpgrade
      step: number
      option: string
    }>
  | Readonly<{
      type: 'crystal'
      oath: SimulatorOath
      crystal: SimulatorOathCrystal
      draft: Partial<CrystalDraft>
    }>
  | Readonly<{ type: 'combineCrystals'; oath: SimulatorOath; combination: CrystalCombination }>
  | Readonly<{
      type: 'fillEmptyCrystals'
      oath: SimulatorOath
      choice: NormalCrystal
    }>
  | Readonly<{ type: 'swapPrimeval'; oath: SimulatorOath; from: number; to: number }>
  | Readonly<{ type: 'oathSetOption'; option: string | null }>
  | Readonly<{ type: 'platinumLevel'; category: PlatinumCategory; level: number | null }>
  | Readonly<{ type: 'skillLevels'; skillLevels: Readonly<Record<string, number>> }>
  | Readonly<{ type: 'skillUpgrades'; skillUpgrades: SkillUpgradeChanges }>
  | Readonly<{ type: 'reset' }>

function hasEnchantChoice(slot: SimulatorSlot, enchantId: string): boolean {
  return slot.enchantChoices.some(({ id }) => id === enchantId)
}

function isVariantSlot(slotId: string): slotId is EquipmentVariantSlot {
  return EQUIPMENT_VARIANT_SLOTS.some((variantSlot) => variantSlot === slotId)
}

export function simulatorRole(card: CharacterDetailView['card']): EnchantRole {
  if (card?.role === 'buffer') {
    return 'buffer'
  }

  return 'dealer'
}

type SlotEnchants = Readonly<{
  choices: EnchantChoice[]
  status: EnchantChoicesStatus
}>

/** status가 success일 때만 options가 있다. */
export type SimulatorEnchantOptions = Readonly<{
  status: EnchantChoicesStatus
  options: EnchantOptions | null
}>

function enchantChoicesOf(
  slotId: EnchantGradeSlot,
  role: EnchantRole,
  { status, options }: SimulatorEnchantOptions
): SlotEnchants {
  if (options === null) {
    return { choices: [], status }
  }

  const slot = options.slots.find(
    (candidate) => candidate.slotId === slotId && candidate.role === role
  )

  const tiers = slot?.tiers ?? []
  const choices = tiers.flatMap(({ tier, options }) =>
    options.map((option) => {
      const labels = optionEnchantLabels(option, role)
      const cards = shownCardsOf(option.cards)

      return { id: option.id, tier, options: labels, cards }
    })
  )

  return { choices, status }
}

// API가 골드 가격이 있는 카드를 재화로 사는 카드보다 앞에 둔다.
function shownCardsOf<C extends LabEnchantCard>(cards: readonly C[]): C[] {
  const cheapest = cards[0]!
  const costCard = cards.find(({ cost }) => cost !== null)

  if (costCard === undefined || costCard === cheapest) {
    return [cheapest]
  }

  return [cheapest, costCard]
}

function labelKey(options: readonly EnchantOption[]): string {
  return options
    .map(({ label }) => label)
    .toSorted()
    .join('\n')
}

export function sameEnchantLabels(
  left: readonly EnchantOption[],
  right: readonly EnchantOption[]
): boolean {
  return labelKey(left) === labelKey(right)
}

// 착용 장비 응답에는 카드가 없어, 옵션 표시가 같은 선택지의 카드를 착용한 카드로 본다.
function wornEnchantCardOf(
  enchants: readonly EnchantOption[],
  choices: readonly EnchantChoice[]
): LabEnchantCard | null {
  if (enchants.length === 0) {
    return null
  }

  const choice = choices.find(({ options }) => sameEnchantLabels(options, enchants))

  if (choice === undefined) {
    return null
  }

  return choice.cards[0]!
}

function maxTuneOf(tuneSetPoints: readonly number[]): number {
  return Math.max(0, tuneSetPoints.length - 1)
}

function toVariantChoice(variant: EquipmentVariant): VariantChoice {
  const { itemId, itemName, itemRarity } = variant.item
  const rarity = itemRarityOfGrade(itemRarity)
  const maxTune = maxTuneOf(variant.tuneSetPoints)
  const exalted = variant.kind === EXALTED_KIND

  return {
    id: variant.id,
    itemId,
    name: itemName,
    rarity,
    maxTune,
    exalted,
    variant,
    weapon: null
  }
}

function weaponNameOf({ line, tuned }: WeaponVariant): string {
  if (tuned) {
    return TUNED_WEAPON_NAME
  }

  if (line === null) {
    return UNIQUE_WEAPON_NAME
  }

  return WEAPON_LINE_NAMES[line]
}

function toWeaponChoice(weapon: WeaponVariant): VariantChoice {
  const name = weaponNameOf(weapon)
  const rarity = itemRarityOfGrade(weapon.rarity)

  return {
    id: weapon.id,
    itemId: weapon.item.itemId,
    name,
    rarity,
    maxTune: weapon.maxTuneLevel,
    exalted: false,
    variant: null,
    weapon
  }
}

function isReleaseChoice(choice: VariantChoice | undefined): boolean {
  return choice?.weapon?.line === RELEASE_LINE
}

// API처럼 세트 포인트와 setItemId가 있는 세트만 세트 포인트가 큰 순서로 두고, 같은 포인트면 앞 세트를 앞에 둔다.
function setIdsByPointOf(setItemInfo: readonly SetItem[]): string[] {
  const candidates = setItemInfo.flatMap(({ setItemId, active }) => {
    const point = active?.setPoint?.current

    if (setItemId === null || point == null) {
      return []
    }

    return [{ setItemId, point }]
  })

  return candidates.toSorted((a, b) => b.point - a.point).map(({ setItemId }) => setItemId)
}

/**
 * 낀 아이템 세트의 선택지를 둔다. 세트 밖 장비나 선택 목록에 없는 세트의 장비를 낀 부위는 캐릭터의 주 세트(선택 목록에 있는
 * 세트 가운데 세트 포인트가 가장 큰 세트)의 선택지를 둔다.
 */
function variantChoicesOf(
  item: EquipmentItem,
  slotId: EnchantGradeSlot,
  setIdsByPoint: readonly string[]
): VariantChoice[] {
  if (!isVariantSlot(slotId)) {
    return []
  }

  const setIds = item.setItemId !== null ? [item.setItemId, ...setIdsByPoint] : setIdsByPoint

  return setVariantChoicesOf(slotId, setIds)
}

function setVariantChoicesOf(
  slotId: EquipmentVariantSlot,
  setIds: readonly string[]
): VariantChoice[] {
  const variants = setIds
    .map((setId) => equipmentVariantsOf(setId, slotId))
    .find((found) => found.length > 0)

  if (variants === undefined) {
    return []
  }

  return variants.map(toVariantChoice)
}

function wornVariantIdOf(item: EquipmentItem, variants: readonly VariantChoice[]): string | null {
  const match =
    item.itemId !== null
      ? (findEquipmentVariant(item.itemId) ?? findWeaponVariant(item.itemId))
      : null
  const worn = variants.find(({ id }) => id === match?.variant.id)

  if (worn === undefined) {
    return null
  }

  return worn.id
}

function wornTuneOf(item: EquipmentItem): number {
  const levels = item.tune.flatMap(({ level }) => (level != null ? [level] : []))

  return Math.max(0, ...levels)
}

function potencyOf(item: EquipmentItem): number | null {
  const value = item.potency?.value

  if (value == null) {
    return null
  }

  const potency = Number(String(value).replace(POTENCY_PERCENT_SUFFIX, ''))

  if (!Number.isInteger(potency)) {
    return null
  }

  return potency
}

function wornPotencyOf(
  item: EquipmentItem,
  variants: readonly VariantChoice[],
  wornVariantId: string | null
): number | null {
  const worn = variants.find(({ id }) => id === wornVariantId)

  if (worn?.exalted !== true) {
    return null
  }

  const potency = potencyOf(item)

  if (potency === null) {
    return FULL_POTENCY
  }

  return potency
}

function wornReleaseOf(
  item: EquipmentItem,
  variants: readonly VariantChoice[],
  wornVariantId: string | null
): number | null {
  if (!isReleaseChoice(variants.find(({ id }) => id === wornVariantId))) {
    return null
  }

  const release = item.weaponRelease?.value

  if (release == null) {
    return WEAPON_RELEASE_MAX
  }

  return release
}

function toSimulatorSlot(
  item: EquipmentItem & { slotId: EnchantGradeSlot },
  character: SimulatorDetail['character'],
  role: EnchantRole,
  setIdsByPoint: readonly string[],
  enchantOptions: SimulatorEnchantOptions
): SimulatorSlot {
  const reinforce = item.reinforce ?? 0
  const itemView = toItemView(item)
  const amplified = item.amplificationName != null
  const reinforceLimit = Math.max(REINFORCE_LIMIT, reinforce)
  const reinforceEditable = item.itemAvailableLevel === SIMULATED_ITEM_LEVEL
  const enchants = equippedEnchantLabels(item.enchant, role)
  const { choices, status } = enchantChoicesOf(item.slotId, role, enchantOptions)
  const wornEnchantCard = wornEnchantCardOf(enchants, choices)
  const wornWeaponType = item.slotId === WEAPON_SLOT_ID ? (item.itemTypeDetail ?? null) : null
  const weaponTypes = item.slotId === WEAPON_SLOT_ID ? weaponTypesOf(character, wornWeaponType) : []
  const variants =
    item.slotId === WEAPON_SLOT_ID
      ? weaponTypes.flatMap((weaponType) => weaponType.variants)
      : variantChoicesOf(item, item.slotId, setIdsByPoint)
  const wornVariantId = wornVariantIdOf(item, variants)
  const wornTune = wornTuneOf(item)
  const wornPotency = wornPotencyOf(item, variants, wornVariantId)
  const wornRelease = wornReleaseOf(item, variants, wornVariantId)
  const wornMaxTune = item.slotId === WEAPON_SLOT_ID ? weaponMaxTuneLevelOf(item.itemName ?? '') : 0
  const wornSetPoint = item.tune[0]?.setPoint ?? null

  return {
    ...itemView,
    slotId: item.slotId,
    slotName: item.slotName,
    reinforce,
    amplified,
    reinforceLimit,
    reinforceEditable,
    enchants,
    enchantChoices: choices,
    enchantChoicesStatus: status,
    wornEnchantCard,
    variants,
    wornVariantId,
    wornTune,
    wornPotency,
    wornRelease,
    wornMaxTune,
    wornSetPoint,
    wornSetItemId: item.setItemId,
    empty: false,
    weaponTypes,
    wornWeaponType
  }
}

function jobWeaponTypes(character: SimulatorDetail['character']): readonly string[] {
  const { jobId, jobGrowId } = character

  if (jobId === null || jobGrowId === null) {
    return []
  }

  return jobWeaponTypesOf(jobId, jobGrowId)
}

function weaponTypesOf(
  character: SimulatorDetail['character'],
  wornType: string | null
): WeaponTypeChoice[] {
  const wornTypes = wornType !== null ? [wornType] : []
  const types = [...new Set([...wornTypes, ...jobWeaponTypes(character)])]

  return types
    .map((type) => {
      const variants = weaponVariantsOf(type).map(toWeaponChoice)

      return { type, variants }
    })
    .filter(({ variants }) => variants.length > 0)
}

/** 비어 있는 부위는 무기면 직업이 낄 수 있는 종류의 선택지를, 나머지 11부위면 주 세트의 선택지를 둔다. */
function emptySlot(
  slotId: EnchantGradeSlot,
  character: SimulatorDetail['character'],
  role: EnchantRole,
  setIdsByPoint: readonly string[],
  enchantOptions: SimulatorEnchantOptions
): SimulatorSlot {
  const { choices, status } = enchantChoicesOf(slotId, role, enchantOptions)
  const weaponTypes = slotId === WEAPON_SLOT_ID ? weaponTypesOf(character, null) : []
  const variants = isVariantSlot(slotId)
    ? setVariantChoicesOf(slotId, setIdsByPoint)
    : weaponTypes.flatMap((weaponType) => weaponType.variants)

  return {
    itemId: null,
    itemName: EMPTY_SLOT_NAME,
    rarity: null,
    slotId,
    slotName: EQUIPMENT_SLOT_NAMES[slotId],
    reinforce: 0,
    amplified: false,
    reinforceLimit: REINFORCE_LIMIT,
    reinforceEditable: true,
    enchants: [],
    enchantChoices: choices,
    enchantChoicesStatus: status,
    wornEnchantCard: null,
    variants,
    wornVariantId: null,
    wornTune: 0,
    wornPotency: null,
    wornRelease: null,
    wornMaxTune: 0,
    wornSetPoint: null,
    wornSetItemId: null,
    empty: true,
    weaponTypes,
    wornWeaponType: null
  }
}

function slotItemChoiceOfOption(tier: LabItemTier, option: LabSlotItemOption): SlotItemChoice {
  // API는 엔진에 넘길 아이템을 찾은 카드가 하나 이상인 선택지만 준다.
  const represented = option.cards.find((card) => card.itemId !== null)!
  const name = withoutPlatinumLevel(represented.gameItemName)
  const platinumLevel = platinumLevelOf(represented.gameItemName)
  const rarity = itemRarityOfGrade(represented.itemRarity)
  const cards = shownCardsOf(option.cards)
  if (cards[0]?.unitPrice === null && cards[0].cost === null) {
    for (const card of option.cards) {
      if (card.lastSale && card.lastSale.soldDate > (cards[0].lastSale?.soldDate ?? '')) {
        cards[0] = card
      }
    }
  }

  return { id: option.id, tier, name, platinumLevel, itemId: represented.itemId!, rarity, cards }
}

type SlotItemOptions = Readonly<{
  choices: SlotItemChoice[]
  options: readonly Readonly<{ tier: LabItemTier; option: LabSlotItemOption }>[]
}>

function slotItemOptionsOf(
  category: SlotItemCategory,
  { options }: SimulatorEnchantOptions
): SlotItemOptions {
  const group = options?.slotItems.find((candidate) => candidate.category === category)
  const tiered = (group?.tiers ?? []).flatMap(({ tier, options: tierOptions }) =>
    tierOptions.map((option) => ({ tier, option }))
  )
  const choices = tiered.map(({ tier, option }) => slotItemChoiceOfOption(tier, option))

  return { choices, options: tiered }
}

// 착용 아이템은 실험실 이름 대신 게임 아이템 이름이나 Neople id로 선택지의 카드와 맞춘다.
function wornSlotItemChoiceOf(
  options: SlotItemOptions['options'],
  item: { readonly itemId: string; readonly itemName: string | null }
): string | null {
  const wornName = item.itemName !== null ? withoutPlatinumLevel(item.itemName) : null
  const found = options.find(({ option }) =>
    option.cards.some(
      (card) => card.itemId === item.itemId || withoutPlatinumLevel(card.gameItemName) === wornName
    )
  )

  if (found === undefined) {
    return null
  }

  return found.option.id
}

function slotItemRow(
  category: SlotItemCategory,
  item: WornItem | null | undefined,
  enchantOptions: SimulatorEnchantOptions,
  slotName: string | null = null
): SimulatorRow {
  const slotItemOptions = slotItemOptionsOf(category, enchantOptions)
  const { choices } = slotItemOptions
  const choicesStatus = enchantOptions.status
  const name = slotName ?? SLOT_ITEM_NAMES[category]

  if (item?.itemId == null) {
    const empty = { itemId: null, itemName: EMPTY_SLOT_NAME, rarity: null }
    const slotItem = {
      ...empty,
      category,
      slotName: name,
      platinumLevel: null,
      choices,
      choicesStatus,
      wornChoiceId: null
    }

    return { kind: 'slotItem', slotItem }
  }

  const view = toItemView(item)
  const itemName = view.itemName !== null ? withoutPlatinumLevel(view.itemName) : null
  const platinumLevel = view.itemName !== null ? platinumLevelOf(view.itemName) : null
  const wornChoiceId = wornSlotItemChoiceOf(slotItemOptions.options, {
    itemId: item.itemId,
    itemName: item.itemName
  })
  const slotItem = {
    ...view,
    itemName,
    category,
    slotName: name,
    platinumLevel,
    choices,
    choicesStatus,
    wornChoiceId
  }

  return { kind: 'slotItem', slotItem }
}

/** 장비 세트 줄은 늘 둔다. 주 세트가 세트 목록에 없으면 고른 세트가 없는 줄이다. */
export function toEquipmentSet(
  detail: Pick<CharacterDetailView, 'equipment'>
): SimulatorEquipmentSet {
  const sets = equipmentSets()
  const listed = new Set(sets.map(({ setItemId }) => setItemId))
  const mainSetId = setIdsByPointOf(detail.equipment.setItemInfo).find((setItemId) =>
    listed.has(setItemId)
  )

  if (mainSetId === undefined) {
    return { mainSetId: null, rarity: null, point: null, sets }
  }

  const mainSet = detail.equipment.setItemInfo.find(({ setItemId }) => setItemId === mainSetId)
  const rarity = itemRarityOfGrade(mainSet?.setItemRarityName ?? null)
  const point = mainSet?.active?.setPoint?.current ?? null

  return { mainSetId, rarity, point, sets }
}

// 숨긴 세트도 착용 세트로는 장비 세트 줄에 그대로 보인다.
export function selectableEquipmentSetsOf(
  equipmentSet: SimulatorEquipmentSet
): readonly EquipmentSet[] {
  return equipmentSet.sets.filter(({ setItemId }) => !HIDDEN_EQUIPMENT_SET_IDS.has(setItemId))
}

export function equipmentSetIdOf(
  equipmentSet: SimulatorEquipmentSet,
  changes: SimulatorChanges
): string | null {
  if (changes.equipmentSet === null) {
    return equipmentSet.mainSetId
  }

  return changes.equipmentSet
}

export function equipmentSetNameOf(
  equipmentSet: SimulatorEquipmentSet,
  changes: SimulatorChanges
): string | null {
  const setItemId = equipmentSetIdOf(equipmentSet, changes)
  const current = equipmentSet.sets.find((set) => set.setItemId === setItemId)

  if (current === undefined) {
    return null
  }

  return current.setItemName
}

function slotInSet(slot: SimulatorSlot, setItemId: string): SimulatorSlot {
  const { slotId } = slot

  if (!isVariantSlot(slotId)) {
    return slot
  }

  const variants = equipmentVariantsOf(setItemId, slotId).map(toVariantChoice)

  // 비어 있는 부위는 그 세트에서 등급이 가장 높은 일반 장비로 채운다. API도 같은 장비를 더한다.
  if (slot.empty) {
    const wornVariantId = emptySlotVariantOf(setItemId, slotId)?.id ?? null

    return { ...slot, variants, wornVariantId, wornTune: 0 }
  }

  const worn = variantChoiceOf(slot, slot.wornVariantId)
  const switched = switchEquipmentSet({ [slotId]: worn?.variant ?? null }, setItemId)[slotId]
  const keepsWorn = variants.some(({ id }) => id === slot.wornVariantId)
  const wornVariantId = switched?.id ?? (keepsWorn ? slot.wornVariantId : null)
  const choice = variants.find(({ id }) => id === wornVariantId)
  const wornTune = choice !== undefined ? Math.min(slot.wornTune, choice.maxTune) : slot.wornTune

  return { ...slot, variants, wornVariantId, wornTune }
}

/**
 * 고른 장비 세트로 옮긴 줄이다. 세트를 고르지 않았으면 그대로다. 무기를 뺀 11부위는 그 세트의 같은 등급, 같은 종류가 되고,
 * 유일 장비와 선택지에 없는 착용 아이템은 그대로 둔다.
 */
export function rowsInEquipmentSet(
  rows: readonly SimulatorRow[],
  setItemId: string | null
): readonly SimulatorRow[] {
  if (setItemId === null) {
    return rows
  }

  return rows.map((row) => {
    if (row.kind !== 'equipment') {
      return row
    }

    return { kind: 'equipment', slot: slotInSet(row.slot, setItemId) }
  })
}

/**
 * 장비 12부위와 칭호는 응답 순서대로, 크리쳐와 오라는 캐릭터 상세 장비 탭처럼 장비 뒤에 둔다. 비어 있는 부위도 줄을 두고 아이템을
 * 더할 수 있다.
 */
export function toSimulatorRows(
  detail: SimulatorDetail,
  enchantOptions: SimulatorEnchantOptions
): SimulatorRow[] {
  const role = simulatorRole(detail.card)
  const setIdsByPoint = setIdsByPointOf(detail.equipment.setItemInfo)
  const slotIds = Object.keys(EQUIPMENT_SLOT_NAMES) as (keyof typeof EQUIPMENT_SLOT_NAMES)[]
  const equipment = slotIds.map((slotId): SimulatorRow => {
    const item = detail.equipment.equipment.find((worn) => worn.slotId === slotId)

    if (slotId === TITLE_SLOT_ID) {
      return slotItemRow(
        'title',
        item,
        enchantOptions,
        item?.slotName ?? EQUIPMENT_SLOT_NAMES[slotId]
      )
    }

    if (item === undefined) {
      const slot = emptySlot(slotId, detail.character, role, setIdsByPoint, enchantOptions)

      return { kind: 'equipment', slot }
    }

    const slot = toSimulatorSlot(
      { ...item, slotId },
      detail.character,
      role,
      setIdsByPoint,
      enchantOptions
    )

    return { kind: 'equipment', slot }
  })

  const aura = detail.avatar.find(({ slotId }) => slotId === AURA_SLOT_ID)

  return [
    ...equipment,
    slotItemRow('creature', detail.creature, enchantOptions),
    slotItemRow('aura', aura, enchantOptions)
  ]
}

function originalDraft(slot: SimulatorSlot): SlotDraft {
  return {
    reinforce: slot.reinforce,
    amplified: slot.amplified,
    enchantId: null,
    variantId: slot.wornVariantId,
    tune: slot.wornTune,
    potency: slot.wornPotency,
    release: slot.wornRelease
  }
}

/** 고른 마법부여가 다시 받은 선택지에 없으면 착용한 마법부여로 되돌린다. */
export function draftOf(slot: SimulatorSlot, changes: SimulatorChanges): SlotDraft {
  const changed = changes.equipment[slot.slotId]

  if (changed === undefined) {
    return originalDraft(slot)
  }

  if (changed.enchantId !== null && !hasEnchantChoice(slot, changed.enchantId)) {
    return { ...changed, enchantId: null }
  }

  return changed
}

/** 고른 마법부여의 옵션이다. 고르지 않았거나 선택지에 없는 id면 착용한 마법부여다. */
export function enchantLabelsOf(
  slot: SimulatorSlot,
  enchantId: string | null
): readonly EnchantOption[] {
  const choice = slot.enchantChoices.find(({ id }) => id === enchantId)

  if (choice === undefined) {
    return slot.enchants
  }

  return choice.options
}

export function variantChoiceOf(
  slot: SimulatorSlot,
  variantId: string | null
): VariantChoice | undefined {
  return slot.variants.find(({ id }) => id === variantId)
}

export function hasEquipmentItem(slot: SimulatorSlot, draft: SlotDraft): boolean {
  return !slot.empty || variantChoiceOf(slot, draft.variantId) !== undefined
}

/** 다른 무기 종류에서 고른 무기와 등급, 계열, 조율 완료 여부가 가장 많이 같은 선택지다. 등급이 같은 선택지가 없으면 없다. */
export function closestWeaponOf(
  slot: SimulatorSlot,
  weaponType: WeaponTypeChoice,
  variantId: string | null
): VariantChoice | undefined {
  const current = variantChoiceOf(slot, variantId)?.weapon

  if (current == null) {
    return undefined
  }

  const sameRarity = weaponType.variants.filter(({ weapon }) => weapon?.rarity === current.rarity)
  const sameLine = sameRarity.filter(({ weapon }) => weapon?.line === current.line)
  const sameTuned = sameLine.find(({ weapon }) => weapon?.tuned === current.tuned)

  if (sameTuned !== undefined) {
    return sameTuned
  }

  if (sameLine[0] !== undefined) {
    return sameLine[0]
  }

  return sameRarity[0]
}

/** 흑아 태초 선택지의 변환서 이름이다. 흑아 태초가 아니면 null이다. */
export function blackFangConversionOf(
  slot: SimulatorSlot,
  variantId: string | null
): string | null {
  const chosen = variantChoiceOf(slot, variantId)?.variant

  if (chosen?.kind !== BLACK_FANG_KIND) {
    return null
  }

  const setItemId = findEquipmentVariant(chosen.id)?.setItemId

  if (setItemId == null) {
    return null
  }

  return blackFangConversionNameOf(setItemId)
}

function isOriginal(slot: SimulatorSlot, draft: SlotDraft): boolean {
  const original = originalDraft(slot)

  return (
    draft.reinforce === original.reinforce &&
    draft.amplified === original.amplified &&
    draft.enchantId === original.enchantId &&
    draft.variantId === original.variantId &&
    draft.tune === original.tune &&
    draft.potency === original.potency &&
    draft.release === original.release
  )
}

function isInRange(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= max
}

/** 그 상태의 조율 상한이다. 0이면 조율할 수 없다. */
export function tuneLimitOf(slot: SimulatorSlot, variantId: string | null): number {
  const choice = variantChoiceOf(slot, variantId)

  if (choice === undefined) {
    return slot.wornMaxTune
  }

  return choice.maxTune
}

export function weaponTypeOf(
  weaponTypes: readonly WeaponTypeChoice[],
  variantId: string | null
): WeaponTypeChoice | undefined {
  return weaponTypes.find(({ variants }) => variants.some(({ id }) => id === variantId))
}

export function legacyTuneChoices(slot: SimulatorSlot, variantId: string | null) {
  const type = weaponTypeOf(slot.weaponTypes, variantId)
  const current = type?.variants.find(({ id }) => id === variantId)
  if (current?.weapon?.line !== '기본' || current.rarity !== 'primordial') {
    return null
  }

  const legacy = type?.variants.find(
    ({ weapon, rarity }) => weapon?.line === '기본' && rarity === 'primordial' && !weapon.tuned
  )
  const completed = type?.variants.find(({ weapon }) => weapon?.line === '기본' && weapon.tuned)
  if (legacy === undefined || completed === undefined) {
    return null
  }

  return { legacy, completed }
}

export function tuneStagePatch(
  slot: SimulatorSlot,
  draft: SlotDraft,
  stage: WeaponTuneStage
): Partial<SlotDraft> {
  const choices = legacyTuneChoices(slot, draft.variantId)
  if (choices === null) {
    if (stage === 'complete') {
      return {}
    }

    return { tune: stage }
  }

  if (stage === 'complete') {
    return { variantId: choices.completed.id, tune: 0, release: null }
  }

  return { variantId: choices.legacy.id, tune: stage }
}

function isTuneAllowed(slot: SimulatorSlot, draft: SlotDraft): boolean {
  return (
    (draft.variantId === slot.wornVariantId && draft.tune === slot.wornTune) ||
    isInRange(draft.tune, tuneLimitOf(slot, draft.variantId))
  )
}

function isPotencyAllowed(slot: SimulatorSlot, draft: SlotDraft): boolean {
  const choice = variantChoiceOf(slot, draft.variantId)

  if (choice?.exalted !== true) {
    return draft.potency === null
  }

  return draft.potency !== null && isInRange(draft.potency, FULL_POTENCY)
}

function isReleaseAllowed(slot: SimulatorSlot, draft: SlotDraft): boolean {
  if (!isReleaseChoice(variantChoiceOf(slot, draft.variantId))) {
    return draft.release === null
  }

  return draft.release !== null && isInRange(draft.release, WEAPON_RELEASE_MAX)
}

function isAllowed(slot: SimulatorSlot, current: SlotDraft, next: SlotDraft): boolean {
  const changesReinforce =
    next.reinforce !== current.reinforce || next.amplified !== current.amplified

  if (changesReinforce && !slot.reinforceEditable) {
    return false
  }

  const bare = next.reinforce === 0 && !next.amplified && next.enchantId === null

  // 빈 부위는 아이템을 고른 뒤에만 강화, 증폭, 마법부여를 싣는다.
  if (slot.empty && !bare && variantChoiceOf(slot, next.variantId) === undefined) {
    return false
  }

  if (!isInRange(next.reinforce, slot.reinforceLimit)) {
    return false
  }

  const changesEnchant = next.enchantId !== current.enchantId

  if (changesEnchant && next.enchantId !== null && !hasEnchantChoice(slot, next.enchantId)) {
    return false
  }

  const knownVariant =
    next.variantId === slot.wornVariantId || variantChoiceOf(slot, next.variantId) !== undefined

  return (
    knownVariant &&
    isTuneAllowed(slot, next) &&
    isPotencyAllowed(slot, next) &&
    isReleaseAllowed(slot, next)
  )
}

/**
 * 아이템을 바꾸면 조율은 바꾼 아이템의 최대 단계까지 유지하고, 유일 장비의 정밀도는 착용한 값이나 100에서 시작한다. 해방 계열
 * 무기의 해방 수치는 착용 무기로 돌아오면 착용한 값, 다른 무기면 100에서 시작한다. 선택지에 없는 착용 아이템으로 되돌리면 착용한 조율로 둔다.
 */
function switchVariant(
  slot: SimulatorSlot,
  current: SlotDraft,
  variantId: string | null
): SlotDraft {
  if (variantId === current.variantId) {
    return current
  }

  const choice = variantChoiceOf(slot, variantId)

  // 빈 부위를 비어 있음으로 되돌리면 그 장비에 실은 강화, 증폭, 마법부여도 뺀다.
  if (choice === undefined && slot.empty) {
    return { ...originalDraft(slot), variantId }
  }

  if (choice === undefined) {
    return { ...current, variantId, tune: slot.wornTune, potency: null, release: null }
  }

  const tune = Math.min(current.tune, choice.maxTune)
  const potency = choice.exalted ? (slot.wornPotency ?? FULL_POTENCY) : null
  const wornRelease = variantId === slot.wornVariantId ? slot.wornRelease : null
  const release = isReleaseChoice(choice) ? (wornRelease ?? WEAPON_RELEASE_MAX) : null

  return { ...current, variantId, tune, potency, release }
}

// 마법부여 목록을 받기 전이나 받지 못했을 때 다른 값을 바꿔도 주소에서 복원한 마법부여를 지우지 않는다.
function storedDraftOf(slot: SimulatorSlot, changes: SimulatorChanges): SlotDraft {
  if (slot.enchantChoicesStatus === 'success') {
    return draftOf(slot, changes)
  }

  const stored = changes.equipment[slot.slotId]

  if (stored === undefined) {
    return originalDraft(slot)
  }

  return stored
}

function changeSlot(
  changes: SimulatorChanges,
  slot: SimulatorSlot,
  draft: Partial<SlotDraft>
): SimulatorChanges {
  const current = storedDraftOf(slot, changes)
  const { variantId, ...values } = draft
  const switched = variantId !== undefined ? switchVariant(slot, current, variantId) : current
  const next = { ...switched, ...values }

  if (!isAllowed(slot, current, next)) {
    return changes
  }

  const { [slot.slotId]: _previous, ...others } = changes.equipment

  if (isOriginal(slot, next)) {
    return { ...changes, equipment: others }
  }

  return { ...changes, equipment: { ...others, [slot.slotId]: next } }
}

/** 고른 id가 받은 선택지에 없으면(공유 주소를 연 뒤 목록이 바뀌었거나 아직 받는 중) 착용한 아이템을 그대로 둔 것으로 본다. */
export function slotItemChoiceOf(
  slotItem: SimulatorSlotItem,
  changes: SimulatorChanges
): string | null {
  const chosen = changes.slotItems[slotItem.category]

  if (chosen === undefined || !slotItem.choices.some(({ id }) => id === chosen)) {
    return null
  }

  return chosen
}

function changeSlotItem(
  changes: SimulatorChanges,
  slotItem: SimulatorSlotItem,
  id: string | null
): SimulatorChanges {
  const { [slotItem.category]: _previous, ...others } = changes.slotItems

  if (id === null || id === slotItem.wornChoiceId) {
    return { ...changes, slotItems: others }
  }

  if (!slotItem.choices.some((choice) => choice.id === id)) {
    return changes
  }

  return { ...changes, slotItems: { ...others, [slotItem.category]: id } }
}

/**
 * 장비 세트를 바꾸면 지금 보이는 부위마다의 아이템을 새 세트의 같은 등급, 같은 종류로 옮기고, 강화, 증폭, 마법부여와 조율은
 * 새 아이템의 최대 단계까지 유지한다. 유일 장비와 선택지에 없는 착용 아이템은 그대로 둔다. 그 세트를 골라도 바뀌는 부위가
 * 없으면(세트에 속한 부위가 모두 이미 그 세트) 세트를 고르지 않은 것으로 둔다.
 */
function changeEquipmentSet(
  changes: SimulatorChanges,
  rows: readonly SimulatorRow[],
  equipmentSet: SimulatorEquipmentSet,
  setItemId: string
): SimulatorChanges {
  if (!selectableEquipmentSetsOf(equipmentSet).some((set) => set.setItemId === setItemId)) {
    return changes
  }

  const current = rowsInEquipmentSet(rows, changes.equipmentSet)
  const chosen = movesSlots(rows, setItemId) ? setItemId : null
  const next = rowsInEquipmentSet(rows, chosen)
  const equipment = Object.fromEntries(
    next.flatMap((row, index): [EnchantGradeSlot, SlotDraft][] => {
      const currentRow = current[index]

      if (row.kind !== 'equipment' || currentRow?.kind !== 'equipment') {
        return []
      }

      const { slot } = row
      const moved = movedDraftOf(
        storedDraftOf(currentRow.slot, changes),
        currentRow.slot,
        slot,
        setItemId
      )

      if (isOriginal(slot, moved)) {
        return []
      }

      return [[slot.slotId, moved]]
    })
  )

  const keepsSet = setItemId === equipmentSetIdOf(equipmentSet, changes)
  const oathSetOption = keepsSet ? changes.oathSetOption : null

  return { ...changes, equipmentSet: chosen, equipment, oathSetOption }
}

function movesSlots(rows: readonly SimulatorRow[], setItemId: string): boolean {
  const moved = rowsInEquipmentSet(rows, setItemId)

  return rows.some((row, index) => {
    const movedRow = moved[index]

    if (row.kind !== 'equipment' || movedRow?.kind !== 'equipment') {
      return false
    }

    const sameChoices =
      row.slot.variants.length === movedRow.slot.variants.length &&
      row.slot.variants.every(({ id }, position) => movedRow.slot.variants[position]?.id === id)

    return !sameChoices || row.slot.wornVariantId !== movedRow.slot.wornVariantId
  })
}

function movedDraftOf(
  draft: SlotDraft,
  current: SimulatorSlot,
  next: SimulatorSlot,
  setItemId: string
): SlotDraft {
  const { slotId } = next

  if (!isVariantSlot(slotId)) {
    return draft
  }

  const chosen = variantChoiceOf(current, draft.variantId)

  if (chosen === undefined && next.empty) {
    return { ...draft, variantId: next.wornVariantId, tune: next.wornTune }
  }

  // 선택지 밖 착용 아이템은 옮길 짝이 없어 세트를 바꿔도 조율까지 그대로 둔다.
  if (chosen === undefined) {
    return draft
  }

  const switched = switchEquipmentSet({ [slotId]: chosen.variant }, setItemId)[slotId]
  const keeps = next.variants.some(({ id }) => id === draft.variantId)
  const variantId = switched?.id ?? (keeps ? draft.variantId : next.wornVariantId)
  const choice = variantChoiceOf(next, variantId)
  const tune = Math.min(draft.tune, tuneLimitOf(next, variantId))
  const potency = choice?.exalted === true ? (draft.potency ?? FULL_POTENCY) : null

  return { ...draft, variantId, tune, potency }
}

function sameSkillLevels(
  left: SimulatorChanges['skillLevels'],
  right: SimulatorChanges['skillLevels']
): boolean {
  const keys = Object.keys(left)

  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key])
}

export function simulatorReducer(
  changes: SimulatorChanges,
  action: SimulatorAction
): SimulatorChanges {
  switch (action.type) {
    case 'equipmentSet':
      return changeEquipmentSet(changes, action.rows, action.equipmentSet, action.setItemId)
    case 'change':
      return changeSlot(changes, action.slot, action.draft)
    case 'slotItem':
      return changeSlotItem(changes, action.slotItem, action.id)
    case 'avatarPreset': {
      if (action.resetEmblems) {
        const { avatarEmblems: _previous, buffPlatinum: _previousBuff, ...rest } = changes

        return { ...rest, avatarPreset: action.preset }
      }

      return { ...changes, avatarPreset: action.preset }
    }
    case 'buffLevel': {
      const buffLevel = changeBuffLevel(action.switching, changes.buffLevel, action.level)

      return { ...changes, buffLevel }
    }
    case 'avatarEmblem':
    case 'emblemColor':
    case 'buffPlatinum':
    case 'artifact': {
      const { avatarEmblems, buffPlatinum, artifacts, ...rest } = changes
      const next = editSimulatorCatalog({ avatarEmblems, buffPlatinum, artifacts }, action)

      return { ...rest, ...catalogRequestOf({ avatarEmblems, buffPlatinum, artifacts, ...next }) }
    }
    case 'switchingEquipment':
    case 'legendarySwitching': {
      const { switchingEquipment, legendarySwitching } = switchingChangesAfter(
        action.switching,
        changes,
        action.type === 'switchingEquipment' ? 'unique' : 'legendary',
        action.count
      )
      const { legendarySwitching: _previous, ...rest } = changes

      return { ...rest, switchingEquipment, ...catalogRequestOf({ legendarySwitching }) }
    }
    case 'oathSet': {
      const oath = changeOathSet(changes.oath, action.oath, action.setId)
      const currentSetId = changes.oath.set ?? action.oath.setId
      const oathSetOption = action.setId === currentSetId ? changes.oathSetOption : null

      return { ...changes, oath, oathSetOption }
    }
    case 'oathBody': {
      const oath = changeOathBody(changes.oath, action.body, action.id)

      return { ...changes, oath }
    }
    case 'oathUpgradeUnlock': {
      const upgrade = changeUpgradeUnlock(
        action.upgrade,
        changes.oath.upgrade,
        action.step,
        action.unlocked
      )

      return { ...changes, oath: { ...changes.oath, upgrade } }
    }
    case 'oathUpgradeOption': {
      const upgrade = changeUpgradeOption(
        action.upgrade,
        changes.oath.upgrade,
        action.step,
        action.option
      )

      return { ...changes, oath: { ...changes.oath, upgrade } }
    }
    case 'crystal': {
      const oath = changeCrystal(changes.oath, action.oath, action.crystal, action.draft)

      return { ...changes, oath }
    }
    case 'combineCrystals':
      return { ...changes, oath: combineCrystals(changes.oath, action.oath, action.combination) }
    case 'fillEmptyCrystals':
      return { ...changes, oath: fillEmptyCrystals(changes.oath, action.oath, action.choice) }
    case 'swapPrimeval':
      return {
        ...changes,
        oath: swapPrimevalCrystal(changes.oath, action.oath, action.from, action.to)
      }
    case 'oathSetOption':
      return { ...changes, oathSetOption: action.option }
    case 'platinumLevel': {
      if (changes.platinumLevels[action.category] === action.level) {
        return changes
      }

      const platinumLevels = { ...changes.platinumLevels, [action.category]: action.level }

      return { ...changes, platinumLevels }
    }
    case 'skillLevels':
      if (sameSkillLevels(changes.skillLevels, action.skillLevels)) {
        return changes
      }

      return { ...changes, skillLevels: action.skillLevels }
    case 'skillUpgrades':
      return { ...changes, skillUpgrades: action.skillUpgrades }
    case 'reset':
      return NO_CHANGES
  }
}

export function selectedWeaponItem(choice: VariantChoice | undefined, draft: SlotDraft) {
  if (!choice?.weapon) {
    return null
  }

  return toItemView(weaponItemOf(choice.weapon, draft.release ?? WEAPON_RELEASE_MAX))
}

function weaponItemViewOf(
  rows: readonly SimulatorRow[],
  changes: SimulatorChanges,
  weaponName: 'line' | 'item'
) {
  return rows.flatMap((row): [EnchantGradeSlot, ItemView][] => {
    if (row.kind !== 'equipment') {
      return []
    }

    const draft = draftOf(row.slot, changes)
    const choice = variantChoiceOf(row.slot, draft.variantId)

    const view = selectedWeaponItem(choice, draft)
    if (!view || !choice) {
      return []
    }

    return [[row.slot.slotId, weaponName === 'line' ? { ...view, itemName: choice.name } : view]]
  })
}

/**
 * 선택한 아이템이 실제로 어떤 아이템이 되는지 부위별로 돌려준다. 방어구 5부위가 모두 축성이면 세트 공용 이름 아이템이 되고,
 * 해방 계열 무기는 해방 수치가 100 미만이면 "억압 - " 아이템이 된다. 스킬 퍼쿨에서는 무기 계열 이름을 쓴다. 선택지에 없는
 * 착용 아이템을 그대로 둔 부위는 넣지 않는다.
 */
export function resolvedItemsOf(
  rows: readonly SimulatorRow[],
  changes: SimulatorChanges,
  weaponName: 'line' | 'item' = 'line'
): Readonly<Partial<Record<EnchantGradeSlot, ItemView>>> {
  const selection = Object.fromEntries(
    rows.flatMap((row): [EquipmentVariantSlot, EquipmentVariant][] => {
      if (row.kind !== 'equipment' || !isVariantSlot(row.slot.slotId)) {
        return []
      }

      const variant = variantChoiceOf(row.slot, draftOf(row.slot, changes).variantId)?.variant

      if (variant == null) {
        return []
      }

      return [[row.slot.slotId, variant]]
    })
  )

  const items = resolveEquipmentItems(selection)

  return Object.fromEntries([
    ...Object.entries(items).map(([slotId, item]) => [slotId, toItemView(item)]),
    ...weaponItemViewOf(rows, changes, weaponName)
  ])
}

function toSimulationChange(slot: SimulatorSlot, draft: SlotDraft): SimulationChange {
  const variantId = draft.variantId === slot.wornVariantId ? null : draft.variantId
  const keepsItem = variantId === null
  // API는 조율할 수 없는 무기의 조율을 0단계라도 거절하므로, 그런 무기로 바꾸면 조율을 싣지 않는다.
  const untunableWeapon = slot.slotId === WEAPON_SLOT_ID && tuneLimitOf(slot, draft.variantId) === 0
  const tune = (keepsItem && draft.tune === slot.wornTune) || untunableWeapon ? null : draft.tune
  const potency = keepsItem && draft.potency === slot.wornPotency ? null : draft.potency
  const release = keepsItem && draft.release === slot.wornRelease ? null : draft.release

  return {
    slotId: slot.slotId,
    reinforce: draft.reinforce,
    amplified: draft.amplified,
    enchantId: draft.enchantId,
    variantId,
    tune,
    potency,
    release
  }
}

/**
 * 바꾼 것만 화면의 순서대로 넣어, 같은 변경은 늘 같은 요청이 된다. 장비를 바꾸지 않았어도 equipment는 빈 배열로 보낸다.
 * rows와 oath는 고른 세트로 옮긴 줄과 서약이다. 세트 전환과 5축성 변환으로 바뀌는 다른 부위와 결정은 서버가 계산하므로,
 * 세트만 고르면 세트만 넣고 따로 바꾼 부위와 결정만 넣는다.
 */
export function simulationBody(
  rows: readonly SimulatorRow[],
  oath: SimulatorOath | null,
  changes: SimulatorChanges,
  catalogChanges = catalogRequestOf(changes)
): SimulationBody {
  const equipment = rows.flatMap((row) => {
    if (row.kind !== 'equipment') {
      return []
    }

    if (changes.equipment[row.slot.slotId] === undefined) {
      return []
    }

    return [toSimulationChange(row.slot, draftOf(row.slot, changes))]
  })
  const slotItems = Object.fromEntries(
    rows.flatMap((row) => {
      if (row.kind !== 'slotItem') {
        return []
      }

      const chosen = slotItemChoiceOf(row.slotItem, changes)

      if (chosen === null || chosen === row.slotItem.wornChoiceId) {
        return []
      }

      return [[row.slotItem.category, chosen]]
    })
  )
  // 서약이 없는 캐릭터는 본체를 고르기 전까지 서약 세트만 골라도 더할 서약이 없어 보내지 않는다.
  const oathChanges =
    oath?.body?.empty === true && changes.oath.body === null ? NO_OATH_CHANGES : changes.oath
  const crystals = oathCrystalChanges(oath, oathChanges)
  const equipmentSet = changes.equipmentSet !== null ? { equipmentSet: changes.equipmentSet } : {}
  const oathSet = oathChanges.set !== null ? { oathSet: oathChanges.set } : {}
  const oathBody = oathChanges.body !== null ? { oathBody: oathChanges.body } : {}
  const oathUpgrade = oathChanges.upgrade !== null ? { oathUpgrade: oathChanges.upgrade } : {}
  const crystalChanges = crystals.length > 0 ? { oath: crystals } : {}
  const avatarPreset = changes.avatarPreset !== null ? { avatarPreset: changes.avatarPreset } : {}
  const buffLevel = changes.buffLevel !== null ? { buffLevel: changes.buffLevel } : {}
  const switchingEquipment =
    changes.switchingEquipment !== null ? { switchingEquipment: changes.switchingEquipment } : {}

  return {
    ...equipmentSet,
    equipment,
    ...slotItems,
    ...avatarPreset,
    ...buffLevel,
    ...switchingEquipment,
    ...catalogChanges,
    ...oathSet,
    ...oathBody,
    ...oathUpgrade,
    ...crystalChanges
  }
}

export function isWornEquipment(body: SimulationBody): boolean {
  return body.equipment.length === 0 && Object.keys(body).length === 1
}

export function hasChanges(
  changes: SimulatorChanges,
  catalogChanges = catalogRequestOf(changes)
): boolean {
  const changedEquipment = Object.keys(changes.equipment).length > 0
  const changedSlotItems = Object.keys(changes.slotItems).length > 0
  const changedSet = changes.equipmentSet !== null
  const changedAvatar = changes.avatarPreset !== null
  const changedBuffLevel = changes.buffLevel !== null
  const changedSwitchingEquipment = changes.switchingEquipment !== null
  const changedOathSetOption = changes.oathSetOption !== null
  const changedPlatinumLevels = Object.values(changes.platinumLevels).some(
    (level) => level !== null
  )
  const changedSkillLevels = Object.keys(changes.skillLevels).length > 0
  const changedSkillUpgrades = hasSkillUpgradeChanges(changes.skillUpgrades)

  return (
    changedSet ||
    changedEquipment ||
    changedSlotItems ||
    changedAvatar ||
    changedBuffLevel ||
    changedSwitchingEquipment ||
    Object.keys(catalogChanges).length > 0 ||
    hasOathChanges(changes.oath) ||
    changedOathSetOption ||
    changedPlatinumLevels ||
    changedSkillLevels ||
    changedSkillUpgrades
  )
}
