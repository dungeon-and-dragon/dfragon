import {
  findOathCrystal,
  findOathVariant,
  inferOathSetId,
  moveOathCrystalToSet,
  type OathCrystalVariant,
  type OathSet,
  type OathVariant,
  oathCrystalVariantsOf,
  oathSets,
  oathVariantOf,
  oathVariantsOf,
  PRIMEVAL_OATH_CRYSTAL_LIMIT
} from '@dfragon/lib/equipment-variants'
import {
  type CharacterDetailView,
  type ItemView,
  itemRarityOfGrade,
  toItemView
} from '#entities/character'
import { EMPTY_SLOT_NAME } from './empty-slot'
import {
  type OathUpgradeChanges,
  type SimulatorOathUpgrade,
  toSimulatorOathUpgrade
} from './simulator-oath-upgrade'

type Oath = NonNullable<CharacterDetailView['oath']>
type OathCrystalItem = Oath['crystal'][number]

/** grade는 lib의 등급 이름이다. maxTune이 0이면 조율할 수 없는 결정이고, 서약 본체는 늘 0이다. */
export type OathChoice = Readonly<{
  id: string
  itemId: string
  name: string
  rarity: ItemView['rarity']
  grade: string
  maxTune: number
}>

/**
 * wornVariantId는 지금 기준의 본체 선택지 id다. 서약 세트를 바꾸면 그 세트의 같은 등급이 되고, null이면 선택지에 없는 본체다.
 * setBound가 false면 세트에 속하지 않는 본체라 서약 세트를 바꿔도 그대로다. empty면 서약이 없는 캐릭터의 본체 줄이다.
 */
export type SimulatorOathBody = ItemView &
  Readonly<{
    choices: readonly OathChoice[]
    wornVariantId: string | null
    setBound: boolean
    empty: boolean
  }>

/**
 * wornVariantId, wornTune은 지금 기준의 결정과 조율이다. 서약 세트를 바꾸면 광휘 결정은 그 세트의 같은 등급이 된다.
 * wornVariantId가 null이면 광휘 결정이 아닌 착용 결정이고, 그때 조율 상한은 wornMaxTune이다.
 */
export type SimulatorOathCrystal = ItemView &
  Readonly<{
    slotNo: number
    choices: readonly OathChoice[]
    wornVariantId: string | null
    wornTune: number
    wornMaxTune: number
    empty: boolean
  }>

/**
 * setId는 응답에 서약 세트가 없으면 inferOathSetId로 찾은 세트다. null이면 선택 목록에 없거나 찾을 수 없는 서약 세트라
 * 세트를 고르기 전에는 결정 선택지가 없다. rarity, point, option은 상세 응답이 준 서약 세트의 등급, 세트 포인트와
 * 착용한 선택지다.
 */
export type SimulatorOath = Readonly<{
  setId: number | null
  rarity: ItemView['rarity']
  point: number | null
  option: string | null
  sets: readonly OathSet[]
  body: SimulatorOathBody | null
  upgrade: SimulatorOathUpgrade | null
  crystals: readonly SimulatorOathCrystal[]
}>

export type CrystalDraft = Readonly<{ variantId: string | null; tune: number }>

/** 고른 서약 세트, 고른 본체 선택지 id와 slotNo별로 바꾼 결정만 담는다. */
export type OathChanges = Readonly<{
  set: number | null
  body: string | null
  crystals: Readonly<Record<number, CrystalDraft>>
  upgrade: OathUpgradeChanges
}>

export const NO_OATH_CHANGES: OathChanges = { set: null, body: null, crystals: {}, upgrade: null }

const PRIMEVAL: ItemView['rarity'] = 'primordial'

/** `variantId`, `tune`이 null이면 착용 결정의 값을 그대로 둔다. */
export type OathCrystalChange = Readonly<{
  slotNo: number
  tune: number | null
  variantId: string | null
}>

function maxTuneOf(tuneSetPoints: readonly number[]): number {
  return Math.max(0, tuneSetPoints.length - 1)
}

