import type { SimulatorCatalogJobScope } from '@dfragon/lib/simulator-catalog'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import {
  type CharacterCardScore,
  cardScoreCalculator,
  toCardScore,
  toSimulatedCardScore
} from '@dfragon/server-core/domain/character-card/index.js'
import type {
  CharacterPayload,
  CharacterPayloads
} from '@dfragon/server-core/domain/character-detail/index.js'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import {
  type ScoreCalculator,
  type ScoreEngineInput,
  type ScoreEngineResult,
  type ScoreExplanation,
  type ScoreMainStat,
  toScoreEngineInput
} from '@dfragon/server-core/domain/score/index.js'
import type { CalculateScore } from '@dfragon/server-core/application/character-detail/ports.js'
import {
  ambiguousWornCards,
  type AppliedSimulation,
  appliedSimulation,
  CARD_HISTORY_SECTIONS,
  type AvatarPresetChoice,
  type CardFameOf,
  type EnchantCardIndex,
  type EquipmentChange,
  type OathChanges,
  type SimulationFeatures,
  type SlotItemChanges,
  changesSlotItems,
  addedItemSlots,
  addedWeaponSlots,
  addsSlotItems,
  avatarItemIds,
  avatarPresetJobOf,
  changesEnchant,
  chosenCardNames,
  enchantCardFame,
  editArtifacts,
  editAvatar,
  editAvatarEmblems,
  editBuffPlatinum,
  editBuffLevel,
  missingOathItemIds,
  editEquipment,
  editEquipmentItems,
  editOath,
  editSlotItems,
  editSwitchingEquipment,
  editWeapon,
  equipmentItemIds,
  hasAvatarEdit,
  hasOathEdit,
  hasSlotItemEdits,
  needsAvatarMainStat,
  needsCatalogAvatarMainStat,
  needsMainStat,
  simulatedFame,
  simulatedAvatar,
  simulatedBuff,
  simulatedEquipment,
  records,
  toNeopleEnchant,
  simulatedOath,
  simulatedSlotItems,
  simulationInputOf,
  slotItemIds,
  supportsSimulation,
  type SimulationMeta,
  type SimulatorCatalogChanges,
  validateLegendarySwitching,
  weaponItemIds,
  withEquipmentItems,
  withWeapon,
  wornCardFameFromHistory,
  wornFame,
  wornMainStat
} from '#domain/equipment-simulation/index.js'
import type { LabItemService } from '#application/lab-items/index.js'
import type { CharacterScoreSource } from '#application/character-detail/index.js'
import type {
  LoadCharacterScoreSource,
  LoadEnchantOptions,
  LoadItemDetails,
  LoadSectionHistory,
  LoadSlotItemOptions,
  LoadSimulatorCatalog,
  LoadStoredCharacterScoreSource,
  OrbScoreSource
} from './ports.js'

type OrbCatalog = Awaited<ReturnType<LabItemService['auctionOrbs']>>
export interface EquipmentSimulationRequest extends SimulatorCatalogChanges {
  /** 고른 장비 세트의 setItemId이고, null이면 그대로 둔다. */
  readonly equipmentSet: string | null
  readonly equipment: readonly EquipmentChange[]
  readonly slotItems: SlotItemChanges
  readonly oath: OathChanges
  /** 버프 강화 스킬의 절대 레벨이고, null이면 그대로 둔다. */
  readonly buffLevel: number | null
  /** 버프 강화 장비에 등록한 것으로 볼 유니크 스위칭 장비 수이고, null이면 그대로 둔다. */
  readonly switchingEquipment: number | null
  /** null이면 착용 아바타를 그대로 둔다. */
  readonly avatarPreset: AvatarPresetChoice | null
}

export interface EquipmentSimulationFame {
  baseline: number | null
  /** 바꾼 칸 가운데 명성을 정하지 못한 것이 있으면 null이다. */
  simulated: number | null
}

export interface EquipmentSimulationScores {
  baseline: CharacterCardScore | null
  simulated: CharacterCardScore | null
  fame: EquipmentSimulationFame
  solo?: { baseline: number | null; simulated: number | null }
  meta?: SimulationMeta
}

export interface EquipmentSimulationInput {
  readonly payloads: CharacterPayloads
  /** 바꾼 것이 있으면 `simulation`이 있다. */
  readonly input: ScoreEngineInput
  readonly features: SimulationFeatures | null
  readonly meta?: SimulationMeta
}

