import { isNonblankString, isRecord } from '@dfragon/lib/utils/shape-check'
import { CHARACTER_ID_PATTERN } from '#domain/character-identity.js'
import type { CharacterPayload } from '#domain/character-detail/index.js'

export const CATALOG_LIMITS = {
  maximumBatchKeys: 15,
  maximumReferencesPerLoad: 128
} as const

export interface CatalogDetail {
  data: CharacterPayload | null
  fetchedAt: string | null
  status: 'fresh' | 'unavailable'
}

export function isCatalogId(value: unknown): value is string {
  return typeof value === 'string' && CHARACTER_ID_PATTERN.test(value)
}

export function isCatalogPayload(value: unknown, itemId: string): value is CharacterPayload {
  return isRecord(value) && value.itemId === itemId && isNonblankString(value.itemName)
}

export const unavailableDetail: CatalogDetail = {
  data: null,
  fetchedAt: null,
  status: 'unavailable'
}
