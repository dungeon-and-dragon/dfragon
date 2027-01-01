import { type QueryClient, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { accountRequest, type useAccountSession } from '#entities/account'
import { type CharacterIdentity, validateIdentity } from '#entities/character'
import {
  EQUIPMENT_SIMULATION_PATH,
  equipmentSimulationSchema,
  requestCharacterJson
} from '#entities/character-detail'
import { rowsInEquipmentSet, type SimulatorChanges, simulationBody } from './simulator-draft'
import { oathInSet } from './simulator-oath'
import { type RestoreContext, revalidateChanges, savedChangesSchema } from './simulator-share'

export const PRESET_SLOTS = [1, 2, 3] as const
const slotSchema = z.literal(PRESET_SLOTS)
const loneSurrogate = /\p{Surrogate}/u
const presetName = z
  .string()
  .trim()
  .refine(
    (value) => !loneSurrogate.test(value) && !value.includes('\0') && Array.from(value).length <= 20
  )
  .transform((value) => (value === '' ? null : value))
  .nullable()
const presetSchema = z.object({
  slotNo: slotSchema,
  name: presetName,
  changes: savedChangesSchema.extend({ version: z.literal(1) }),
  updatedAt: z.iso.datetime()
})
const listSchema = z
  .array(presetSchema)
  .refine((items) => new Set(items.map(({ slotNo }) => slotNo)).size === items.length)
const responseSchema = z.object({ presets: listSchema })

type Slot = z.output<typeof slotSchema>
type StoredPreset = z.output<typeof presetSchema>
export type SimulatorPreset = Readonly<{
  slotNo: Slot
  name: string | null
  changes: SimulatorChanges
  updatedAt: string
}>
type Session = Pick<ReturnType<typeof useAccountSession>, 'status' | 'account' | 'handleError'>
type PresetEdit =
  | { kind: 'save'; changes: SimulatorChanges; name?: string | null }
  | { kind: 'rename'; name: string | null }
  | { kind: 'delete' }

const memory = new Map<string, StoredPreset[]>()

function localPresets(key: string): StoredPreset[] {
  const fallback = memory.get(key)
  if (fallback !== undefined) {
    return fallback
  }

  let saved: string | null
  try {
    saved = window.localStorage.getItem(key)
  } catch {
    memory.set(key, [])

    return []
  }

  if (saved === null) {
    return []
  }

  try {
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) {
      return []
    }

    const bySlot = new Map<Slot, z.output<typeof presetSchema>>()
    for (const item of parsed) {
      const result = presetSchema.safeParse(item)
      if (result.success) {
        bySlot.set(result.data.slotNo, result.data)
      }
    }

    return Array.from(bySlot.values()).sort((a, b) => a.slotNo - b.slotNo)
  } catch {
    return []
  }
}

function editLocalPreset(key: string, slotNo: Slot, edit: PresetEdit) {
  const presets = localPresets(key)
  const current = presets.find((preset) => preset.slotNo === slotNo)
  const next = presets.filter((preset) => preset.slotNo !== slotNo)
  if (edit.kind !== 'save' && current === undefined) {
    throw new Error('SIMULATOR_PRESET_NOT_FOUND')
  }

  if (edit.kind !== 'delete') {
    const name = edit.name !== undefined ? edit.name : (current?.name ?? null)
    const changes = edit.kind === 'save' ? { ...edit.changes, version: 1 } : current?.changes
    const updatedAt = new Date().toISOString()
    next.push(presetSchema.parse({ slotNo, name, changes, updatedAt }))
    next.sort((a, b) => a.slotNo - b.slotNo)
  }

  if (memory.has(key)) {
    memory.set(key, next)

    return
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(next))
  } catch {
    // 읽기가 가능해도 쓰기가 차단되면 이 탭에서는 메모리의 최신 목록을 유지한다.
    memory.set(key, next)
  }
}

function editRequest(path: string, accountId: string, edit: PresetEdit) {
  const empty = z.undefined()
  switch (edit.kind) {
    case 'save':
      return accountRequest(path, empty, {
        json: { accountId, changes: { ...edit.changes, version: 1 }, name: edit.name }
      })
    case 'rename':
      return accountRequest(`${path}/rename`, empty, { json: { accountId, name: edit.name } })
    case 'delete':
      return accountRequest(`${path}/delete`, empty, { json: { accountId } })
  }
}

export function simulatorPresetStore(
  session: Session,
  identity: CharacterIdentity,
  client: QueryClient
) {
  if (session.status !== 'ready' || typeof window === 'undefined') {
    return null
  }

  validateIdentity(identity)
  const { serverId, characterId } = identity
  const accountId = session.account?.id ?? null
  const path = `/account/simulator-presets/${serverId}/${characterId}`
  const key = `dfragon:simulator-presets:${serverId}:${characterId}`
  const queryKey = ['simulator-presets', serverId, characterId, accountId]

  async function list(signal: AbortSignal): Promise<SimulatorPreset[]> {
    try {
      const presets =
        accountId !== null
          ? (await accountRequest(path, responseSchema, { accountId, signal })).presets
          : localPresets(key)

      return presets.map(({ changes: { version: _version, ...changes }, ...preset }) => ({
        ...preset,
        changes
      }))
    } catch (error) {
      if (accountId !== null && !signal.aborted) {
        session.handleError(error)
      }
      throw error
    }
  }

  async function change(slotNo: Slot, edit: PresetEdit) {
    slotSchema.parse(slotNo)
    if (accountId === null) {
      editLocalPreset(key, slotNo, edit)
    } else {
      try {
        await editRequest(`${path}/${slotNo}`, accountId, edit)
      } catch (error) {
        session.handleError(error)
        throw error
      }
    }

    await client.cancelQueries({ queryKey })
    await client.invalidateQueries({ queryKey })
  }

  function simulationQuery(preset: SimulatorPreset, context: RestoreContext) {
    const changes = revalidateChanges(context, preset.changes)
    const rows = rowsInEquipmentSet(context.wornRows, changes.equipmentSet)
    const oath = oathInSet(context.wornOath, changes.oath.set)
    const body = simulationBody(rows, oath, changes)
    const simulationPath = EQUIPMENT_SIMULATION_PATH

    // 캐릭터 갱신 시 useRefreshCharacterDetail이 이 경로 아래의 계산 결과를 모두 초기화한다.

    return queryOptions({
      queryKey: [
        'character',
        serverId,
        characterId,
        simulationPath,
        'preset',
        accountId,
        preset.slotNo,
        body
      ],
      queryFn: ({ signal }) =>
        requestCharacterJson(identity, simulationPath, equipmentSimulationSchema, {
          method: 'post',
          json: body,
          signal
        })
    })
  }

  return {
    listQuery: queryOptions({ queryKey, queryFn: ({ signal }) => list(signal), retry: false }),
    simulationQuery,
    save: (slotNo: Slot, changes: SimulatorChanges, name?: string | null) =>
      change(slotNo, { kind: 'save', changes, name }),
    rename: (slotNo: Slot, name: string | null) => change(slotNo, { kind: 'rename', name }),
    delete: (slotNo: Slot) => change(slotNo, { kind: 'delete' })
  }
}
