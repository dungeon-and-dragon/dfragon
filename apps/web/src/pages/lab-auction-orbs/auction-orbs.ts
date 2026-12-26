import { useMemo } from 'react'
import {
  type QueryClient,
  type QueryFilters,
  useIsMutating,
  useMutation,
  useMutationState,
  useQueries,
  useQueryClient
} from '@tanstack/react-query'
import { z } from 'zod'
import { useAccountSession } from '#entities/account'
import type { AdventureCharacter } from '#entities/adventure-guild'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'
import { useLoadedResult } from '#shared/lib/useLoadedResult'

export const CONTENTS = [
  { value: 'michaela', label: '미카엘라' },
  { value: 'diregie', label: '디레지에' },
  { value: 'antienbi', label: '아포칼립스' }
] as const
export type Content = (typeof CONTENTS)[number]['value']
export type OrbSelection = { content: Content; orbId: number }
const role = z.enum(['dealer', 'buffer'])
const amount = z.union([z.number(), z.string()])
const stat = z.object({ name: z.string(), value: amount })
const source = z.object({
  content: z.enum(['michaela', 'diregie', 'antienbi']),
  kind: z.enum(['hard', 'normal', 'special', 'event'])
})
const effect = z.object({
  id: z.string(),
  display: z.array(stat),
  skillLevel: z.number().nullable()
})
const orbSchema = z.object({
  id: z.number(),
  name: z.string(),
  slot: z.string(),
  role,
  icon: z.string().nullable(),
  sources: z.array(source),
  effect: effect.nullable(),
  unitPrice: z.number().int().positive().nullable().default(null)
})
const catalog = z.object({ orbs: z.array(orbSchema) })
const metric = z.object({ baseline: z.number().nullable(), simulated: z.number().nullable() })
const approximate = z.object({ value: z.number(), source: z.string().trim().min(1) })
const scoreMetric = metric
  .extend({
    baselineApproximate: approximate.optional().catch(undefined),
    simulatedApproximate: approximate.optional().catch(undefined)
  })
  .transform(({ baseline, simulated, baselineApproximate, simulatedApproximate }) => ({
    baseline: baseline ?? baselineApproximate?.value ?? null,
    simulated: simulated ?? simulatedApproximate?.value ?? null,
    ...(baseline === null && baselineApproximate && { baselineSource: baselineApproximate.source }),
    ...(simulated === null &&
      simulatedApproximate && { simulatedSource: simulatedApproximate.source })
  }))
const skill = z.object({
  skills: z.array(z.object({ value: amount.nullable().catch(null) })).catch([])
})
const current = z.object({
  status: z.array(stat).catch([]),
  reinforceSkill: z.array(skill).catch([])
})
const result = z.object({
  id: z.number(),
  effectId: z.string(),
  current: current.nullable().catch({ status: [], reinforceSkill: [] }),
  score: scoreMetric,
  fame: metric
})
const response = z.object({
  role: role.nullable(),
  fetchedAt: z.iso.datetime(),
  results: z.array(result)
})
export type Orb = z.infer<typeof orbSchema>
export type Change = z.infer<typeof result>
export type Category = 'recommended' | 'same' | 'unknown'

const request = createJsonRequest(dfragonHttp, API_BASE_URL)
export function useCatalog(enabled: boolean) {
  return useLoadedResult(['lab', 'auction-orbs'], () => request('/lab/auction-orbs', catalog), {
    enabled
  })
}

export function available(orb: Orb, content: Content) {
  return orb.sources.some((source) => source.content === content)
}

function difference({
  baseline,
  simulated,
  baselineSource,
  simulatedSource
}: Change['score']): number | null {
  if (baseline === null || simulated === null || baselineSource !== simulatedSource) {
    return null
  }

  return simulated - baseline
}

export function categoryOf(change: Change | undefined): Category {
  if (!change) {
    return 'unknown'
  }

  const fame = difference(change.fame)
  const score = difference(change.score)

  if ((fame !== null && fame > 0) || (score !== null && score > 0)) {
    return 'recommended'
  }

  if (fame === null || score === null) {
    return 'unknown'
  }

  return 'same'
}