function toOathChoice(variant: OathVariant | OathCrystalVariant): OathChoice {
  const { itemId, itemName, itemRarity } = variant.item
  const maxTune = 'tuneSetPoints' in variant ? maxTuneOf(variant.tuneSetPoints) : 0

  return {
    id: variant.id,
    itemId,
    name: itemName,
    rarity: itemRarityOfGrade(itemRarity),
    grade: variant.rarity,
    maxTune
  }
}

function bodyChoicesOf(setId: number | null, wornSetId: number | null): OathChoice[] {
  const variants =
    setId !== null ? [...oathVariantsOf(setId), ...oathVariantsOf(null)] : oathVariantsOf(wornSetId)

  return variants.map(toOathChoice)
}

function isSetBoundChoice(choice: OathChoice): boolean {
  return findOathVariant(choice.itemId)?.setId != null
}

function toOathBody(info: Oath['info'], setId: number | null): SimulatorOathBody | null {
  if (info?.itemId == null) {
    return null
  }

  const match = findOathVariant(info.itemId)
  const itemView = toItemView(info)

  if (match === null) {
    return { ...itemView, choices: [], wornVariantId: null, setBound: false, empty: false }
  }

  const choices = bodyChoicesOf(setId, match.setId)
  const setBound = match.setId !== null

  return { ...itemView, choices, wornVariantId: match.variant.id, setBound, empty: false }
}

function toOathCrystal(crystal: OathCrystalItem, wornSetId: number | null): SimulatorOathCrystal[] {
  if (crystal.slotNo === null) {
    return []
  }

  const choices = wornSetId !== null ? oathCrystalVariantsOf(wornSetId).map(toOathChoice) : []
  const known = crystal.itemName !== null ? findOathCrystal(crystal.itemName) : null
  const wornMaxTune = known !== null ? maxTuneOf(known.tuneSetPoints) : 0
  const listed = choices.find(({ id }) => id === crystal.itemId)
  const wornVariantId = listed?.id ?? null
  const wornTune = crystal.tune?.level ?? 0
  const itemView = toItemView(crystal)

  return [
    {
      ...itemView,
      slotNo: crystal.slotNo,
      choices,
      wornVariantId,
      wornTune,
      wornMaxTune,
      empty: false
    }
  ]
}

// 서약 결정 칸은 slotNo 0~10이다.
const CRYSTAL_SLOTS = 11
const EMPTY_ITEM: ItemView = { itemId: null, itemName: EMPTY_SLOT_NAME, rarity: null }

function emptyCrystal(slotNo: number, setId: number | null): SimulatorOathCrystal {
  const choices = setId !== null ? oathCrystalVariantsOf(setId).map(toOathChoice) : []

  return {
    ...EMPTY_ITEM,
    slotNo,
    choices,
    wornVariantId: null,
    wornTune: 0,
    wornMaxTune: 0,
    empty: true
  }
}

function emptyBody(): SimulatorOathBody {
  const setIds: (number | null)[] = [...oathSets().map(({ setId }) => setId), null]
  const choices = setIds.flatMap((setId) => oathVariantsOf(setId).map(toOathChoice))

  return { ...EMPTY_ITEM, choices, wornVariantId: null, setBound: false, empty: true }
}

function withEmptyCrystals(
  crystals: readonly SimulatorOathCrystal[],
  setId: number | null
): SimulatorOathCrystal[] {
  const slotNos = Array.from({ length: CRYSTAL_SLOTS }, (_, slotNo) => slotNo)

  return slotNos.map((slotNo) => {
    const worn = crystals.find((crystal) => crystal.slotNo === slotNo)

    if (worn !== undefined) {
      return worn
    }

    return emptyCrystal(slotNo, setId)
  })
}

function listedSetId(setId: number | null | undefined): number | null {
  const listed = oathSets().find((oathSet) => oathSet.setId === setId)

  if (listed === undefined) {
    return null
  }

  return listed.setId
}

