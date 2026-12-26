import type { PatchSkillVisibility } from '@dfragon/lib/patch-skills'
import { z } from 'zod'
import { archiveJobVisibilityPath } from '#shared/api/archive-path'
import { requestArchive } from '#shared/api/archive-request'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'

const patchSkillVisibilitySchema = z.object({
  hidden: z.array(z.string()),
  shown: z.array(z.string())
})

type PatchSkillGrow = Readonly<{ jobId: string; jobGrowId: string }>

export function usePatchSkillVisibility(grow: PatchSkillGrow): LoadedResult<PatchSkillVisibility> {
  const path = archiveJobVisibilityPath(grow)

  return useLoadedResult(['archive', path], () => requestArchive(path, patchSkillVisibilitySchema))
}
