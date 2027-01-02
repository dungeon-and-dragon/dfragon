import { artifactDisplayName } from '#shared/lib/artifact-name'
import { AVATAR_LOOK_SLOTS } from '@dfragon/lib/avatar-look'
import {
  type AvatarEmblemColor,
  avatarPresetSockets,
  findAvatarPreset
} from '@dfragon/lib/avatar-presets'
import { isEnchantMainStat } from '@dfragon/lib/enchant-grades'
import {
  ARTIFACT_SLOT_COLORS,
  isAvatarEmblemColor,
  isPlatinumAvatarSlot,
  matchesSimulatorCatalogJob,
  PLATINUM_AVATAR_SLOTS,
  type ArtifactSlotColor,
  type CatalogOption,
  type JobCatalogOption,
  type PlatinumAvatarSlot,
  type SimulatorCatalog,
  type SimulatorCatalogJobScope
} from '@dfragon/lib/simulator-catalog'
import type { CharacterDetailView, EnchantRole } from '#entities/character'
import type { SimulationCatalogChanges } from '#entities/character-detail'
import type { AvatarPresetChange } from './simulator-avatar'

type AvatarEmblemChange = NonNullable<SimulationCatalogChanges['avatarEmblems']>[number]
type SocketKey = Pick<AvatarEmblemChange, 'slotId' | 'slotNo'>
type CatalogDetail = Pick<
  CharacterDetailView,
  'character' | 'avatar' | 'buff' | 'creature' | 'statusAnalysis'
>

export type CatalogChoice = Readonly<{
  wornItemId: string | null
  wornItemName: string | null
  options: readonly CatalogOption[]
  hiddenOptions?: readonly CatalogOption[]
  wornHidden?: boolean
}>

export function findCatalogOption(
  choice: CatalogChoice | undefined,
  id: string | null | undefined
) {
  const visible = choice?.options.find((option) => option.id === id)
  if (visible !== undefined) {
    return visible
  }

  return choice?.hiddenOptions?.find((option) => option.id === id)
}

type AvatarSocket = SocketKey & CatalogChoice & { color: AvatarEmblemColor | '플래티넘' }

export type SimulatorCatalogSource = Readonly<{
  detail: CatalogDetail
  catalog: SimulatorCatalog
  role: EnchantRole
}>

export type SimulatorCatalogView = Readonly<{
  sockets: readonly AvatarSocket[]
  buffPlatinum: Partial<Record<PlatinumAvatarSlot, CatalogChoice>>
  artifacts: Record<ArtifactSlotColor, CatalogChoice>
}>

export type SimulatorCatalogAction =
  | ({
      type: 'avatarEmblem'
      catalog: SimulatorCatalogView
      optionId: string | null | undefined
    } & SocketKey)
  | {
      type: 'emblemColor'
      catalog: SimulatorCatalogView
      color: AvatarEmblemColor
      optionId: string | null | undefined
    }
  | {
      type: 'buffPlatinum'
      catalog: SimulatorCatalogView
      slotId: PlatinumAvatarSlot
      optionId: string | null | undefined
    }
  | {
      type: 'artifact'
      catalog: SimulatorCatalogView
      color: ArtifactSlotColor
      optionId: string | null | undefined
    }

function jobOptions(options: readonly JobCatalogOption[], job: SimulatorCatalogJobScope) {
  const matching = options.filter((option) => matchesSimulatorCatalogJob(option, job))

  return [...new Map(matching.map((option) => [option.id, option])).values()]
}