interface BuiltSimulation extends EquipmentSimulationInput {
  readonly calculator: ScoreCalculator
  /** 마법부여를 바꾼 부위마다 고른 카드 이름이다. */
  readonly cardNames: ReadonlyMap<string, string>
}

export interface UnavailableSimulation {
  readonly input: null
  readonly meta?: SimulationMeta
}

export interface EquipmentBossStats {
  readonly baseline?: ScoreExplanation | undefined
  readonly simulated?: ScoreExplanation | undefined
}

function orbApproximation(score: CharacterCardScore | null) {
  if (score === null || score.value !== null || score.approximate === null) {
    return undefined
  }
  const { value, source } = score.approximate

  return { value, source }
}

function soloScores(result: ScoreEngineResult) {
  const baseline = result.solo_score ?? null
  const simulated =
    result.simulation !== undefined ? (result.simulation.solo_score ?? null) : baseline

  if (result.calculator !== 'equipment' || (baseline === null && simulated === null)) {
    return undefined
  }

  return { baseline, simulated }
}

const noFame: EquipmentSimulationFame = { baseline: null, simulated: null }

export class EquipmentSimulationService {
  private readonly active = new Set<Promise<unknown>>()
  // 캐시 항목의 원문에 묶어, 만료되거나 갱신된 항목의 주 스탯은 항목과 함께 사라진다.
  private readonly mainStats = new WeakMap<CharacterPayloads, ScoreMainStat>()

  readonly #loadSimulatorCatalog: LoadSimulatorCatalog

  constructor(
    private readonly loadScoreSource: LoadCharacterScoreSource,
    private readonly loadStoredScoreSource: LoadStoredCharacterScoreSource,
    private readonly loadItemDetails: LoadItemDetails,
    private readonly calculateScore: CalculateScore,
    private readonly loadEnchantOptions: LoadEnchantOptions,
    private readonly loadSlotItemOptions: LoadSlotItemOptions,
    private readonly loadSectionHistory: LoadSectionHistory,
    loadSimulatorCatalog: LoadSimulatorCatalog,
    private readonly cards: EnchantCardIndex
  ) {
    this.#loadSimulatorCatalog = loadSimulatorCatalog
  }

  /** 가상 점수는 상세 응답 캐시, 조회 알림, DB에 남기지 않는다. */
  simulate(
    identity: CharacterIdentity,
    request: EquipmentSimulationRequest,
    signal: AbortSignal
  ): Promise<EquipmentSimulationScores> {
    return this.track(this.run(identity, request, signal))
  }

  /** 진행 중인 계산을 끊지 않고 끝나기를 기다린다. */
  async close(): Promise<void> {
    await Promise.allSettled([...this.active])
  }

  /**
   * 바꾼 값을 엔진 입력의 `simulation`으로 만든다. 바꾼 것이 없으면 `simulation` 없는 원본 입력이고, 새 아이템 상세나 주 스탯을
   * 얻지 못하면 `input`이 null이다.
   */
  simulationInput(
    source: CharacterScoreSource,
    request: EquipmentSimulationRequest,
    signal: AbortSignal
  ): Promise<EquipmentSimulationInput | UnavailableSimulation> {
    return this.track(this.build(source, request, signal))
  }

  bossStats(
    worn: ScoreEngineInput,
    built: EquipmentSimulationInput | null,
    signal: AbortSignal
  ): Promise<EquipmentBossStats> {
    return this.track(this.calculateBossStats(worn, built, signal))
  }

  private async calculateBossStats(
    worn: ScoreEngineInput,
    built: EquipmentSimulationInput | null,
    signal: AbortSignal
  ): Promise<EquipmentBossStats> {
    let result: ScoreEngineResult | null

    try {
      result = await this.calculateScore(
        { ...(built?.input ?? worn), explain: true },
        'equipment',
        signal
      )
    } catch {
      signal.throwIfAborted()

      return {}
    }

    if (result === null || result.calculator !== 'equipment' || result.display.role !== 'dealer') {
      return {}
    }

    const baseline = result.score !== null ? result.explanation : undefined
    if (built?.meta?.pendingArtifacts !== undefined) {
      return { baseline }
    }

    if (built === null || built.features === null) {
      return { baseline, simulated: baseline }
    }

    const simulation = result.simulation
    const simulated =
      simulation?.score != null && supportsSimulation(result.versions.package, built.features)
        ? simulation.explanation
        : undefined

    return { baseline, simulated }
  }

