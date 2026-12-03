import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'
import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'

export const PATCH_SKILL_VISIBILITY_PATH = '/stats/skills/patch-visibility'

const patchSkillVisibilitySchema = z.object({
  hidden: z.array(z.string()),
  shown: z.array(z.string())
})

type PatchSkillGrow = Readonly<{ jobId: string; jobGrowId: string }>

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)

function patchSkillVisibilityQueryKey({ jobId, jobGrowId }: PatchSkillGrow) {
  return ['patch-skill-visibility', jobId, jobGrowId] as const
}

function requestPatchSkillVisibility({
  jobId,
  jobGrowId
}: PatchSkillGrow): Promise<PatchSkillVisibility> {
  return requestJson(PATCH_SKILL_VISIBILITY_PATH, patchSkillVisibilitySchema, {
    searchParams: { jobId, jobGrowId }
  })
}

export function patchSkillVisibilityQuery(grow: PatchSkillGrow) {
  const queryKey = patchSkillVisibilityQueryKey(grow)

  return queryOptions({ queryKey, queryFn: () => requestPatchSkillVisibility(grow) })
}

export function usePatchSkillVisibility(grow: PatchSkillGrow): LoadedResult<PatchSkillVisibility> {
  return useLoadedResult(patchSkillVisibilityQueryKey(grow), () =>
    requestPatchSkillVisibility(grow)
  )
}
