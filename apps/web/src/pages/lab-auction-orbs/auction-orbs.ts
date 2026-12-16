import { useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { z } from 'zod'
import type { AdventureCharacter } from '#entities/adventure-guild'
import { requestCharacterJson } from '#entities/character-detail'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'
import { useLoadedResult } from '#shared/lib/useLoadedResult'

export const CONTENTS = [
  { value: 'michaela', label: '미카엘라' },
  { value: 'diregie', label: '디레지에' },
  { value: 'antienbi', label: '아포칼립스' }
] as const
export const KINDS = [
  { value: 'hard', label: '하드' },
  { value: 'normal', label: '콘텐츠 일반' },
  { value: 'special', label: '콘텐츠 특별' },
  { value: 'event', label: '하드 이벤트' }
] as const
export type Content = (typeof CONTENTS)[number]['value']
export type Kind = (typeof KINDS)[number]['value']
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
  effect: effect.nullable()
})
const catalog = z.object({ orbs: z.array(orbSchema) })
const metric = z.object({ baseline: z.number().nullable(), simulated: z.number().nullable() })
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
  score: metric,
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
export function useCatalog() {
  return useLoadedResult(['lab', 'auction-orbs'], () => request('/lab/auction-orbs', catalog))
}

export function available(orb: Orb, content: Content, kind: Kind) {
  return orb.sources.find((item) => item.content === content && item.kind === kind)
}

function difference({ baseline, simulated }: Change['score']): number | null {
  if (baseline === null || simulated === null) {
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

// 캐릭터가 많은 모험단도 한 화면에서 점수 worker의 대기열을 모두 채우지 않게 한다.
const MAX_PARALLEL = 6
function characterQueue() {
  let active = 0
  const waiting: (() => void)[] = []

  return async function run<T>(signal: AbortSignal, load: () => Promise<T>): Promise<T> {
    if (active >= MAX_PARALLEL) {
      await new Promise<void>((resolve) => waiting.push(resolve))
    } else {
      active++
    }

    try {
      signal.throwIfAborted()

      return await load()
    } finally {
      const resume = waiting.shift()
      if (resume) {
        resume()
      } else {
        active--
      }
    }
  }
}

export function useComparisons(
  characters: readonly AdventureCharacter[],
  orbs: Orb[],
  content: Content,
  kind: Kind
) {
  const [run] = useState(characterQueue)
  const known = orbs.filter((orb) => orb.effect !== null)
  const effects = known.map((orb) => [orb.id, orb.effect?.id])
  const queries = characters.map((character) => {
    const enabled = known.some(
      (orb) => character.role === null || orb.role === enchantRole(character.role)
    )
    const queryKey = [
      'character',
      character.serverId,
      character.characterId,
      'auction-orbs',
      content,
      kind,
      effects
    ]

    return {
      queryKey,
      enabled,
      retry: false,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        run(signal, () =>
          requestCharacterJson(character, '/auction-orbs', response, {
            searchParams: { content, kind },
            signal
          })
        )
    }
  })
  const results = useQueries({ queries })

  return orbs.map((orb) => {
    const ready = orb.effect !== null
    const rows = characters.flatMap((character, index) => {
      const query = results[index]
      const data = query.isError ? undefined : query.data
      const actualRole = data ? data.role : enchantRole(character.role)
      if (actualRole !== null && actualRole !== orb.role) {
        return []
      }

      const change =
        ready && actualRole === orb.role
          ? data?.results.find((row) => row.id === orb.id && row.effectId === orb.effect?.id)
          : undefined
      const pending = ready && query.isPending && query.isEnabled
      const category = categoryOf(change)

      return [{ character, change, category, pending, fetchedAt: data?.fetchedAt }]
    })
    const recommended = rows.filter((row) => row.category === 'recommended')
    const same = rows.filter((row) => row.category === 'same')
    const unknown = rows.filter((row) => row.category === 'unknown' && !row.pending)
    const pending = rows.filter((row) => row.pending).length

    return { orb, ready, pending, recommended, same, unknown }
  })
}

export type Comparison = ReturnType<typeof useComparisons>[number]
