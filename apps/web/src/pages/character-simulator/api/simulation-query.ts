import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { z } from 'zod'
import type { CharacterIdentity } from '#entities/character'
import { requestCharacterJson } from '#entities/character-detail'
import type { SimulationBody } from '#pages/character-simulator/model/simulator-draft'

// 수치를 연달아 바꾸는 동안에는 요청하지 않고 마지막 값만 계산한다.
const SIMULATION_DELAY_MS = 300

export type SimulationQueryResult<Data> =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; data: Data; calculating: boolean }>
  | Readonly<{ status: 'error' }>

function useSettledValue<Value>(value: Value): Value {
  const [settled, setSettled] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SIMULATION_DELAY_MS)

    return () => clearTimeout(timer)
  }, [value])

  return settled
}

/**
 * 바꾼 값이 멈춘 뒤 같은 본문을 `path`에 POST하고, 다음 결과를 받는 동안에는 같은 캐릭터의 직전 결과를 보인다. 요청은 끊지
 * 않고, 늦게 온 앞 요청의 응답은 그 요청의 key에만 들어가 지금 결과를 덮지 않는다. `enabled`가 false인 동안은 요청하지
 * 않는다.
 */
export function useSimulationQuery<Schema extends z.ZodType>(
  identity: CharacterIdentity,
  body: SimulationBody,
  path: string,
  schema: Schema,
  enabled = true
): SimulationQueryResult<z.output<Schema>> {
  const settledBody = useSettledValue(body)
  const queryKey = ['character', identity.serverId, identity.characterId, path, settledBody]
  const { data, isError, isPlaceholderData } = useQuery({
    queryKey,
    queryFn: () =>
      requestCharacterJson(identity, path, schema, { method: 'post', json: settledBody }),
    // 막아 둔 요청을 풀 때 본문이 함께 바뀌었으면, 멈추기 전의 본문으로 먼저 요청하지 않고 멈춘 뒤에 한 번만 요청한다.
    enabled: enabled && settledBody === body,
    placeholderData: (previous, previousQuery) => {
      const [, serverId, characterId] = previousQuery?.queryKey ?? []

      if (serverId !== identity.serverId || characterId !== identity.characterId) {
        return undefined
      }

      return previous
    }
  })

  if (isError) {
    return { status: 'error' }
  }

  if (data === undefined) {
    return { status: 'loading' }
  }

  const calculating = isPlaceholderData || settledBody !== body

  return { status: 'success', data, calculating }
}
