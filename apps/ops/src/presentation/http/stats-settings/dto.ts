import { statsSettingsSchema } from '@dfragon/lib/stats-settings'
import { z } from 'zod'

const timestamp = z.iso.datetime({ offset: true }).transform((value) => new Date(value))

export const changeBody = z
  .looseObject({ lastPatchStartedAt: timestamp, updatedAt: timestamp.nullable() })
  .pipe(statsSettingsSchema.safeExtend({ updatedAt: z.date().nullable() }).strict())