// 응답에 서약 세트가 없는 캐릭터도 게임에서는 세트 포인트 합이 가장 큰 세트의 효과가 적용된다.
function wornSetIdOf(oath: Oath): number | null {
  const setId = oath.setInfo?.setId

  if (setId != null) {
    return listedSetId(setId)
  }

  const bodyItemId = oath.info?.itemId ?? null
  const crystals = oath.crystal.map((crystal) => {
    const tuneLevel = crystal.tune?.level ?? 0
    const setPoint = crystal.tune?.setPoint ?? null

    return { itemId: crystal.itemId, tuneLevel, setPoint }
  })

  return inferOathSetId({ bodyItemId, crystals })
}

/** 결정은 slotNo 0~10 순서로 두고, 비어 있는 칸과 서약이 없는 캐릭터의 본체는 비어 있음으로 둔다. */
export function toSimulatorOath(detail: Pick<CharacterDetailView, 'oath'>): SimulatorOath {
  const { oath } = detail
  const sets = oathSets()

  if (oath === null) {
    const body = emptyBody()
    const crystals = withEmptyCrystals([], null)

    return {
      setId: null,
      rarity: null,
      point: null,
      option: null,
      sets,
      body,
      upgrade: null,
      crystals
    }
  }

  const setId = wornSetIdOf(oath)
  const rarity = itemRarityOfGrade(oath.setInfo?.setRarityName ?? null)
  const point = oath.setInfo?.active?.setPoint?.current ?? null
  const option = oath.setInfo?.setOptionName ?? null
  const worn = oath.crystal.flatMap((crystal) => toOathCrystal(crystal, setId))
  const crystals = withEmptyCrystals(worn, setId)
  const body = toOathBody(oath.info, setId)
  const upgrade = toSimulatorOathUpgrade(detail)

  return { setId, rarity, point, option, sets, body, upgrade, crystals }
}

function choiceOf(choices: readonly OathChoice[], id: string | null): OathChoice | undefined {
  return choices.find((choice) => choice.id === id)
}

function bodyInSet(body: SimulatorOathBody, setId: number): SimulatorOathBody {
  if (body.choices.length === 0 || body.empty) {
    return body
  }

  const choices = bodyChoicesOf(setId, null)

  if (!body.setBound) {
    return { ...body, choices }
  }

  const worn = choiceOf(body.choices, body.wornVariantId)
  const moved = worn !== undefined ? oathVariantOf(setId, worn.grade) : null
  const wornVariantId = moved?.id ?? null

  return { ...body, choices, wornVariantId }
}

function crystalInSet(crystal: SimulatorOathCrystal, setId: number): SimulatorOathCrystal {
  const choices = oathCrystalVariantsOf(setId).map(toOathChoice)
  const moved = crystal.itemId !== null ? moveOathCrystalToSet(crystal.itemId, setId) : null

  if (moved === null) {
    return { ...crystal, choices, wornVariantId: null }
  }

  const wornVariantId = moved.id
  const limit = choiceOf(choices, wornVariantId)?.maxTune ?? crystal.wornMaxTune
  const wornTune = Math.min(crystal.wornTune, limit)

  return { ...crystal, choices, wornVariantId, wornTune }
}

/** 고른 서약 세트로 옮긴 서약이다. 세트를 고르지 않았으면 그대로다. 영겁의 안개 서약과 광휘 결정이 아닌 결정은 그대로 둔다. */
export function oathInSet(oath: SimulatorOath, setId: number | null): SimulatorOath {
  if (setId === null) {
    return oath
  }

  const body = oath.body !== null ? bodyInSet(oath.body, setId) : null
  const crystals = oath.crystals.map((crystal) => crystalInSet(crystal, setId))

  return { ...oath, setId, body, crystals }
}

export function oathSetNameOf(oath: SimulatorOath): string | null {
  const current = oath.sets.find((oathSet) => oathSet.setId === oath.setId)

  if (current === undefined) {
    return null
  }

  return current.name
}

export function oathBodyChoiceIdOf(body: SimulatorOathBody, changes: OathChanges): string | null {
  if (changes.body === null) {
    return body.wornVariantId
  }

  return changes.body
}

function choiceItem(choice: OathChoice): ItemView {
  return { itemId: choice.itemId, itemName: choice.name, rarity: choice.rarity }
}