  compareOrbs(identity: CharacterIdentity, orbs: OrbCatalog, signal: AbortSignal) {
    return this.track(this.compareLoadedOrbs(identity, orbs, signal))
  }

  compareStoredOrbs(
    identity: CharacterIdentity,
    orbs: OrbCatalog,
    refresh: boolean,
    signal: AbortSignal
  ) {
    return this.track(this.compareStoredOrbResults(identity, orbs, refresh, signal))
  }

  private async compareLoadedOrbs(
    identity: CharacterIdentity,
    orbs: OrbCatalog,
    signal: AbortSignal
  ) {
    const source = await this.loadScoreSource(identity, signal)

    return this.orbResults(identity, orbs, source, signal)
  }

  private async compareStoredOrbResults(
    identity: CharacterIdentity,
    orbs: OrbCatalog,
    refresh: boolean,
    signal: AbortSignal
  ) {
    const source = await this.loadStoredScoreSource(identity, refresh, signal)
    if (source === null) {
      return null
    }

    return this.orbResults(identity, orbs, source, signal)
  }

  private async orbResults(
    identity: CharacterIdentity,
    orbs: OrbCatalog,
    source: OrbScoreSource,
    signal: AbortSignal
  ) {
    const { payloads, role: characterRole, fetchedAt } = source
    const role = characterRole === 'synergy' ? 'dealer' : characterRole
    const calculator = cardScoreCalculator(characterRole)
    const worn = records(payloads.equipment.equipment)
    let base: ScoreEngineInput | undefined
    const results = []
    let failure: PromiseRejectedResult | undefined

    for (const orb of orbs) {
      if (role !== orb.role) {
        continue
      }
      const item = worn.find((candidate) => candidate.slotId === orb.slot)
      if (!item || !orb.entry || !orb.effect) {
        continue
      }

      if (base === undefined) {
        const items = 'items' in source ? source.items : await source.loadItems()
        base = toScoreEngineInput(payloads, items)
      }

      const enchant = toNeopleEnchant(orb.entry)
      const input = { ...base, simulation: { equipment: [{ ...item, enchant }] } }
      const cardNames = new Map([[orb.slot, orb.cardName]])
      signal.throwIfAborted()
      const [fameResult, scoreResult] = await Promise.allSettled([
        this.fameOf(identity, input, cardNames, signal, 'maximum'),
        this.calculateScore(input, calculator, signal)
      ])
      signal.throwIfAborted()
      const fame = fameResult.status === 'fulfilled' ? fameResult.value : noFame
      if (scoreResult.status === 'rejected') {
        failure = scoreResult
        continue
      }

      const result = scoreResult.value
      const baseline = result ? toCardScore(result) : null
      const simulated = result ? toSimulatedCardScore(result) : null
      const current = item.enchant ?? null
      results.push({
        id: orb.id,
        effectId: orb.effect.id,
        current,
        fame,
        score: {
          baseline: baseline?.value ?? null,
          simulated: simulated?.value ?? null,
          baselineApproximate: orbApproximation(baseline),
          simulatedApproximate: orbApproximation(simulated)
        }
      })
    }

    if (failure && results.length === 0) {
      throw failure.reason
    }

    return { role, fetchedAt, results }
  }

  private async run(
    identity: CharacterIdentity,
    request: EquipmentSimulationRequest,
    signal: AbortSignal
  ): Promise<EquipmentSimulationScores> {
    const source = await this.loadScoreSource(identity, signal)
    const built = await this.build(source, request, signal)

    const metaField = built.meta !== undefined ? { meta: built.meta } : {}

    if (built.input === null) {
      return { baseline: null, simulated: null, fame: noFame, ...metaField }
    }

    const { payloads, input, calculator, features, cardNames, meta } = built
    const [fame, result] = await Promise.all([
      this.fameOf(identity, input, cardNames, signal),
      this.calculate(payloads, input, calculator, signal)
    ])

    if (meta?.pendingArtifacts !== undefined) {
      const solo = result !== null ? soloScores(result) : undefined
      const baseline = result !== null ? toCardScore(result) : null

      return {
        baseline,
        simulated: null,
        fame: { baseline: fame.baseline, simulated: null },
        ...(solo !== undefined ? { solo: { baseline: solo.baseline, simulated: null } } : {}),
        meta
      }
    }

    if (result === null) {
      return { baseline: null, simulated: null, fame, ...metaField }
    }

    if (features === null) {
      const score = toCardScore(result)

      return { baseline: score, simulated: score, fame, solo: soloScores(result), ...metaField }
    }

    // 옛 엔진은 반영하지 못하는 변경을 빼고 계산한 점수를 바꾼 점수로 낼 수 있다.
    if (!supportsSimulation(result.versions.package, features)) {
      return { baseline: null, simulated: null, fame, ...metaField }
    }

    const simulated = toSimulatedCardScore(result)

    if (simulated === null) {
      return { baseline: null, simulated: null, fame, ...metaField }
    }

    const baseline = toCardScore(result)

    return { baseline, simulated, fame, solo: soloScores(result), ...metaField }
  }

