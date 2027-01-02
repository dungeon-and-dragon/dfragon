import { z } from 'zod'
import { AVATAR_EMBLEM_COLORS, type AvatarEmblemColor } from './avatar-presets.js'
import { ENCHANT_MAIN_STATS, isEnchantMainStat } from './enchant-grades.js'
import { SIMULATOR_ARTIFACTS } from './simulator-artifacts.js'
import observedPresets from './avatar-presets.json' with { type: 'json' }

export const SIMULATOR_CATALOG_KINDS = ['emblem', 'platinum', 'artifact'] as const
export const ARTIFACT_SLOT_COLORS = ['RED', 'BLUE', 'GREEN'] as const
export const EDITABLE_ARTIFACT_RARITIES = ['유니크', '레전더리'] as const
export const ARTIFACT_RARITIES = [...EDITABLE_ARTIFACT_RARITIES, '레어'] as const
export const PLATINUM_USAGES = ['normal', 'buff'] as const
export const SIMULATOR_CATALOG_STATUSES = ['ready', 'pending'] as const
export const PLATINUM_AVATAR_SLOTS = ['JACKET', 'PANTS'] as const

export type ArtifactSlotColor = (typeof ARTIFACT_SLOT_COLORS)[number]
export type PlatinumUsage = (typeof PLATINUM_USAGES)[number]
export type SimulatorCatalogKind = (typeof SIMULATOR_CATALOG_KINDS)[number]
export type PlatinumAvatarSlot = (typeof PLATINUM_AVATAR_SLOTS)[number]

const itemIdPattern = /^[a-f0-9]{32}$/
const itemId = z.string().regex(itemIdPattern)
const label = z.string().trim().min(1).max(120)
const artifactRarity = z.enum(ARTIFACT_RARITIES)
export const simulatorCatalogOptionId = z.string().trim().min(1).max(120)
const role = z.enum(['dealer', 'buffer'])

export const simulatorCatalogScopeSchema = z.strictObject({
  slotColor: z
    .enum([...AVATAR_EMBLEM_COLORS, ...ARTIFACT_SLOT_COLORS])
    .nullable()
    .default(null),
  usage: z.enum(PLATINUM_USAGES).nullable().default(null),
  jobId: itemId.nullable().default(null),
  jobGrowId: itemId.nullable().default(null),
  role: role.nullable().default(null),
  mainStat: z.enum(ENCHANT_MAIN_STATS).nullable().default(null)
})

export type SimulatorCatalogScopeInput = z.output<typeof simulatorCatalogScopeSchema>
export type SimulatorCatalogJobScope = Pick<
  SimulatorCatalogScopeInput,
  'jobId' | 'jobGrowId' | 'role' | 'mainStat'
>

function isScopeForKind(kind: SimulatorCatalogKind, scope: SimulatorCatalogScopeInput): boolean {
  const { slotColor, usage, jobId, jobGrowId, role, mainStat } = scope

  switch (kind) {
    case 'emblem':
      return isAvatarEmblemColor(slotColor) && usage === null
    case 'platinum':
      return slotColor === null && usage !== null
    case 'artifact':
      return (
        isArtifactSlotColor(slotColor) &&
        usage === null &&
        jobId === null &&
        jobGrowId === null &&
        role === null &&
        mainStat === null
      )
  }
}

export const simulatorCatalogItemSchema = z
  .strictObject({
    id: simulatorCatalogOptionId,
    kind: z.enum(SIMULATOR_CATALOG_KINDS),
    itemId: itemId.nullable(),
    itemName: label.nullable(),
    itemRarity: label,
    enabled: z.boolean(),
    status: z.enum(SIMULATOR_CATALOG_STATUSES),
    scopes: z.array(simulatorCatalogScopeSchema).min(1).max(120)
  })
  .refine(
    ({ kind, status, itemId, itemName, itemRarity, scopes }) =>
      (status === 'pending' || (itemId !== null && itemName !== null)) &&
      (kind !== 'artifact' || artifactRarity.safeParse(itemRarity).success) &&
      scopes.every((scope) => isScopeForKind(kind, scope)) &&
      new Set(scopes.map(scopeKey)).size === scopes.length
  )

export type SimulatorCatalogItemInput = z.output<typeof simulatorCatalogItemSchema>

export function isRareArtifact(item: SimulatorCatalogItemInput) {
  return item.kind === 'artifact' && item.itemRarity === '레어'
}

export type CatalogOption = Pick<
  SimulatorCatalogItemInput,
  'id' | 'itemId' | 'itemName' | 'itemRarity' | 'status'
>

export type JobCatalogOption = CatalogOption & SimulatorCatalogJobScope

export interface SimulatorCatalog {
  emblems: Record<AvatarEmblemColor, JobCatalogOption[]>
  platinum: Record<PlatinumUsage, JobCatalogOption[]>
  artifacts: Record<ArtifactSlotColor, CatalogOption[]>
  hiddenArtifacts?: Record<ArtifactSlotColor, CatalogOption[]>
}

export function isAvatarEmblemColor(color: unknown): color is AvatarEmblemColor {
  return AVATAR_EMBLEM_COLORS.some((value) => value === color)
}

export function isArtifactSlotColor(color: unknown): color is ArtifactSlotColor {
  return ARTIFACT_SLOT_COLORS.some((value) => value === color)
}