/** 장비창에 보일 본체다. 고른 선택지나 세트를 옮긴 본체이고, 선택지에 없는 본체는 착용 본체다. */
export function oathBodyItemOf(body: SimulatorOathBody, changes: OathChanges): ItemView {
  const choice = choiceOf(body.choices, oathBodyChoiceIdOf(body, changes))

  if (choice === undefined) {
    return body
  }

  return choiceItem(choice)
}

export function crystalDraftOf(crystal: SimulatorOathCrystal, changes: OathChanges): CrystalDraft {
  const changed = changes.crystals[crystal.slotNo]

  if (changed === undefined) {
    return { variantId: crystal.wornVariantId, tune: crystal.wornTune }
  }

  return changed
}

export function crystalChoiceOf(
  crystal: SimulatorOathCrystal,
  variantId: string | null
): OathChoice | undefined {
  return choiceOf(crystal.choices, variantId)
}

/** 결정의 조율 상한이다. 0이면 조율할 수 없다. */
export function crystalTuneLimitOf(
  crystal: SimulatorOathCrystal,
  variantId: string | null
): number {
  const choice = crystalChoiceOf(crystal, variantId)

  if (choice === undefined) {
    return crystal.wornMaxTune
  }

  return choice.maxTune
}

/** 장비창에 보일 결정이다. 고른 결정이나 세트를 옮긴 결정이고, 광휘 결정이 아닌 착용 결정은 그대로다. */
export function crystalItemOf(crystal: SimulatorOathCrystal, changes: OathChanges): ItemView {
  const choice = crystalChoiceOf(crystal, crystalDraftOf(crystal, changes).variantId)

  if (choice === undefined) {
    return crystal
  }

  return choiceItem(choice)
}

function isInRange(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= max
}

/**
 * 결정을 고를 수 있는 선택지다. 다른 결정의 태초가 이미 상한이면 태초 선택지를 빼고, 지금 고른 태초는 남겨 그대로 보이게 한다.
 * oath는 지금 기준으로 옮긴 서약이다.
 */
export function crystalChoicesOf(
  oath: SimulatorOath,
  crystal: SimulatorOathCrystal,
  changes: OathChanges
): readonly OathChoice[] {
  // 서약이 없으면 본체를 고른 뒤에만 결정을 더할 수 있다.
  if (oath.body?.empty === true && changes.body === null) {
    return []
  }

  const primevalOthers = oath.crystals.filter(
    (other) => other.slotNo !== crystal.slotNo && crystalItemOf(other, changes).rarity === PRIMEVAL
  ).length

  if (primevalOthers < PRIMEVAL_OATH_CRYSTAL_LIMIT) {
    return crystal.choices
  }

  const { variantId } = crystalDraftOf(crystal, changes)

  return crystal.choices.filter((choice) => choice.rarity !== PRIMEVAL || choice.id === variantId)
}

export function crystalCountsOf(oath: SimulatorOath, changes: OathChanges) {
  const counts = { primordial: 0, epic: 0, legendary: 0, unique: 0, rare: 0, other: 0, empty: 0 }

  for (const crystal of oath.crystals) {
    const { rarity } = crystalItemOf(crystal, changes)
    if (isEmptyCrystal(crystal, changes)) {
      counts.empty++
    } else if (
      rarity === 'primordial' ||
      rarity === 'epic' ||
      rarity === 'legendary' ||
      rarity === 'unique' ||
      rarity === 'rare'
    ) {
      counts[rarity]++
    } else {
      counts.other++
    }
  }

  return counts
}

type CrystalEdit = Readonly<{ crystal: SimulatorOathCrystal; draft: CrystalDraft }>