function enchantRole(role: AdventureCharacter['role']) {
  if (role === 'synergy') {
    return 'dealer'
  }

  return role
}

const batchResponse = z.object({
  comparisons: z.array(
    z.object({
      serverId: z.string(),
      characterId: z.string(),
      comparison: response.nullable().catch(null)
    })
  )
})

// 캐릭터별 캐시를 유지하면서 같은 보주의 캐시 미스만 한 요청에 모은다.
const BATCH_SIZE = 6
// API의 10초 계산 제한 뒤에도 완료된 결과를 받을 시간을 둔다.
const BATCH_REQUEST_TIMEOUT_MS = 15_000
type OrbResult = z.infer<typeof response>
type Identity = Pick<AdventureCharacter, 'serverId' | 'characterId'>
type Pending = Identity & {
  signal: AbortSignal
  resolve: (value: OrbResult | null) => void
  reject: (reason: unknown) => void
}

async function requestComparisons(
  { content, orbId }: OrbSelection,
  identities: Identity[],
  refresh: boolean,
  signal?: AbortSignal
) {
  const orbIdParam = String(orbId)
  const searchParams = { content, orbId: orbIdParam, ...(refresh && { refresh: 'true' }) }
  const { comparisons } = await request('/characters/auction-orbs', batchResponse, {
    method: 'post',
    searchParams,
    json: identities,
    timeout: BATCH_REQUEST_TIMEOUT_MS,
    signal
  })

  return identities.map(
    ({ serverId, characterId }) =>
      comparisons.find((row) => row.serverId === serverId && row.characterId === characterId)
        ?.comparison ?? null
  )
}

async function compareBatch(orb: OrbSelection, batch: Pending[]) {
  const controller = new AbortController()
  function cancelIfUnused() {
    if (batch.every((item) => item.signal.aborted)) {
      controller.abort()
    }
  }
  for (const item of batch) {
    item.signal.addEventListener('abort', cancelIfUnused)
  }

  try {
    const identities = batch.map(({ serverId, characterId }) => ({ serverId, characterId }))
    const comparisons = await requestComparisons(orb, identities, false, controller.signal)
    batch.forEach((item, index) => {
      if (item.signal.aborted) {
        item.reject(item.signal.reason)
      } else {
        item.resolve(comparisons[index])
      }
    })
  } catch (error) {
    for (const item of batch) {
      item.reject(error)
    }
  } finally {
    for (const item of batch) {
      item.signal.removeEventListener('abort', cancelIfUnused)
    }
  }
}

function characterQueue(orb: OrbSelection) {
  const waiting: Pending[] = []
  let running = false

  async function drain() {
    while (waiting.length) {
      const batch = waiting.splice(0, BATCH_SIZE).filter((item) => {
        if (item.signal.aborted) {
          item.reject(item.signal.reason)

          return false
        }

        return true
      })
      if (batch.length) {
        await compareBatch(orb, batch)
      }
    }
    running = false
  }

  return ({ serverId, characterId }: AdventureCharacter, signal: AbortSignal) => {
    const { promise, resolve, reject } = Promise.withResolvers<OrbResult | null>()
    waiting.push({ serverId, characterId, signal, resolve, reject })
    if (!running) {
      running = true
      queueMicrotask(drain)
    }

    return promise
  }
}

type ComparisonTarget = OrbSelection & { effectId: string | null }

function comparisonKey({ serverId, characterId }: Identity, target: ComparisonTarget) {
  return [
    'character',
    serverId,
    characterId,
    'auction-orbs',
    target.content,
    target.orbId,
    target.effectId
  ] as const
}

type RefreshTarget = {
  identity: Identity
  queryKey: ReturnType<typeof comparisonKey>
}

