import type { PackageAction, PackageDefinition } from '@dfragon/lib/package-analysis'

export type PackageItemData = {
  name: string
  iconUrl: string
  typeDetail: string
  status: { name: string; value: string }[]
  rarity?: string
  availableLevel?: number
}

type ItemRow = { item: PackageItemData; label: string }

export type PackageArticle = {
  revision: string
  saleEndsAt: string
  fetchedAt: string
  definition: PackageDefinition
  tiers: { discount: number; limit: number }[]
  rate: number
  fee: number
  defaultRoute: string
  routes: (ItemRow & { value: string; actions: PackageAction[] })[]
  market: (ItemRow & { marketId: string; lowest: number; sold: number | null })[]
  rewards: (ItemRow & { id: string; gold: number })[]
  purchaseItems: PackageItemData[]
}