function applyCrystalEdits(
  changes: OathChanges,
  oath: SimulatorOath,
  edits: readonly CrystalEdit[]
): OathChanges {
  if (edits.length === 0 || (oath.body?.empty === true && changes.body === null)) {
    return changes
  }

  const crystals = { ...changes.crystals }
  for (const { crystal, draft } of edits) {
    const { variantId, tune } = draft
    if (variantId !== crystal.wornVariantId && crystalChoiceOf(crystal, variantId) === undefined) {
      return changes
    }

    if (!isInRange(tune, crystalTuneLimitOf(crystal, variantId))) {
      return changes
    }

    if (variantId === crystal.wornVariantId && tune === crystal.wornTune) {
      delete crystals[crystal.slotNo]
    } else {
      crystals[crystal.slotNo] = draft
    }
  }

  // 착용한 태초로 돌아가는 경우와 두 칸을 교환하는 경우 모두 최종 조합으로 검사한다.
  const next = { ...changes, crystals }

  if (crystalCountsOf(oath, next).primordial > PRIMEVAL_OATH_CRYSTAL_LIMIT) {
    return changes
  }

  return next
}

export function changeCrystal(
  changes: OathChanges,
  oath: SimulatorOath,
  crystal: SimulatorOathCrystal,
  draft: Partial<CrystalDraft>
): OathChanges {
  const current = crystalDraftOf(crystal, changes)
  const variantId = draft.variantId !== undefined ? draft.variantId : current.variantId
  const limit = crystalTuneLimitOf(crystal, variantId)
  const tune = draft.tune ?? Math.min(current.tune, limit)

  return applyCrystalEdits(changes, oath, [{ crystal, draft: { variantId, tune } }])
}

export type NormalCrystal = Readonly<{ grade: '유니크' | '레전더리' | '에픽'; tune: number }>
export type CrystalCombination = NormalCrystal & Readonly<{ primeval: number }>

export const MAX_CRYSTAL_COMBINATION: CrystalCombination = {
  grade: '에픽',
  tune: 3,
  primeval: PRIMEVAL_OATH_CRYSTAL_LIMIT
}
const NORMAL_GRADE_BY_RARITY: Readonly<Record<string, NormalCrystal['grade']>> = {
  unique: '유니크',
  legendary: '레전더리',
  epic: '에픽'
}

export function crystalCombinationDraft(
  oath: SimulatorOath,
  changes: OathChanges
): CrystalCombination {
  const { primordial } = crystalCountsOf(oath, changes)
  for (const crystal of oath.crystals) {
    const { rarity } = crystalItemOf(crystal, changes)
    const grade = rarity && NORMAL_GRADE_BY_RARITY[rarity]
    if (grade) {
      return { grade, tune: crystalDraftOf(crystal, changes).tune, primeval: primordial }
    }
  }

  return { ...MAX_CRYSTAL_COMBINATION, primeval: primordial }
}

function isEmptyCrystal(crystal: SimulatorOathCrystal, changes: OathChanges): boolean {
  return crystal.empty && crystalDraftOf(crystal, changes).variantId === null
}

const CRYSTAL_RARITY_ORDER: readonly ItemView['rarity'][] = [
  'primordial',
  'epic',
  'legendary',
  'unique',
  'rare'
]

export function crystalsInDisplayOrder(oath: SimulatorOath, changes: OathChanges) {
  function rank(crystal: SimulatorOathCrystal) {
    if (isEmptyCrystal(crystal, changes)) {
      return CRYSTAL_RARITY_ORDER.length + 1
    }

    const index = CRYSTAL_RARITY_ORDER.indexOf(crystalItemOf(crystal, changes).rarity)
    if (index === -1) {
      return CRYSTAL_RARITY_ORDER.length
    }

    return index
  }

  return oath.crystals.toSorted((left, right) => rank(left) - rank(right))
}

function crystalEdit(crystal: SimulatorOathCrystal, choice: OathChoice, tune: number): CrystalEdit {
  return { crystal, draft: { variantId: choice.id, tune } }
}

