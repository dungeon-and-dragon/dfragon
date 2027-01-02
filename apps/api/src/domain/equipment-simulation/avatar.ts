import {
  AVATAR_PRESET_PARTS,
  type AvatarEmblem,
  type AvatarEmblemColor,
  type AvatarPreset,
  type AvatarPresetPartSpec,
  type AvatarPresetRole,
  type AvatarPresetSkinSpec,
  avatarPresetNeedsMainStat,
  avatarPresetSockets,
  findAvatarPreset
} from '@dfragon/lib/avatar-presets'
import {
  isAvatarEmblemColor,
  isPlatinumAvatarSlot,
  matchesSimulatorCatalogJob,
  PLATINUM_AVATAR_SLOTS,
  type SimulatorCatalogItemInput,
  type SimulatorCatalogJobScope,
  type SimulatorCatalogKind,
  type SimulatorCatalogScopeInput
} from '@dfragon/lib/simulator-catalog'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import type {
  CharacterPayload,
  CharacterPayloads
} from '@dfragon/server-core/domain/character-detail/index.js'
import type { CharacterRole } from '@dfragon/server-core/domain/character-role.js'
import type { ScoreMainStat } from '@dfragon/server-core/domain/score/index.js'
import type { SimulatorCatalogChanges } from './catalog-changes.js'
import { catalogOption, readyCatalogItem } from './catalog-options.js'
import { EquipmentSimulationFailure } from './failure.js'

export type AvatarPresetChoice = 'best'

export interface AvatarPresetJob {
  readonly jobId: string
  readonly jobGrowId: string
  readonly role: AvatarPresetRole
}

const PLATINUM_COLOR = '플래티넘'

interface AuraEdit {
  readonly original: CharacterPayload
  readonly emblems: readonly CharacterPayload[]
  readonly itemIds: readonly string[]
}

export interface AvatarEdit {
  readonly parts: readonly CharacterPayload[]
  /** 오라를 끼지 않았거나 오라 엠블렘이 이미 끝 스펙이면 null이다. */
  readonly aura: AuraEdit | null
  /** 엔진이 상세를 `items`에서 읽어야 하는 엠블렘이다. */
  readonly itemIds: readonly string[]
}

interface EmblemsEdit {
  readonly emblems: CharacterPayload[]
  readonly changed: boolean
  readonly itemIds: string[]
}

function avatarsOf(payloads: CharacterPayloads): Map<unknown, CharacterPayload> {
  const { avatar } = payloads.avatar

  if (!Array.isArray(avatar)) {
    return new Map()
  }

  return new Map(avatar.filter(isRecord).map((item) => [item.slotId, item]))
}

function emblemsOf(item: CharacterPayload): CharacterPayload[] {
  if (!Array.isArray(item.emblems)) {
    return []
  }

  return item.emblems.filter(isRecord)
}

/** 끝 스펙을 고르지 않았으면 null이고, 끝 스펙 표에 없는 전직은 거절한다. */
export function avatarPresetJobOf(
  payloads: CharacterPayloads,
  role: CharacterRole | null,
  choice: AvatarPresetChoice | null
): AvatarPresetJob | null {
  if (choice === null) {
    return null
  }

  const { jobId, jobGrowId } = payloads.basic

  if (typeof jobId !== 'string' || typeof jobGrowId !== 'string') {
    throw new EquipmentSimulationFailure('request')
  }

  const presetRole = role === 'buffer' ? 'buffer' : 'dealer'
  const job = { jobId, jobGrowId, role: presetRole } as const

  if (findAvatarPreset(job, presetRole) === null) {
    throw new EquipmentSimulationFailure('request')
  }

  return job
}

export function needsAvatarMainStat(job: AvatarPresetJob | null): boolean {
  return job !== null && avatarPresetNeedsMainStat(job, job.role)
}

function presetOf(job: AvatarPresetJob, mainStat: ScoreMainStat | null): AvatarPreset {
  const preset = findAvatarPreset(job, job.role, mainStat)

  if (preset === null) {
    throw new EquipmentSimulationFailure('request')
  }

  return preset
}