  private async fameOf(
    identity: CharacterIdentity,
    input: ScoreEngineInput,
    cardNames: ReadonlyMap<string, string>,
    signal: AbortSignal,
    wornFallback: 'unknown' | 'maximum' = 'unknown'
  ): Promise<EquipmentSimulationFame> {
    const { simulation, ...worn } = input
    const baseline = wornFame(worn)

    if (simulation === undefined) {
      return { baseline, simulated: baseline }
    }

    const applied = await this.withOathItems(appliedSimulation(worn, simulation), signal)
    const wornCardFames = await this.wornCardFames(identity, applied, cardNames)
    const cardFameOf: CardFameOf = (slotId, enchant, cardName) =>
      enchantCardFame(this.cards, slotId, enchant, cardName, wornFallback)

    const simulated = simulatedFame(applied, cardFameOf, cardNames, wornCardFames)

    return { baseline, simulated }
  }

  /** 점수 계산은 서약 아이템 상세를 쓰지 않아, 명성을 읽을 바꾼 서약 아이템 상세를 따로 받는다. 받지 못하면 그 명성만 정하지 못한다. */
  private async withOathItems(
    applied: AppliedSimulation,
    signal: AbortSignal
  ): Promise<AppliedSimulation> {
    const itemIds = missingOathItemIds(applied)

    if (itemIds.length === 0) {
      return applied
    }

    const loaded = await this.loadItemDetails(itemIds, signal).catch(() => new Map())
    const items: Record<string, CharacterPayload> = { ...applied.worn.items }

    for (const itemId of itemIds) {
      const data = loaded.get(itemId)?.data

      if (data != null) {
        items[itemId] = data
      }
    }

    return { ...applied, worn: { ...applied.worn, items } }
  }

  /** 바꾼 부위의 착용 카드를 마법부여만으로 정하지 못하면 캐릭터 이력으로 정한다. 정하지 못한 부위는 빠진다. */
  private async wornCardFames(
    identity: CharacterIdentity,
    applied: AppliedSimulation,
    cardNames: ReadonlyMap<string, string>
  ): Promise<Map<string, number>> {
    const ambiguous = ambiguousWornCards(this.cards, applied, cardNames)
    const fames = new Map<string, number>()

    if (ambiguous.size === 0) {
      return fames
    }

    // 명성은 점수에 딸린 값이라 이력을 읽지 못하면 그 부위만 정하지 못한 것으로 두고 점수는 그대로 낸다.
    const rows = await this.loadSectionHistory(identity, CARD_HISTORY_SECTIONS).catch(() => [])

    for (const [slotId, enchant] of ambiguous) {
      const fame = wornCardFameFromHistory(this.cards, rows, slotId, enchant)

      if (fame !== null) {
        fames.set(slotId, fame)
      }
    }

    return fames
  }

