import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { defaultNaverOptions, type NaverOptions } from './naver-charge'
import type { ChargeTierSpec } from './package-types'

const STORAGE_KEY = 'dfragon:blog:2027-awakening:preferences:v1'

export const MAX_GOLD_RATE = 99_999
export const MAX_SALE_PRICE_GOLD = 9_999_999_999

const accountModeSchema = z.enum(['standard', 'naver'])
export type AccountMode = z.infer<typeof accountModeSchema>

const amountSchema = z.int().nonnegative()
const chargeTierFields = {
  customId: z.int().positive().optional(),
  label: z.string(),
  limit: amountSchema.nullable()
}
const percentageSchema = z.number().min(0).max(100)
const tiersSchema = z.array(
  z.union([
    z.object({ ...chargeTierFields, discount: percentageSchema }),
    z.object({ ...chargeTierFields, bonus: percentageSchema })
  ])
)
const naverOptionsSchema = z.object({
  count: z.int().min(1).max(defaultNaverOptions.accounts.length),
  accounts: z
    .array(z.object({ coupons: z.array(amountSchema), giftLimit: amountSchema.nullable() }))
    .length(defaultNaverOptions.accounts.length),
  method: z.enum(['money', 'points', 'culture']),
  tiers: tiersSchema,
  purchaseDiscount: z.number().min(0).max(99),
  conversionFee: z.number().min(0).max(99),
  moneyReward: z.number().min(0).max(2.5),
  pointsReward: z.number().min(0).max(1)
})
const preferencesSchema = z.object({
  accountMode: accountModeSchema.optional().catch(undefined),
  tiers: tiersSchema.optional().catch(undefined),
  naverOptions: naverOptionsSchema.optional().catch(undefined),
  manualRate: z.int().min(1).max(MAX_GOLD_RATE).optional().catch(undefined),
  manualPrices: z
    .array(z.tuple([z.string(), amountSchema.max(MAX_SALE_PRICE_GOLD)]))
    .transform((entries) => new Map(entries))
    .optional()
    .catch(undefined)
})

type PackagePreferences = {
  accountMode?: AccountMode
  tiers?: readonly ChargeTierSpec[]
  naverOptions?: NaverOptions
  manualRate?: number
  manualPrices?: ReadonlyMap<string, number>
}

function readPreferences(): PackagePreferences | undefined {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)

    if (saved === null) {
      return undefined
    }

    return preferencesSchema.parse(JSON.parse(saved))
  } catch {
    return undefined
  }
}

function writePreferences({ manualPrices, ...settings }: PackagePreferences) {
  try {
    const prices = manualPrices && Array.from(manualPrices)
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, manualPrices: prices }))
  } catch {
    // 저장소가 차단돼도 현재 화면에는 입력값을 적용한다.
  }
}

export function usePackagePreferences(persist: boolean) {
  const [preferences, setPreferences] = useState<PackagePreferences>()
  const restored = useRef<PackagePreferences | undefined>(undefined)

  useLayoutEffect(() => {
    if (persist) {
      restored.current = readPreferences()
      setPreferences(restored.current)
    }
  }, [persist])

  useEffect(() => {
    if (persist && preferences && preferences !== restored.current) {
      writePreferences(preferences)
    }
  }, [persist, preferences])

  return [preferences, setPreferences] as const
}