export function simulatorCatalogView(
  { detail, catalog, role }: SimulatorCatalogSource,
  avatarPreset: AvatarPresetChange,
  addsCreature = false
): SimulatorCatalogView {
  const { jobId, jobGrowId } = detail.character
  const mainStat = detail.statusAnalysis?.efficiency?.mainStat
  const job = { jobId, jobGrowId, role, mainStat: isEnchantMainStat(mainStat) ? mainStat : null }
  const preset =
    avatarPreset !== null && jobId !== null && jobGrowId !== null
      ? findAvatarPreset({ jobId, jobGrowId }, role, job.mainStat)
      : null
  const normalOptions = jobOptions(catalog.platinum.normal, job)
  const buffOptions = jobOptions(catalog.platinum.buff, job)
  const sockets = AVATAR_LOOK_SLOTS.flatMap((slotId): AvatarSocket[] => {
    const worn = detail.avatar.find((part) => part.slotId === slotId)
    const target =
      slotId === 'SKIN'
        ? preset?.skin
        : preset && Object.values(preset.parts).find((part) => part.slotId === slotId)
    if (worn === undefined && target == null) {
      return []
    }

    const emblems = target?.emblems ?? worn?.emblems ?? []
    const fallback = avatarPresetSockets(slotId, worn?.itemRarity ?? target?.itemRarity)
    const slotNumbers = new Set([...fallback, ...emblems].map(({ slotNo }) => slotNo))
    const usesPresetAura =
      slotId === 'AURORA' &&
      preset !== null &&
      emblems.every(({ slotNo, slotColor }) => slotNo !== null && isAvatarEmblemColor(slotColor))

    return [...slotNumbers].flatMap((slotNo): AvatarSocket[] => {
      const maxSlotNo = isPlatinumAvatarSlot(slotId) ? 3 : 2
      if (slotNo === null || !Number.isInteger(slotNo) || slotNo < 1 || slotNo > maxSlotNo) {
        return []
      }

      const emblem = emblems.find((entry) => entry.slotNo === slotNo)
      const color =
        emblem?.slotColor ?? fallback.find((entry) => entry.slotNo === slotNo)?.slotColor
      const applied = usesPresetAura && isAvatarEmblemColor(color) ? preset.emblems[color] : emblem
      const wornItemId = applied?.itemId ?? null
      const wornItemName = applied?.itemName ?? null
      if (color === '플래티넘' && slotNo === 1 && isPlatinumAvatarSlot(slotId)) {
        return [{ slotId, slotNo, color, wornItemId, wornItemName, options: normalOptions }]
      }

      if (!isAvatarEmblemColor(color)) {
        return []
      }

      return [
        {
          slotId,
          slotNo,
          color,
          wornItemId,
          wornItemName,
          options: jobOptions(catalog.emblems[color], job)
        }
      ]
    })
  })
  const buffPlatinum = Object.fromEntries(
    PLATINUM_AVATAR_SLOTS.map((slotId) => {
      const registered = detail.buff.avatar?.avatar.find((part) => part.slotId === slotId)
      const emblem = registered?.emblems.find(({ slotColor }) => slotColor === '플래티넘')

      return [
        slotId,
        {
          wornItemId: emblem?.itemId ?? null,
          wornItemName: emblem?.itemName ?? null,
          options: buffOptions
        }
      ] as const
    })
  )
  function artifact(color: ArtifactSlotColor) {
    const worn = detail.creature?.artifact.find(({ slotColor }) => slotColor === color)
    const wornItemId = worn?.itemId ?? null
    const wornItemName = artifactDisplayName(worn?.itemName ?? null)
    function available(items: CatalogOption[]) {
      return items
        .filter(({ status }) => detail.creature !== null || addsCreature || status === 'pending')
        .map((option) => ({ ...option, itemName: artifactDisplayName(option.itemName) }))
    }

    function matchesWorn(option: CatalogOption) {
      return (
        (option.itemId !== null && option.itemId === wornItemId) ||
        (option.status === 'ready' &&
          option.itemRarity === worn?.itemRarity &&
          option.itemName === wornItemName)
      )
    }

    const options = available(catalog.artifacts[color]).filter(
      (option) => option.itemId === wornItemId || !matchesWorn(option)
    )
    const hiddenOptions = available(catalog.hiddenArtifacts?.[color] ?? [])

    return {
      wornItemId,
      wornItemName,
      options,
      hiddenOptions,
      wornHidden: hiddenOptions.some(matchesWorn)
    }
  }

  return {
    sockets,
    buffPlatinum,
    artifacts: { RED: artifact('RED'), BLUE: artifact('BLUE'), GREEN: artifact('GREEN') }
  }
}

function sameSocket(a: SocketKey, b: SocketKey): boolean {
  return a.slotId === b.slotId && a.slotNo === b.slotNo
}