function emblemPayload(emblem: AvatarEmblem): CharacterPayload {
  const { slotNo, slotColor, itemId, itemName, itemRarity } = emblem

  return { slotNo, slotColor, itemId, itemName, itemRarity }
}

// 같은 소켓에 같은 이름의 엠블렘을 이미 끼고 있으면 원본 항목을 그대로 둬 상세를 다시 받지 않는다.
function fillEmblems(
  original: readonly CharacterPayload[],
  targets: readonly AvatarEmblem[]
): EmblemsEdit {
  const originalIds = new Set(original.map(({ itemId }) => itemId))
  const itemIds: string[] = []
  const emblems = targets.map((target) => {
    const worn = original.find(({ slotNo }) => slotNo === target.slotNo)

    if (worn?.slotColor === target.slotColor && worn.itemName === target.itemName) {
      return worn
    }

    if (!originalIds.has(target.itemId)) {
      itemIds.push(target.itemId)
    }

    // 엔진은 바뀐 플래티넘의 스탯 차이를 원본 플래티넘 상세로 구한다.
    if (worn?.slotColor === PLATINUM_COLOR && typeof worn.itemId === 'string') {
      itemIds.push(worn.itemId)
    }

    return emblemPayload(target)
  })
  const changed =
    emblems.length !== original.length ||
    emblems.some((emblem, index) => emblem !== original[index])

  return { emblems, changed, itemIds }
}

interface PartEdit {
  readonly part: CharacterPayload
  readonly itemIds: readonly string[]
}

// 피부는 엠블렘만 점수에 들어가 낀 피부는 엠블렘만 바꾸고, 끼지 않았으면 다른 부위처럼 더한다.
function skinEditOf(
  original: CharacterPayload | undefined,
  spec: AvatarPresetSkinSpec
): PartEdit | null {
  if (original === undefined) {
    const { slotId, slotName, itemName, itemRarity } = spec
    const emblems = spec.emblems.map(emblemPayload)
    const itemIds = spec.emblems.map(({ itemId }) => itemId)

    return { part: { slotId, slotName, itemName, itemRarity, emblems }, itemIds }
  }

  const wornEmblems = emblemsOf(original)
  const filled = fillEmblems(wornEmblems, spec.emblems)

  if (!filled.changed) {
    return null
  }

  const part = structuredClone(original)
  part.emblems = filled.emblems

  return { part, itemIds: filled.itemIds }
}

function addedPart(spec: AvatarPresetPartSpec): PartEdit {
  const { slotId, slotName, itemName, itemRarity, optionAbility } = spec
  const emblems = spec.emblems.map(emblemPayload)
  const itemIds = spec.emblems.map(({ itemId }) => itemId)

  return { part: { slotId, slotName, itemName, itemRarity, optionAbility, emblems }, itemIds }
}

// 엔진은 원본 부위의 등급, 옵션, 엠블렘만 바꿀 수 있으므로 원본을 복사해 그 칸만 바꾼다.
function presetPart(original: CharacterPayload, spec: AvatarPresetPartSpec): PartEdit | null {
  const filled = fillEmblems(emblemsOf(original), spec.emblems)
  const changed =
    filled.changed ||
    original.itemRarity !== spec.itemRarity ||
    original.optionAbility !== spec.optionAbility

  if (!changed) {
    return null
  }

  const part = structuredClone(original)
  part.itemRarity = spec.itemRarity
  part.optionAbility = spec.optionAbility
  part.emblems = filled.emblems

  return { part, itemIds: filled.itemIds }
}

function isPresetEmblemColor(
  preset: AvatarPreset,
  slotColor: unknown
): slotColor is AvatarEmblemColor {
  return typeof slotColor === 'string' && Object.hasOwn(preset.emblems, slotColor)
}

