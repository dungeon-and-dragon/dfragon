import { z } from 'zod'
import type { ContentClearSettingSummary } from '#application/content-clear-settings/index.js'

export const changeBody = z
  .object({
    shown: z.boolean().optional(),
    scoreBandMinPopulation: z.int32().nonnegative().optional()
  })
  .strict()
  .refine(
    ({ shown, scoreBandMinPopulation }) =>
      shown !== undefined || scoreBandMinPopulation !== undefined
  )

export type ChangeBody = z.infer<typeof changeBody>

export type ContentClearSettingListResponse = {
  contents: ContentClearSettingSummary[]
}

export function toContentClearSettingListResponse(
  contents: readonly ContentClearSettingSummary[]
): ContentClearSettingListResponse {
  return { contents: [...contents] }
}