export function combineCrystals(
  changes: OathChanges,
  oath: SimulatorOath,
  combination: CrystalCombination
): OathChanges {
  const { primeval, grade, tune } = combination
  const occupied = oath.crystals.filter((crystal) => !isEmptyCrystal(crystal, changes))
  if (!isInRange(primeval, Math.min(occupied.length, PRIMEVAL_OATH_CRYSTAL_LIMIT))) {
    return changes
  }

  const kept = occupied.filter((crystal) => crystalItemOf(crystal, changes).rarity === PRIMEVAL)
  const others = occupied.filter((crystal) => !kept.includes(crystal))
  const edits: CrystalEdit[] = []
  for (const [index, crystal] of [...kept, ...others].entries()) {
    const target = index < primeval ? '태초' : grade
    const choice = crystal.choices.find((candidate) => candidate.grade === target)
    if (choice === undefined) {
      return changes
    }
    edits.push(crystalEdit(crystal, choice, index < primeval ? 0 : tune))
  }

  return applyCrystalEdits(changes, oath, edits)
}

export function fillEmptyCrystals(
  changes: OathChanges,
  oath: SimulatorOath,
  { grade, tune }: NormalCrystal
): OathChanges {
  const edits = oath.crystals.flatMap((crystal) => {
    const choice = crystal.choices.find((candidate) => candidate.grade === grade)

    if (!isEmptyCrystal(crystal, changes) || choice === undefined) {
      return []
    }

    return [crystalEdit(crystal, choice, tune)]
  })

  return applyCrystalEdits(changes, oath, edits)
}

export function swapPrimevalCrystal(
  changes: OathChanges,
  oath: SimulatorOath,
  from: number,
  to: number,
  fallback?: {
    readonly rarity?: SimulatorOathCrystal['choices'][number]['rarity']
    readonly tune?: number
  }
): OathChanges {
  const source = oath.crystals.find(({ slotNo }) => slotNo === from)
  const target = oath.crystals.find(({ slotNo }) => slotNo === to)
  if (
    source === undefined ||
    target === undefined ||
    isEmptyCrystal(target, changes) ||
    crystalItemOf(source, changes).rarity !== PRIMEVAL ||
    crystalCountsOf(oath, changes).primordial !== PRIMEVAL_OATH_CRYSTAL_LIMIT
  ) {
    return changes
  }

  const rarity = crystalItemOf(target, changes).rarity
  if (rarity === PRIMEVAL) {
    return changes
  }

  const matched = source.choices.find((choice) => choice.rarity === rarity)
  const normal =
    matched ?? source.choices.find((choice) => choice.rarity === (fallback?.rarity ?? 'unique'))
  const primeval = target.choices.find((choice) => choice.rarity === PRIMEVAL)
  if (normal === undefined || primeval === undefined) {
    return changes
  }

  const nextTune =
    matched !== undefined ? crystalDraftOf(target, changes).tune : (fallback?.tune ?? 0)

  return applyCrystalEdits(changes, oath, [
    crystalEdit(source, normal, Math.min(nextTune, normal.maxTune)),
    crystalEdit(target, primeval, 0)
  ])
}

/** 서약이 없는 캐릭터가 세트 전용 본체를 고르면 그 세트를 서약 세트로 골라 결정 선택지를 연다. */
export function changeOathBody(
  changes: OathChanges,
  body: SimulatorOathBody,
  id: string
): OathChanges {
  if (id === body.wornVariantId) {
    return { ...changes, body: null }
  }

  const choice = choiceOf(body.choices, id)

  if (choice === undefined) {
    return changes
  }

  if (!body.empty) {
    return { ...changes, body: id }
  }

  const set = findOathVariant(choice.itemId)?.setId ?? changes.set
  if (set === null || set === changes.set) {
    return { ...changes, body: id, set }
  }

  const crystals: Record<number, CrystalDraft> = {}
  for (const [key, entry] of Object.entries(changes.crystals)) {
    const slotNo = Number(key)
    if (entry.variantId === null) {
      crystals[slotNo] = entry
      continue
    }

    const moved = moveOathCrystalToSet(entry.variantId, set)
    if (moved !== null) {
      crystals[slotNo] = {
        variantId: moved.id,
        tune: Math.min(entry.tune, moved.tuneSetPoints.length - 1)
      }
    }
  }

  return { ...changes, body: id, set, crystals }
}

