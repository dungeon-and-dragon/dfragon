import { oathUpgradeSteps } from '@dfragon/lib/equipment-variants'
import type { ItemRarity } from './character-detail-display'
import type { CharacterDetailView } from '#entities/character/model/character-detail-view'
import { type ItemView, itemRarityOfGrade, toItemView, tuneNumeral } from './character-item'
import { type OathUpgradeChoice, oathUpgradeChoiceOf } from './oath-upgrade-choice'

type Oath = NonNullable<CharacterDetailView['oath']>
type OathUpgrade = NonNullable<NonNullable<Oath['info']>['oathUpgrade']>

const UPGRADE_TITLE_PATTERN = /<([^>]+)>/
const UPGRADE_STEP_PREFIX = /^<[^>]+>\s*-\s*/
// 서약 결정 칸은 slotNo 0~10이다.
const CRYSTAL_SLOTS = 11
export type OathCrystal = ItemView &
  Readonly<{ slot: number | null; tune: string | null; setPoint: number | null }>

export type OathSet = Readonly<{
  name: string | null
  optionName: string | null
  rarityName: string | null
  rarity: ItemRarity | null
  point: number | null
}>

export type OathUpgradeStep = Readonly<{ name: string; choice: OathUpgradeChoice | null }>
export type OathUpgradeView = Readonly<{
  title: string | null
  steps: OathUpgradeStep[]
  status: OathUpgrade['status']
}>

export type OathView = Readonly<{
  info: ItemView | null
  set: OathSet | null
  crystals: OathCrystal[]
  emptyCrystalSlots: number
  upgrade: OathUpgradeView | null
}>

function stepChoiceOf(upgrade: OathUpgrade | null, stepName: string): OathUpgradeChoice | null {
  const optionName = upgrade?.options.find((option) => option.stepName === stepName)?.optionName

  if (optionName == null) {
    return null
  }

  return oathUpgradeChoiceOf(optionName)
}

// 단계 이름은 "<묵언의 진의> - 첫 번째 진의" 모양이라, 꺾쇠 안 글자를 제목으로, 그 뒤를 단계 이름으로 쓴다.
function toUpgradeView(upgrade: OathUpgrade | null): OathUpgradeView {
  const libSteps = oathUpgradeSteps()
  const steps = libSteps.map(({ name }) => {
    const stepName = name.replace(UPGRADE_STEP_PREFIX, '')
    const choice = stepChoiceOf(upgrade, name)

    return { name: stepName, choice }
  })
  const title = libSteps[0]?.name.match(UPGRADE_TITLE_PATTERN)?.[1] ?? null
  const status = upgrade?.status ?? []

  return { title, steps, status }
}

function toInfoView(info: Oath['info']): OathView['info'] {
  if (info == null) {
    return null
  }

  return toItemView(info)
}

function toSetView(setInfo: Oath['setInfo']): OathSet | null {
  if (setInfo == null) {
    return null
  }

  const point = setInfo.active?.setPoint?.current ?? null

  return {
    name: setInfo.setName,
    optionName: setInfo.setOptionName,
    rarityName: setInfo.setRarityName,
    rarity: itemRarityOfGrade(setInfo.setRarityName),
    point
  }
}

function toCrystalView(crystal: Oath['crystal'][number]): OathCrystal {
  const slot = crystal.slotNo != null ? crystal.slotNo + 1 : null
  const setPoint = crystal.tune?.setPoint ?? null

  return {
    ...toItemView(crystal),
    slot,
    tune: tuneNumeral(crystal.tune?.level ?? null),
    setPoint
  }
}

function bySetPointThenSlot(a: OathCrystal, b: OathCrystal): number {
  const bPoint = b.setPoint ?? Number.NEGATIVE_INFINITY
  const aPoint = a.setPoint ?? Number.NEGATIVE_INFINITY
  if (aPoint !== bPoint) {
    return bPoint - aPoint
  }

  const aSlot = a.slot ?? Number.POSITIVE_INFINITY
  const bSlot = b.slot ?? Number.POSITIVE_INFINITY

  return aSlot - bSlot
}

export function toOathView(oath: Oath): OathView {
  const emptyCrystalSlots = Math.max(CRYSTAL_SLOTS - oath.crystal.length, 0)
  const upgrade = oath.info != null ? toUpgradeView(oath.info.oathUpgrade ?? null) : null

  return {
    info: toInfoView(oath.info),
    set: toSetView(oath.setInfo),
    crystals: oath.crystal.map(toCrystalView).sort(bySetPointThenSlot),
    emptyCrystalSlots,
    upgrade
  }
}