  private async build(
    { payloads, role, items }: CharacterScoreSource,
    request: EquipmentSimulationRequest,
    signal: AbortSignal
  ): Promise<BuiltSimulation | UnavailableSimulation> {
    const itemEdits = editEquipmentItems(
      payloads.equipment,
      request.equipment,
      request.equipmentSet
    )
    const weaponEdit = editWeapon(payloads, request.equipment)
    const addedSlots = new Set([...addedItemSlots(itemEdits), ...addedWeaponSlots(weaponEdit)])
    const labOptions = changesEnchant(request.equipment)
      ? await this.loadEnchantOptions(signal)
      : []
    const edits = editEquipment(payloads.equipment, request.equipment, role, addedSlots, labOptions)
    const oathEdit = editOath(payloads.oath, request.oath)
    const slotItemOptions = changesSlotItems(request.slotItems)
      ? await this.loadSlotItemOptions()
      : []
    const slotEdits = editSlotItems(payloads, request.slotItems, slotItemOptions)
    const buffLevel = editBuffLevel(payloads, role, request.buffLevel)
    const switchingEquipment = editSwitchingEquipment(payloads, role, request.switchingEquipment)
    const legendary = request.legendarySwitching
    validateLegendarySwitching(payloads, role, request.switchingEquipment, legendary)
    const meta: SimulationMeta | undefined =
      legendary !== undefined
        ? { legendarySwitching: { count: legendary, status: 'pending' } }
        : undefined
    const metaField = meta !== undefined ? { meta } : {}
    const presetJob = avatarPresetJobOf(payloads, role, request.avatarPreset)
    const calculator = cardScoreCalculator(role)
    const input = toScoreEngineInput(payloads, items)
    const avatarChanges = request.avatarEmblems ?? []
    const emblemOptions = [
      ...avatarChanges.map(({ optionId }) => optionId),
      ...Object.values(request.buffPlatinum ?? {})
    ]
    const artifactOptions = Object.values(request.artifacts ?? {})
    const selectsCatalogItem = [...emblemOptions, ...artifactOptions].some((id) => id != null)
    const catalog = selectsCatalogItem ? await this.#loadSimulatorCatalog() : []
    const { jobId, jobGrowId } = payloads.basic
    const catalogJob: SimulatorCatalogJobScope = {
      jobId: typeof jobId === 'string' ? jobId : null,
      jobGrowId: typeof jobGrowId === 'string' ? jobGrowId : null,
      role: role === 'buffer' ? 'buffer' : 'dealer',
      mainStat: null
    }
    const needsPresetMainStat = needsAvatarMainStat(presetJob)
    const preset = needsPresetMainStat ? null : editAvatar(payloads, presetJob, null)
    const needsAvatarStat =
      needsPresetMainStat ||
      (emblemOptions.some((id) => id != null) &&
        needsCatalogAvatarMainStat(payloads, preset, request, catalog, catalogJob))
    const avatarMainStat = needsAvatarStat
      ? await this.characterMainStat(payloads, input, calculator, signal)
      : null
    if (needsAvatarStat && avatarMainStat === null) {
      return { input: null, ...metaField }
    }

    const job = { ...catalogJob, mainStat: avatarMainStat }
    const avatar = needsPresetMainStat ? editAvatar(payloads, presetJob, avatarMainStat) : preset
    const avatarEdit = editAvatarEmblems(payloads, avatar, avatarChanges, catalog, job)
    const buffAvatar = editBuffPlatinum(payloads, avatarEdit, request.buffPlatinum, catalog, job)
    const wornCreature = payloads.creature.creature
    const artifactEdit = editArtifacts(
      wornCreature,
      slotEdits.creature !== null,
      request.artifacts,
      catalog
    )
    if (artifactEdit.pending.length > 0) {
      return {
        payloads,
        input,
        calculator,
        features: null,
        cardNames: new Map(),
        meta: { ...meta, pendingArtifacts: artifactEdit.pending }
      }
    }

    const editsSlotItems = hasSlotItemEdits(slotEdits)
    const editsOath = hasOathEdit(oathEdit)
    const editsAvatar = hasAvatarEdit(avatarEdit)
    const editsWeaponItem =
      weaponEdit !== null && (weaponEdit.item !== null || weaponEdit.release !== null)
    const addsSlots =
      (weaponEdit !== null && weaponEdit.original === null) ||
      itemEdits.some(({ added }) => added) ||
      addsSlotItems(slotEdits)
    const features: SimulationFeatures = {
      slotItems: editsSlotItems,
      equipmentItems: itemEdits.length > 0,
      oathTunes: editsOath,
      equipmentSet: request.equipmentSet !== null && itemEdits.length > 0,
      weaponTune: weaponEdit !== null,
      weaponItem: editsWeaponItem,
      weaponType: weaponEdit?.changesType ?? false,
      addedSlots: addsSlots,
      addedOath: oathEdit.addsItems,
      oathItems: oathEdit.changesItems,
      oathUpgrade: oathEdit.upgrade !== null,
      buffLevel: buffLevel !== null,
      switchingEquipment: switchingEquipment !== null,
      avatar: editsAvatar,
      artifacts: artifactEdit.artifacts !== null,
      buffAvatar: buffAvatar.parts.length > 0,
      oathWithoutSetInfo: editsOath && oathEdit.setInfoMissing
    }

    if (
      edits.length === 0 &&
      !features.slotItems &&
      !features.equipmentItems &&
      !features.weaponTune &&
      !editsOath &&
      !features.buffLevel &&
      !features.switchingEquipment &&
      !features.artifacts &&
      !features.buffAvatar &&
      !editsAvatar
    ) {
      const cardNames = new Map<string, string>()

      return { payloads, input, calculator, features: null, cardNames, ...metaField }
    }

    const details = await this.itemDetails(
      [
        ...slotItemIds(slotEdits),
        ...equipmentItemIds(itemEdits),
        ...weaponItemIds(weaponEdit),
        ...avatarItemIds(avatarEdit),
        ...buffAvatar.itemIds,
        ...artifactEdit.itemIds
      ],
      signal
    )

    if (details === null) {
      return { input: null, ...metaField }
    }

    let mainStat: ScoreMainStat | null = null

    if (needsMainStat(edits)) {
      mainStat = await this.characterMainStat(payloads, input, calculator, signal)

      if (mainStat === null) {
        return { input: null, ...metaField }
      }
    }

    const itemEquipment = withEquipmentItems(
      simulatedEquipment(edits, mainStat),
      itemEdits,
      details
    )
    const equipment = withWeapon(itemEquipment, weaponEdit, details)
    const slots = simulatedSlotItems(slotEdits, details)
    const originalCreature = isRecord(wornCreature) ? wornCreature : null
    const creature =
      artifactEdit.artifacts !== null
        ? { ...(slots.creature ?? originalCreature), artifact: artifactEdit.artifacts }
        : slots.creature
    const simulation = simulationInputOf(
      equipment,
      { ...slots, creature },
      simulatedAvatar(avatarEdit, slots.aura),
      simulatedOath(oathEdit),
      simulatedBuff(buffLevel, switchingEquipment, buffAvatar.parts)
    )
    const detailItems = Object.fromEntries(details)
    const engineItems = { ...input.items, ...detailItems }
    const simulationInput = { ...input, items: engineItems, simulation }
    const cardNames = chosenCardNames(edits, mainStat)

    return { payloads, input: simulationInput, calculator, features, cardNames, ...metaField }
  }