/**
 * 서약 세트를 바꾸면 지금 보이는 본체와 결정을 새 세트의 같은 등급으로 옮기고 조율은 새 결정의 최대 단계까지 유지한다.
 * 영겁의 안개 서약과 광휘 결정이 아닌 결정은 그대로 둔다. 그 세트를 골라도 바뀌는 것이 없으면 세트를 고르지 않은 것으로 둔다.
 */
export function changeOathSet(
  changes: OathChanges,
  oath: SimulatorOath,
  setId: number
): OathChanges {
  if (!oath.sets.some((oathSet) => oathSet.setId === setId)) {
    return changes
  }

  const current = oathInSet(oath, changes.set)
  const set = setId === oath.setId && !movesOath(oath, setId) ? null : setId
  const next = oathInSet(oath, set)
  const body =
    current.body !== null && next.body !== null
      ? movedBodyOf(current.body, next.body, changes, setId)
      : null
  const crystals = Object.fromEntries(
    current.crystals.flatMap((crystal): [number, CrystalDraft][] => {
      const moved = next.crystals.find((candidate) => candidate.slotNo === crystal.slotNo)

      if (moved === undefined) {
        return []
      }

      const draft = movedCrystalOf(crystalDraftOf(crystal, changes), moved, setId)

      if (draft.variantId === moved.wornVariantId && draft.tune === moved.wornTune) {
        return []
      }

      return [[crystal.slotNo, draft]]
    })
  )

  return { set, body, crystals, upgrade: changes.upgrade }
}

// 착용한 세트를 골라도 다른 세트의 광휘 결정이나 본체를 그 세트로 옮기면 바뀌는 것이 있다.
function movesOath(oath: SimulatorOath, setId: number): boolean {
  const moved = oathInSet(oath, setId)
  const bodyMoves = moved.body?.wornVariantId !== oath.body?.wornVariantId

  return (
    bodyMoves ||
    moved.crystals.some(
      (crystal, index) => crystal.wornVariantId !== oath.crystals[index]?.wornVariantId
    )
  )
}

function movedBodyOf(
  current: SimulatorOathBody,
  next: SimulatorOathBody,
  changes: OathChanges,
  setId: number
): string | null {
  const chosen = choiceOf(current.choices, oathBodyChoiceIdOf(current, changes))
  const moved =
    chosen !== undefined && isSetBoundChoice(chosen) ? oathVariantOf(setId, chosen.grade) : null
  const id = moved !== null ? moved.id : (chosen?.id ?? null)

  if (id === null || id === next.wornVariantId) {
    return null
  }

  return id
}

function movedCrystalOf(
  draft: CrystalDraft,
  next: SimulatorOathCrystal,
  setId: number
): CrystalDraft {
  const moved = draft.variantId !== null ? moveOathCrystalToSet(draft.variantId, setId) : null

  // 광휘 결정이 아닌 착용 결정은 옮길 짝이 없어 세트를 바꿔도 조율까지 그대로 둔다.
  if (moved === null && draft.variantId === null && next.wornVariantId === null) {
    return draft
  }

  const variantId = moved !== null ? moved.id : next.wornVariantId
  const tune = Math.min(draft.tune, crystalTuneLimitOf(next, variantId))

  return { variantId, tune }
}

/** 바꾼 결정만 slotNo 순서로 넣는다. 결정을 바꾸지 않았고 조율이 착용한 단계면 그 칸을 null로 둔다. */
export function oathCrystalChanges(
  oath: SimulatorOath | null,
  changes: OathChanges
): OathCrystalChange[] {
  if (oath === null) {
    return []
  }

  return oath.crystals.flatMap((crystal) => {
    const changed = changes.crystals[crystal.slotNo]

    if (changed === undefined) {
      return []
    }

    const variantId = changed.variantId === crystal.wornVariantId ? null : changed.variantId
    const tune = variantId === null && changed.tune === crystal.wornTune ? null : changed.tune

    return [{ slotNo: crystal.slotNo, tune, variantId }]
  })
}

export function hasOathChanges(changes: OathChanges): boolean {
  const changedCrystals = Object.keys(changes.crystals).length > 0

  return (
    changes.set !== null || changes.body !== null || changedCrystals || changes.upgrade !== null
  )
}
