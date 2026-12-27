import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)
const OATH_SET_ID_PATTERN = /^[0-9]+$/
const oathId = z.string().regex(OATH_SET_ID_PATTERN)
const choiceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.enum(['equipmentSet', 'weapon', 'uniqueItem']),
    id: z.string().min(1),
    option: z.null()
  }),
  z.object({ kind: z.literal('oathSet'), id: oathId, option: z.null() }),
  z.object({ kind: z.literal('oathOption'), id: oathId, option: z.string().min(1) })
])
const responseSchema = z.object({ choices: z.array(choiceSchema) })

export type FilterVisibilityChoice = z.infer<typeof choiceSchema>
export type IsFilterChoicePublic = (
  kind: FilterVisibilityChoice['kind'],
  id: string,
  option?: string
) => boolean

const noPublicChoices: IsFilterChoicePublic = () => false

function choiceKey(
  kind: FilterVisibilityChoice['kind'],
  id: string,
  option: string | null
): string {
  return JSON.stringify([kind, id, option])
}

function publicChoiceLookup({ choices }: z.infer<typeof responseSchema>): IsFilterChoicePublic {
  const keys = new Set(choices.map(({ kind, id, option }) => choiceKey(kind, id, option)))

  return (kind, id, option) => keys.has(choiceKey(kind, id, option ?? null))
}

export function useFilterVisibility(): IsFilterChoicePublic {
  const { data, isSuccess, fetchStatus } = useQuery({
    queryKey: ['ranking-filter-visibility'],
    queryFn: ({ signal }) => requestJson('/rankings/filter-visibility', responseSchema, { signal }),
    select: publicChoiceLookup,
    staleTime: 0
  })

  if (isSuccess && fetchStatus === 'idle') {
    return data
  }

  return noPublicChoices
}