  /** 새 아이템의 상세를 하나라도 받지 못하면 null이다. */
  private async itemDetails(
    itemIds: string[],
    signal: AbortSignal
  ): Promise<ReadonlyMap<string, CharacterPayload> | null> {
    const details = new Map<string, CharacterPayload>()

    if (itemIds.length === 0) {
      return details
    }

    const loaded = await this.loadItemDetails(itemIds, signal)

    for (const itemId of itemIds) {
      const data = loaded.get(itemId)?.data

      if (data == null) {
        return null
      }

      details.set(itemId, data)
    }

    return details
  }

  private async calculate(
    payloads: CharacterPayloads,
    input: ScoreEngineInput,
    calculator: ScoreCalculator,
    signal: AbortSignal
  ): Promise<ScoreEngineResult | null> {
    const result = await this.calculateScore(input, calculator, signal)
    const mainStat = result?.display.mainStat

    if (mainStat !== undefined) {
      this.mainStats.set(payloads, mainStat)
    }

    return result
  }

  private async characterMainStat(
    payloads: CharacterPayloads,
    input: ScoreEngineInput,
    calculator: ScoreCalculator,
    signal: AbortSignal
  ): Promise<ScoreMainStat | null> {
    const worn = wornMainStat(payloads.equipment)

    if (worn !== null) {
      return worn
    }

    return await this.mainStatOf(payloads, input, calculator, signal)
  }

  private async mainStatOf(
    payloads: CharacterPayloads,
    input: ScoreEngineInput,
    calculator: ScoreCalculator,
    signal: AbortSignal
  ): Promise<ScoreMainStat | null> {
    const known = this.mainStats.get(payloads)

    if (known !== undefined) {
      return known
    }

    const result = await this.calculate(payloads, input, calculator, signal)
    const mainStat = result?.display.mainStat

    if (mainStat === undefined) {
      return null
    }

    return mainStat
  }

  private track<T>(operation: Promise<T>): Promise<T> {
    this.active.add(operation)
    operation.finally(() => this.active.delete(operation)).catch(() => undefined)

    return operation
  }
}