export function isPlatinumAvatarSlot(slot: unknown): slot is PlatinumAvatarSlot {
  return PLATINUM_AVATAR_SLOTS.some((value) => value === slot)
}

export function matchesSimulatorCatalogJob(
  scope: SimulatorCatalogJobScope,
  job: SimulatorCatalogJobScope
): boolean {
  return (
    (scope.jobId === null || scope.jobId === job.jobId) &&
    (scope.jobGrowId === null || scope.jobGrowId === job.jobGrowId) &&
    (scope.role === null || scope.role === job.role) &&
    (scope.mainStat === null || scope.mainStat === job.mainStat)
  )
}

function scopeKey({
  slotColor,
  usage,
  jobId,
  jobGrowId,
  role,
  mainStat
}: SimulatorCatalogScopeInput) {
  return JSON.stringify([slotColor, usage, jobId, jobGrowId, role, mainStat])
}

export function simulatorCatalogOf(
  entries: readonly SimulatorCatalogItemInput[]
): SimulatorCatalog {
  const emblems: SimulatorCatalog['emblems'] = {
    붉은빛: [],
    노란빛: [],
    녹색빛: [],
    푸른빛: [],
    다색: []
  }
  const platinum: SimulatorCatalog['platinum'] = { normal: [], buff: [] }
  const artifacts: SimulatorCatalog['artifacts'] = { RED: [], BLUE: [], GREEN: [] }
  const hiddenArtifacts: SimulatorCatalog['artifacts'] = { RED: [], BLUE: [], GREEN: [] }

  for (const { id, kind, itemId, itemName, itemRarity, enabled, status, scopes } of entries) {
    if (kind !== 'artifact' && (!enabled || status === 'pending')) {
      continue
    }

    const option = { id, itemId, itemName, itemRarity, status }
    for (const { slotColor, usage, jobId, jobGrowId, role, mainStat } of scopes) {
      const jobOption = { ...option, jobId, jobGrowId, role, mainStat }
      if (kind === 'emblem' && isAvatarEmblemColor(slotColor)) {
        emblems[slotColor].push(jobOption)
      } else if (kind === 'platinum' && usage !== null) {
        platinum[usage].push(jobOption)
      } else if (kind === 'artifact' && isArtifactSlotColor(slotColor)) {
        const target = enabled ? artifacts : hiddenArtifacts
        target[slotColor].push(option)
      }
    }
  }

  return { emblems, platinum, artifacts, hiddenArtifacts }
}

const unrestricted = {
  slotColor: null,
  usage: null,
  jobId: null,
  jobGrowId: null,
  role: null,
  mainStat: null
}

export function simulatorCatalogSeed(): SimulatorCatalogItemInput[] {
  const entries = new Map<string, SimulatorCatalogItemInput>()
  const scopes = new Map<string, Set<string>>()

  function add(
    kind: 'emblem' | 'platinum',
    item: Pick<CatalogOption, 'itemId' | 'itemName' | 'itemRarity'>,
    scope: SimulatorCatalogScopeInput
  ) {
    const id = `${kind}:${item.itemId}`
    const entry = entries.get(id) ?? {
      id,
      kind,
      ...item,
      enabled: true,
      status: 'ready',
      scopes: []
    }
    const keys = scopes.get(id) ?? new Set<string>()
    const key = scopeKey(scope)

    if (!keys.has(key)) {
      entry.scopes.push(scope)
      keys.add(key)
    }

    scopes.set(id, keys)
    entries.set(id, entry)
  }

  // 생성된 프리셋은 관측 파일에서 소켓 색, 전직과 아이템 ID의 대응을 확인해 만든다.
  for (const preset of observedPresets.presets) {
    for (const slotColor of AVATAR_EMBLEM_COLORS) {
      add('emblem', preset.emblems[slotColor], { ...unrestricted, slotColor })
    }
    add('emblem', preset.skinEmblem, { ...unrestricted, slotColor: '다색' })

    const { jobId, jobGrowId } = preset
    const mainStat = isEnchantMainStat(preset.mainStat) ? preset.mainStat : null
    const role = preset.role === 'buffer' ? 'buffer' : 'dealer'
    for (const usage of PLATINUM_USAGES) {
      for (const slot of PLATINUM_AVATAR_SLOTS) {
        add('platinum', preset.platinum[slot], {
          ...unrestricted,
          jobId,
          jobGrowId,
          mainStat,
          role,
          usage
        })
      }
    }
  }

  return [...entries.values()]
}

export function simulatorArtifactDefaults(): SimulatorCatalogItemInput[] {
  return SIMULATOR_ARTIFACTS.map(([slotColor, itemRarity, itemName, itemId]) => ({
    id: `artifact:${itemId}`,
    kind: 'artifact',
    itemId,
    itemName,
    itemRarity,
    enabled: true,
    status: 'ready',
    scopes: [{ ...unrestricted, slotColor }]
  }))
}

export function withSimulatorArtifactDefaults(entries: readonly SimulatorCatalogItemInput[]) {
  const saved = new Map(entries.map((item) => [item.id, item]))
  const artifacts = simulatorArtifactDefaults().map((item) => {
    const override = saved.get(item.id)
    if (override === undefined) {
      return item
    }
    saved.delete(item.id)

    return override
  })

  return [...saved.values(), ...artifacts]
}