function acceptedOption(
  choice: CatalogChoice | undefined,
  optionId: string | null | undefined
): boolean {
  return (
    choice !== undefined && (optionId == null || choice.options.some(({ id }) => id === optionId))
  )
}

function changesChoice(choice: CatalogChoice | undefined, optionId: string | null): boolean {
  if (choice === undefined) {
    return false
  }

  if (optionId === null) {
    return choice.wornItemId !== null || choice.wornItemName !== null
  }

  const option = findCatalogOption(choice, optionId)

  return (
    option !== undefined && (option.status === 'pending' || option.itemId !== choice.wornItemId)
  )
}

function updateChoice<Key extends string>(
  changes: Partial<Record<Key, string | null>> | undefined,
  key: Key,
  optionId: string | null | undefined,
  choice: CatalogChoice | undefined
) {
  if (!acceptedOption(choice, optionId)) {
    return changes
  }

  const { [key]: _previous, ...others } = changes ?? {}
  if (optionId !== undefined && changesChoice(choice, optionId)) {
    return { ...others, [key]: optionId }
  }

  return others
}

export function editSimulatorCatalog(
  changes: SimulationCatalogChanges,
  action: SimulatorCatalogAction
): SimulationCatalogChanges {
  const { catalog, optionId } = action
  switch (action.type) {
    case 'avatarEmblem':
    case 'emblemColor': {
      const sockets = catalog.sockets.filter(
        (socket) =>
          (action.type === 'avatarEmblem'
            ? sameSocket(socket, action)
            : socket.color === action.color) && acceptedOption(socket, optionId)
      )
      const retained = (changes.avatarEmblems ?? []).filter(
        (change) => !sockets.some((socket) => sameSocket(socket, change))
      )
      const edited = sockets.flatMap((socket) =>
        optionId !== undefined && changesChoice(socket, optionId)
          ? [{ slotId: socket.slotId, slotNo: socket.slotNo, optionId }]
          : []
      )

      return { avatarEmblems: [...retained, ...edited] }
    }
    case 'buffPlatinum':
      return {
        buffPlatinum: updateChoice(
          changes.buffPlatinum,
          action.slotId,
          optionId,
          catalog.buffPlatinum[action.slotId]
        )
      }
    case 'artifact':
      return {
        artifacts: updateChoice(
          changes.artifacts,
          action.color,
          optionId,
          catalog.artifacts[action.color]
        )
      }
  }
}

export function catalogRequestOf(
  { avatarEmblems, buffPlatinum, artifacts, legendarySwitching }: SimulationCatalogChanges,
  catalog?: SimulatorCatalogView | null
): SimulationCatalogChanges {
  const switching = legendarySwitching !== undefined ? { legendarySwitching } : {}
  if (catalog === null) {
    return switching
  }

  const emblems = avatarEmblems?.filter(
    (change) =>
      catalog === undefined ||
      changesChoice(
        catalog.sockets.find((socket) => sameSocket(socket, change)),
        change.optionId
      )
  )
  const platinum = PLATINUM_AVATAR_SLOTS.flatMap((slotId) => {
    const id = buffPlatinum?.[slotId]

    if (
      id === undefined ||
      (catalog !== undefined && !changesChoice(catalog.buffPlatinum[slotId], id))
    ) {
      return []
    }

    return [[slotId, id] as const]
  })
  const artifactChoices = ARTIFACT_SLOT_COLORS.flatMap((color) => {
    const id = artifacts?.[color]

    if (
      id === undefined ||
      (catalog !== undefined && !changesChoice(catalog.artifacts[color], id))
    ) {
      return []
    }

    return [[color, id] as const]
  })

  return {
    ...(emblems?.length
      ? {
          avatarEmblems: emblems.toSorted(
            (a, b) => a.slotId.localeCompare(b.slotId) || a.slotNo - b.slotNo
          )
        }
      : {}),
    ...(platinum.length ? { buffPlatinum: Object.fromEntries(platinum) } : {}),
    ...(artifactChoices.length ? { artifacts: Object.fromEntries(artifactChoices) } : {}),
    ...switching
  }
}