// 오라는 아이템을 `aura` 교체가 정하므로 소켓 배열을 그대로 두고 색마다 찬란한 엠블렘만 넣는다.
function auraEditOf(preset: AvatarPreset, aura: CharacterPayload | undefined): AuraEdit | null {
  if (aura === undefined) {
    return null
  }

  const original = emblemsOf(aura)
  const targets = original.flatMap(({ slotNo, slotColor }) => {
    if (typeof slotNo !== 'number' || !isPresetEmblemColor(preset, slotColor)) {
      return []
    }

    return [{ slotNo, slotColor, ...preset.emblems[slotColor] }]
  })

  if (targets.length !== original.length) {
    return null
  }

  const { emblems, changed, itemIds } = fillEmblems(original, targets)

  if (!changed) {
    return null
  }

  return { original: aura, emblems, itemIds }
}

function partEditOf(original: CharacterPayload | undefined, spec: AvatarPresetPartSpec) {
  if (original === undefined) {
    return addedPart(spec)
  }

  return presetPart(original, spec)
}

/**
 * 원본의 무기와 8부위, 피부 엠블렘, 오라 엠블렘을 끝 스펙으로 바꾼다. 오라 스킨과 버프 강화에 등록한 아바타는 둔다.
 * mainStat은 주스탯 갈래가 있는 전직의 갈래를 고를 때만 쓴다.
 */
export function editAvatar(
  payloads: CharacterPayloads,
  job: AvatarPresetJob | null,
  mainStat: ScoreMainStat | null
): AvatarEdit | null {
  if (job === null) {
    return null
  }

  const preset = presetOf(job, mainStat)
  const worn = avatarsOf(payloads)
  const rareEdits = AVATAR_PRESET_PARTS.map((slotId) => {
    const original = worn.get(slotId)
    const spec = preset.parts[slotId]

    return partEditOf(original, spec)
  })
  const wornSkin = worn.get('SKIN')
  const wornAura = worn.get('AURORA')
  const skinEdit = skinEditOf(wornSkin, preset.skin)
  const partEdits = [...rareEdits, skinEdit].flatMap((edit) => {
    if (edit === null) {
      return []
    }

    return [edit]
  })
  const aura = auraEditOf(preset, wornAura)
  const parts = partEdits.map(({ part }) => part)
  const auraItemIds = aura?.itemIds ?? []
  const itemIds = [...new Set([...partEdits.flatMap(({ itemIds }) => itemIds), ...auraItemIds])]

  return { parts, aura, itemIds }
}

export function hasAvatarEdit(edit: AvatarEdit | null): boolean {
  return edit !== null && (edit.parts.length > 0 || edit.aura !== null)
}

export function avatarItemIds(edit: AvatarEdit | null): readonly string[] {
  if (edit === null) {
    return []
  }

  return edit.itemIds
}

function simulatedAura(
  edit: AvatarEdit | null,
  aura: CharacterPayload | null
): CharacterPayload | null {
  const auraEdit = edit?.aura ?? null

  if (auraEdit === null) {
    return aura
  }

  const simulated = structuredClone(aura ?? auraEdit.original)
  simulated.emblems = auraEdit.emblems

  return simulated
}

/** 엔진 `simulation.avatar` 목록이다. aura는 `aura` 교체로 바꾼 오라 항목이다. */
export function simulatedAvatar(
  edit: AvatarEdit | null,
  aura: CharacterPayload | null
): CharacterPayload[] {
  const parts = edit?.parts ?? []
  const simulated = simulatedAura(edit, aura)

  if (simulated === null) {
    return [...parts]
  }

  return [...parts, simulated]
}

function editedSocket(
  part: CharacterPayload,
  slotNo: number,
  slotColor: string,
  option: SimulatorCatalogItemInput | null
): CharacterPayload {
  const emblems = emblemsOf(part)
  const index = emblems.findIndex((emblem) => emblem.slotNo === slotNo)
  const original = emblems[index]

  if (option === null) {
    if (original === undefined || original.itemId == null) {
      return part
    }

    return { ...part, emblems: emblems.filter((emblem) => emblem.slotNo !== slotNo) }
  }

  const item = readyCatalogItem(option)
  if (original?.itemId === item.itemId) {
    return part
  }

  const replacement = { slotNo, slotColor, ...item }
  const filled = index === -1 ? [...emblems, replacement] : emblems.with(index, replacement)

  return { ...part, emblems: filled }
}

