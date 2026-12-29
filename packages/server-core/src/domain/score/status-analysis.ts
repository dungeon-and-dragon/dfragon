import { z } from 'zod'

const nullableNumber = z.number().nullable()
const crit = z.object({ physical: nullableNumber, magical: nullableNumber })
const cooldown = z.object({
  value: z.number(),
  reduction: nullableNumber,
  recovery: nullableNumber,
  purify: nullableNumber,
  corrupt: nullableNumber
})
const speed = z
  .object({
    value: z.number(),
    normal: nullableNumber,
    awakening: nullableNumber
  })
  .nullable()
const combat = z.object({
  crit,
  cooldown: cooldown.nullable(),
  speeds: z.object({ attack: speed, casting: speed, move: speed })
})
const gain = z.object({ solo: z.number(), party: z.number() })
const efficiency = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('dealer'),
    mainStat: z.string().nullable(),
    dungeonElement: z.int().nonnegative(),
    mainStatGain: gain,
    attackGain: gain,
    elementDamage: z.number(),
    elementGains: z.array(z.number()).length(1000)
  }),
  z.object({
    role: z.literal('buffer'),
    mainStat: z.string(),
    buffScoreGain: z.number(),
    buffScoreDelta: z.int()
  })
])

export const statusAnalysisSchema = z.object({
  dungeonCrit: crit,
  efficiency: efficiency.nullable(),
  combat,
  solo: combat.nullable(),
  element: z
    .object({
      names: z
        .array(z.enum(['화', '수', '명', '암']))
        .min(1)
        .max(4)
        .refine((names) => new Set(names).size === names.length),
      value: z.number()
    })
    .nullable()
})

export type StatusAnalysis = z.infer<typeof statusAnalysisSchema>
