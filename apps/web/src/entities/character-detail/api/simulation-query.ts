import {
  hashKey,
  type QueryKey,
  queryOptions,
  skipToken,
  useQuery,
  useQueryClient
} from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import { AVATAR_LOOK_SLOTS } from '@dfragon/lib/avatar-look'
import { SWITCHING_EQUIPMENT_MAX } from '@dfragon/lib/buff-switching'
import {
  ARTIFACT_SLOT_COLORS,
  isPlatinumAvatarSlot,
  PLATINUM_AVATAR_SLOTS,
  simulatorCatalogOptionId
} from '@dfragon/lib/simulator-catalog'
import { z } from 'zod'
import { apiCardScoreSchema, type CharacterIdentity } from '#entities/character/@x/character-detail'
import { requestCharacterJson } from './character-api'

export const EQUIPMENT_SIMULATION_PATH = '/simulation'
const SIMULATION_DELAY_MS = 300

const scorePairSchema = z.object({
  baseline: z.number().nullable(),
  simulated: z.number().nullable()
})

const optionId = simulatorCatalogOptionId.nullable()
const switchingCount = z.int().min(0).max(SWITCHING_EQUIPMENT_MAX)
const avatarEmblemChange = z
  .strictObject({ slotId: z.enum(AVATAR_LOOK_SLOTS), slotNo: z.int().positive(), optionId })
  .refine(({ slotId, slotNo }) => slotNo <= (isPlatinumAvatarSlot(slotId) ? 3 : 2))

export const simulationCatalogChangesSchema = z.object({
  avatarEmblems: z
    .array(avatarEmblemChange)
    .refine(
      (changes) =>
        new Set(changes.map(({ slotId, slotNo }) => `${slotId}:${slotNo}`)).size === changes.length
    )
    .optional(),
  buffPlatinum: z.partialRecord(z.enum(PLATINUM_AVATAR_SLOTS), optionId).optional(),
  artifacts: z.partialRecord(z.enum(ARTIFACT_SLOT_COLORS), optionId).optional(),
  legendarySwitching: switchingCount.optional()
})

export type SimulationCatalogChanges = Readonly<z.output<typeof simulationCatalogChangesSchema>>

export const simulationMetaSchema = z.object({
  legendarySwitching: z.object({ count: switchingCount, status: z.literal('pending') }).optional(),
  pendingArtifacts: z.array(z.enum(ARTIFACT_SLOT_COLORS)).optional()
})

export type SimulationMeta = z.output<typeof simulationMetaSchema>

export const equipmentSimulationSchema = z.object({
  baseline: apiCardScoreSchema.nullable(),
  simulated: apiCardScoreSchema.nullable(),
  // 명성을 내기 전 API가 답해도 점수는 그대로 보인다.
  solo: scorePairSchema.optional(),
  fame: scorePairSchema.optional(),
  meta: simulationMetaSchema.optional()
})

export type EquipmentSimulation = z.output<typeof equipmentSimulationSchema>

export type EquipmentSimulationResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; simulation: EquipmentSimulation; calculating: boolean }>
  | Readonly<{ status: 'error' }>

/** `variantId`, `tune`, `potency`, `release`가 null이면 착용 아이템의 값을 그대로 둔다. */
export type EquipmentSimulationChange = Readonly<{
  slotId: EnchantGradeSlot
  reinforce: number
  amplified: boolean
  enchantId: string | null
  variantId: string | null
  tune: number | null
  potency: number | null
  release: number | null
}>

export function characterSimulationQuery<Schema extends z.ZodType>(
  identity: CharacterIdentity | null,
  body: object | null,
  path: string,
  schema: Schema
) {
  return queryOptions({
    queryKey: ['character', identity?.serverId, identity?.characterId, path, body],
    queryFn:
      identity === null || body === null
        ? skipToken
        : () => requestCharacterJson(identity, path, schema, { method: 'post', json: body })
  })
}

export type SimulationQueryResult<Data> =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; data: Data; calculating: boolean }>
  | Readonly<{ status: 'error' }>

type SimulationOptions<Data> = {
  enabled?: boolean
  current?: Data
  reset?: (data: Data) => Data
  debounceInitial?: boolean
  context?: string
}

function useSettledRequest(queryKey: QueryKey, active: boolean, debounceInitial: boolean) {
  const client = useQueryClient()
  const { queryHash, staleTime } = client.defaultQueryOptions({ queryKey })
  const key = active ? queryHash : null
  const cached = client.getQueryCache().get(queryHash)
  const fresh =
    cached?.state.status === 'success' &&
    !cached.isStaleByTime(typeof staleTime === 'function' ? staleTime(cached) : staleTime)
  const [settledKey, setSettledKey] = useState(debounceInitial ? null : key)
  const ready = key !== null && (key === settledKey || fresh)

  const nextSettledKey = ready ? key : null
  if (settledKey !== nextSettledKey) {
    setSettledKey(nextSettledKey)
  }

  useEffect(() => {
    if (ready || key === null) {
      return
    }

    const timer = setTimeout(() => setSettledKey(key), SIMULATION_DELAY_MS)

    return () => clearTimeout(timer)
  }, [key, ready])

  return ready
}

export function useSimulationQuery<Schema extends z.ZodType>(
  identity: CharacterIdentity | null,
  body: object | null,
  path: string,
  schema: Schema,
  {
    enabled = true,
    debounceInitial = false,
    context,
    current,
    reset
  }: SimulationOptions<z.output<Schema>> = {}
): SimulationQueryResult<z.output<Schema>> {
  const query = characterSimulationQuery(identity, body, path, schema)
  const active = identity !== null && body !== null
  const scope = hashKey([identity?.serverId, identity?.characterId, path, context])
  const settled = useSettledRequest(query.queryKey, active, debounceInitial)
  const ready = enabled && settled
  // 입력과 동시에 구독 대상을 바꾼다. 대기 중에 도착한 앞 요청의 응답은 해당 캐시에만 남는다.
  const result = useQuery({ ...query, enabled: ready })
  const [last, setLast] = useState<{
    scope: string
    data: z.output<Schema>
    reset: boolean
  } | null>(null)
  const failed = ready && result.isError && !result.isFetching
  const data = ready && result.isSuccess && result.fetchStatus === 'idle' ? result.data : current

  if (data !== undefined) {
    if (last?.scope !== scope || last.data !== data) {
      setLast({ scope, data, reset: false })
    }

    return { status: 'success', data, calculating: false }
  }

  if (last && (!active || !enabled || last.scope !== scope || failed)) {
    setLast(null)
  } else if (last) {
    // 공유 주소로 처음 열면 착용 상태의 캐시가 없다. 초기화 뒤에는 직전 응답의 현재값만 남긴다.
    if (reset && !last.reset) {
      setLast({ scope, data: reset(last.data), reset: true })
    }

    return { status: 'success', data: last.data, calculating: true }
  }

  if (failed) {
    return { status: 'error' }
  }

  return { status: 'loading' }
}
