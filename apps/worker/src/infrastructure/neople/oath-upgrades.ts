import { z } from 'zod'
import type { ParseOathUpgrades } from '#application/ranking-stats/ports.js'

// 묵언의 진의를 하나도 열지 않은 캐릭터는 oathUpgrade나 options가 없다.
const oathUpgradeSchema = z.looseObject({
  oath: z
    .looseObject({
      info: z
        .looseObject({
          oathUpgrade: z
            .looseObject({
              options: z
                .array(
                  z.looseObject({
                    optionName: z
                      .string()
                      .nullish()
                      .transform((value) => value || null)
                  })
                )
                .nullish()
            })
            .nullish()
        })
        .nullish()
    })
    .nullish()
})

export const parseOathUpgrades: ParseOathUpgrades = (payload) => {
  const parsed = oathUpgradeSchema.safeParse(payload)

  if (!parsed.success) {
    return undefined
  }

  const options = parsed.data.oath?.info?.oathUpgrade?.options ?? []

  return options.map(({ optionName }) => optionName)
}