function changedEmblemItemIds(
  worn: CharacterPayload | undefined,
  edited: CharacterPayload
): string[] {
  const original = worn !== undefined ? emblemsOf(worn) : []
  const emblems = emblemsOf(edited)
  const wornIds = new Set(original.map(({ itemId }) => itemId))
  const itemIds = emblems.flatMap(({ itemId }) =>
    typeof itemId === 'string' && !wornIds.has(itemId) ? [itemId] : []
  )

  for (const { slotColor, slotNo, itemId } of original) {
    if (
      slotColor === PLATINUM_COLOR &&
      typeof itemId === 'string' &&
      !emblems.some((emblem) => emblem.slotNo === slotNo && emblem.itemId === itemId)
    ) {
      itemIds.push(itemId)
    }
  }

  return itemIds
}

function avatarSocket(
  part: CharacterPayload,
  slotId: string,
  slotNo: number,
  emblems: readonly CharacterPayload[] = emblemsOf(part)
) {
  const slotColor =
    emblems.find((emblem) => emblem.slotNo === slotNo)?.slotColor ??
    avatarPresetSockets(slotId, part.itemRarity).find((socket) => socket.slotNo === slotNo)
      ?.slotColor

  if (slotColor === PLATINUM_COLOR && isPlatinumAvatarSlot(slotId) && slotNo === 1) {
    return {
      slotColor,
      kind: 'platinum',
      matchesScope: (scope: SimulatorCatalogScopeInput) => scope.usage === 'normal'
    } as const
  }

  if (!isAvatarEmblemColor(slotColor)) {
    return null
  }

  return {
    slotColor,
    kind: 'emblem',
    matchesScope: (scope: SimulatorCatalogScopeInput) => scope.slotColor === slotColor
  } as const
}

export function needsCatalogAvatarMainStat(
  payloads: CharacterPayloads,
  preset: AvatarEdit | null,
  { avatarEmblems = [], buffPlatinum }: SimulatorCatalogChanges,
  catalog: readonly SimulatorCatalogItemInput[],
  job: SimulatorCatalogJobScope
): boolean {
  const worn = avatarsOf(payloads)
  const needsStat = (
    optionId: string | null,
    kind: SimulatorCatalogKind,
    matchesScope: (scope: SimulatorCatalogScopeInput) => boolean
  ) =>
    catalog.some((entry) => {
      if (entry.id !== optionId || entry.kind !== kind || !entry.enabled) {
        return false
      }

      const matching = entry.scopes.filter(
        (scope) =>
          matchesScope(scope) && matchesSimulatorCatalogJob({ ...scope, mainStat: null }, job)
      )

      return matching.length > 0 && matching.every((scope) => scope.mainStat !== null)
    })

  return (
    avatarEmblems.some(({ slotId, slotNo, optionId }) => {
      const part = preset?.parts.find((part) => part.slotId === slotId) ?? worn.get(slotId)
      if (optionId === null || part === undefined) {
        return false
      }

      const emblems = slotId === 'AURORA' ? preset?.aura?.emblems : undefined
      const socket = avatarSocket(part, slotId, slotNo, emblems)

      return socket !== null && needsStat(optionId, socket.kind, socket.matchesScope)
    }) ||
    Object.values(buffPlatinum ?? {}).some((optionId) =>
      needsStat(optionId, 'platinum', (scope) => scope.usage === 'buff')
    )
  )
}

