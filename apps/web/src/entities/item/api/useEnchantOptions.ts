import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import { LAB_ITEM_TIERS, SLOT_ITEM_CATEGORIES } from '@dfragon/lib/lab-items'
import { AVATAR_EMBLEM_COLORS } from '@dfragon/lib/avatar-presets'
import {
  ARTIFACT_RARITIES,
  ARTIFACT_SLOT_COLORS,
  PLATINUM_USAGES,
  SIMULATOR_CATALOG_STATUSES,
  simulatorCatalogOptionId,
  simulatorCatalogScopeSchema
} from '@dfragon/lib/simulator-catalog'
import { z } from 'zod'
import { createJsonRequest } from '#shared/api/json-request'
import { API_BASE_URL, BROWSER_API_PATH, dfragonHttp } from '#shared/api/dfragon-api'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'

export const ENCHANT_OPTIONS_PATH = '/lab/enchant-options'

// API는 자기 origin 기준 경로를 주므로, 브라우저가 여는 같은 origin의 API 경로를 붙인다.
function browserApiUrl(path: string | null): string | null {
  if (path === null) {
    return null
  }

  return `${BROWSER_API_PATH}${path}`
}

const currencyCostSchema = z
  .object({
    currencyName: z.string(),
    description: z.string().nullable(),
    count: z.number().int().positive(),
    iconPath: z.string()
  })
  .transform(({ currencyName, count, iconPath }) => {
    const iconUrl = `${BROWSER_API_PATH}${iconPath}`

    return { currencyName, count, iconUrl }
  })

const cardSchema = z
  .object({
    itemName: z.string(),
    itemId: z.string().nullable(),
    itemRarity: z.string().nullable(),
    iconPath: z.string().nullable(),
    unitPrice: z.number().int().positive().nullable(),
    cost: currencyCostSchema.nullable()
  })
  .transform(({ iconPath, ...card }) => {
    const iconUrl = browserApiUrl(iconPath)

    return { ...card, iconUrl }
  })

const slotItemCardSchema = z
  .object({
    itemName: z.string(),
    gameItemName: z.string(),
    lastSale: z
      .object({ unitPrice: z.number().int().positive(), soldAt: z.iso.datetime({ local: true }) })
      .optional(),
    itemId: z.string().nullable(),
    itemRarity: z.string().nullable(),
    iconPath: z.string().nullable(),
    unitPrice: z.number().int().positive().nullable(),
    cost: currencyCostSchema.nullable()
  })
  .transform(({ iconPath, ...card }) => {
    const iconUrl = browserApiUrl(iconPath)

    return { ...card, iconUrl }
  })

const catalogOptionSchema = z.object({
  id: simulatorCatalogOptionId,
  itemId: simulatorCatalogScopeSchema.shape.jobId.removeDefault(),
  itemName: z.string().nullable(),
  itemRarity: z.string(),
  status: z.enum(SIMULATOR_CATALOG_STATUSES)
})
const scopedCatalogOptionSchema = catalogOptionSchema.extend(
  simulatorCatalogScopeSchema.pick({ jobId: true, jobGrowId: true, role: true, mainStat: true })
    .shape
)
const artifactOptionsSchema = z.record(
  z.enum(ARTIFACT_SLOT_COLORS),
  z.array(catalogOptionSchema.extend({ itemRarity: z.enum(ARTIFACT_RARITIES) }))
)
const simulatorCatalogSchema = z.object({
  emblems: z.record(z.enum(AVATAR_EMBLEM_COLORS), z.array(scopedCatalogOptionSchema)),
  platinum: z.record(z.enum(PLATINUM_USAGES), z.array(scopedCatalogOptionSchema)),
  artifacts: artifactOptionsSchema,
  hiddenArtifacts: artifactOptionsSchema.optional()
})

export const enchantOptionsSchema = z.object({
  slots: z.array(
    z.object({
      slotId: z.enum(ENCHANT_GRADE_SLOTS),
      role: z.enum(['dealer', 'buffer']),
      tiers: z.array(
        z.object({
          tier: z.enum(LAB_ITEM_TIERS),
          options: z.array(
            z.object({
              id: z.string(),
              display: z.array(
                z.object({ name: z.string(), value: z.union([z.number(), z.string()]) })
              ),
              skillLevel: z.number().int().positive().nullable(),
              cards: z.array(cardSchema).min(1)
            })
          )
        })
      )
    })
  ),
  slotItems: z.array(
    z.object({
      category: z.enum(SLOT_ITEM_CATEGORIES),
      tiers: z.array(
        z.object({
          tier: z.enum(LAB_ITEM_TIERS),
          options: z.array(z.object({ id: z.string(), cards: z.array(slotItemCardSchema).min(1) }))
        })
      )
    })
  ),
  simulatorCatalog: simulatorCatalogSchema.default(() => ({
    emblems: { 붉은빛: [], 노란빛: [], 녹색빛: [], 푸른빛: [], 다색: [] },
    platinum: { normal: [], buff: [] },
    artifacts: { RED: [], BLUE: [], GREEN: [] }
  }))
})

export type EnchantOptionsResponse = z.input<typeof enchantOptionsSchema>
export type EnchantOptions = z.output<typeof enchantOptionsSchema>
export type LabEnchantOption = EnchantOptions['slots'][number]['tiers'][number]['options'][number]
export type LabEnchantCard = LabEnchantOption['cards'][number]
export type LabSlotItemOption =
  EnchantOptions['slotItems'][number]['tiers'][number]['options'][number]
export type LabSlotItemCard = LabSlotItemOption['cards'][number]

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)

function requestEnchantOptions(): Promise<EnchantOptions> {
  return requestJson(ENCHANT_OPTIONS_PATH, enchantOptionsSchema, {
    searchParams: { includeRareArtifacts: 'true' }
  })
}

export const enchantOptionsQuery = {
  queryKey: ['lab-enchant-options'],
  queryFn: requestEnchantOptions
} as const

export function useEnchantOptions({ freshOnMount = false } = {}): LoadedResult<EnchantOptions> {
  return useLoadedResult(enchantOptionsQuery.queryKey, enchantOptionsQuery.queryFn, {
    freshOnMount
  })
}