async function refreshComparisons(
  cache: QueryClient,
  orb: ComparisonTarget,
  targets: RefreshTarget[]
) {
  let failed = 0
  for (let offset = 0; offset < targets.length; offset += BATCH_SIZE) {
    const batch = targets.slice(offset, offset + BATCH_SIZE)
    const identities = batch.map(({ identity }) => identity)
    let comparisons: (OrbResult | null)[]
    try {
      comparisons = await requestComparisons(orb, identities, true)
    } catch {
      failed += batch.length
      continue
    }

    const refreshed = new Set<string>()
    await Promise.all(
      batch.map(async ({ identity, queryKey }, index) => {
        const comparison = comparisons[index]
        if (comparison === null) {
          failed += 1

          return
        }

        await cache.cancelQueries({ queryKey, exact: true })
        cache.setQueryData(queryKey, comparison)
        refreshed.add(`${identity.serverId}/${identity.characterId}`)
      })
    )
    const otherOrbs: QueryFilters = {
      predicate: ({ queryKey }) =>
        queryKey[0] === 'character' &&
        queryKey[3] === 'auction-orbs' &&
        (queryKey[4] !== orb.content ||
          queryKey[5] !== orb.orbId ||
          queryKey[6] !== orb.effectId) &&
        refreshed.has(`${queryKey[1]}/${queryKey[2]}`)
    }
    // 다른 보주를 이미 열었더라도 갱신 전 값이 다시 나타나지 않게 한다.
    cache.resetQueries(otherOrbs)
  }

  return failed
}

export function useComparisons(
  refreshScope: string,
  characters: readonly AdventureCharacter[],
  orb: Orb,
  content: Content
) {
  const cache = useQueryClient()
  const orbId = orb.id
  const effectId = orb.effect?.id ?? null
  const ready = effectId !== null
  const target = { content, orbId, effectId }
  const run = useMemo(() => characterQueue({ content, orbId }), [content, orbId])
  const queries = characters.map((character) => {
    const enabled = ready && (character.role === null || orb.role === enchantRole(character.role))
    const queryKey = comparisonKey(character, target)

    return {
      queryKey,
      enabled,
      retry: false,
      refetchOnReconnect: false,
      queryFn: ({ signal }: { signal: AbortSignal }) => run(character, signal)
    }
  })
  const results = useQueries({ queries })
  const { account } = useAccountSession()
  const accountKey = ['lab', 'auction-orbs', 'refresh', account?.id] as const
  const mutationKey = [...accountKey, refreshScope, content, orbId, effectId] as const
  const refreshFilter = { mutationKey: accountKey }
  const refreshing = useIsMutating(refreshFilter) > 0
  const refresh = useMutation({
    mutationKey,
    mutationFn: (targets: RefreshTarget[]) => refreshComparisons(cache, target, targets),
    networkMode: 'always',
    retry: false
  })
  const refreshFailures = useMutationState({
    filters: { mutationKey, exact: true },
    select: ({ state }) => (typeof state.data === 'number' ? state.data : 0)
  })
  const refreshFailed = refreshFailures.at(-1) ?? 0
  const refreshTargets = queries.flatMap(({ enabled, queryKey }, index) => {
    const character = characters[index]
    const role = results[index].data?.role ?? enchantRole(character.role)

    if (!enabled || role !== orb.role) {
      return []
    }

    const { serverId, characterId } = character

    return [{ identity: { serverId, characterId }, queryKey }]
  })
  const canRefresh = refreshTargets.length > 0 && !results.some((result) => result.isFetching)

  function refreshResults() {
    if (!canRefresh || cache.isMutating(refreshFilter)) {
      return
    }

    refresh.mutate(refreshTargets)
  }

  const rows = characters.flatMap((character, index) => {
    const query = results[index]
    const data = query.data
    const actualRole = data ? data.role : enchantRole(character.role)

    if (actualRole !== null && actualRole !== orb.role) {
      return []
    }

    const change =
      ready && actualRole === orb.role
        ? data?.results.find((row) => row.id === orbId && row.effectId === effectId)
        : undefined
    const pending = query.isPending && query.isEnabled
    const category = categoryOf(change)

    return [{ character, change, category, pending }]
  })
  const recommended = rows.filter((row) => row.category === 'recommended')
  const same = rows.filter((row) => row.category === 'same')
  const unknown = rows.filter((row) => row.category === 'unknown' && !row.pending)
  const pending = rows.filter((row) => row.pending).length
  const failed = results.some((result) => result.isError)
  const comparison = { orb, ready, pending, failed, recommended, same, unknown }

  return { comparison, canRefresh, refreshing, refreshResults, refreshFailed }
}

export type Comparison = ReturnType<typeof useComparisons>['comparison']