export function editAvatarEmblems(
  payloads: CharacterPayloads,
  preset: AvatarEdit | null,
  changes: NonNullable<SimulatorCatalogChanges['avatarEmblems']>,
  catalog: readonly SimulatorCatalogItemInput[],
  job: SimulatorCatalogJobScope
): AvatarEdit | null {
  if (changes.length === 0) {
    return preset
  }

  const worn = avatarsOf(payloads)
  const parts = new Map(preset?.parts.map((part) => [part.slotId, part]))
  let aura = preset?.aura ?? null

  for (const { slotId, slotNo, optionId } of changes) {
    const original = worn.get(slotId)
    const current = parts.get(slotId) ?? original
    if (current === undefined) {
      throw new EquipmentSimulationFailure('request')
    }

    const part =
      slotId === 'AURORA' && aura !== null ? { ...current, emblems: aura.emblems } : current
    const socket = avatarSocket(part, slotId, slotNo)
    if (socket === null) {
      throw new EquipmentSimulationFailure('request')
    }

    const option =
      optionId !== null
        ? catalogOption(catalog, optionId, socket.kind, socket.matchesScope, job)
        : null
    const edited = editedSocket(part, slotNo, socket.slotColor, option)
    if (edited === part) {
      continue
    }

    if (slotId === 'AURORA') {
      aura = {
        original: current,
        emblems: emblemsOf(edited),
        itemIds: changedEmblemItemIds(original, edited)
      }
    } else {
      parts.set(slotId, edited)
    }
  }

  const itemIds = [...parts.values()].flatMap((part) =>
    changedEmblemItemIds(worn.get(part.slotId), part)
  )

  return {
    parts: [...parts.values()],
    aura,
    itemIds: [...itemIds, ...(aura?.itemIds ?? [])]
  }
}

export function registeredBuffAvatars(payload: CharacterPayload): CharacterPayload[] {
  const { skill } = payload
  const buff = isRecord(skill) ? skill.buff : null

  if (!isRecord(buff) || !Array.isArray(buff.avatar)) {
    return []
  }

  return buff.avatar.filter(isRecord)
}

export function editBuffPlatinum(
  payloads: CharacterPayloads,
  avatarEdit: AvatarEdit | null,
  changes: SimulatorCatalogChanges['buffPlatinum'],
  catalog: readonly SimulatorCatalogItemInput[],
  job: SimulatorCatalogJobScope
) {
  const parts: CharacterPayload[] = []
  const itemIds: string[] = []
  if (changes === undefined) {
    return { parts, itemIds }
  }

  const registered = registeredBuffAvatars(payloads.buff_avatar)
  const worn = avatarsOf(payloads)

  for (const slotId of PLATINUM_AVATAR_SLOTS) {
    const optionId = changes[slotId]
    if (optionId === undefined) {
      continue
    }

    const original = registered.find((part) => part.slotId === slotId)
    if (optionId === null && original === undefined) {
      continue
    }

    const option =
      optionId !== null
        ? catalogOption(catalog, optionId, 'platinum', (scope) => scope.usage === 'buff', job)
        : null
    const base = original ??
      avatarEdit?.parts.find((part) => part.slotId === slotId) ??
      worn.get(slotId) ?? {
        slotId,
        slotName: slotId === 'JACKET' ? '상의 아바타' : '하의 아바타',
        itemRarity: '레어',
        emblems: []
      }
    const emblems = emblemsOf(base)
    const platinum = emblems.find((emblem) => emblem.slotColor === PLATINUM_COLOR)
    if (option === null && platinum === undefined) {
      continue
    }

    // 1번 소켓에 일반 엠블렘이 있으면 플래티넘 자리를 만들고 일반 엠블렘은 옮긴다.
    const part =
      platinum === undefined && emblems.some(({ slotNo }) => slotNo === 1)
        ? {
            ...base,
            emblems: emblems.map((emblem, index) => ({ ...emblem, slotNo: index + 2 }))
          }
        : base
    const slotNo = typeof platinum?.slotNo === 'number' ? platinum.slotNo : 1
    const edited = editedSocket(part, slotNo, PLATINUM_COLOR, option)

    if (edited !== original) {
      parts.push(edited)
      itemIds.push(...changedEmblemItemIds(base, edited))
    }
  }

  return { parts, itemIds }
}
