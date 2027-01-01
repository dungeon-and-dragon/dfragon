import type { PackageAction, PackageDefinition } from '@dfragon/lib/package-analysis'
import type { PackageItemData } from '#entities/blog'
import type { NaverPlan } from './naver-charge'

export type ChargeTierSpec = Readonly<{
  label: string
  discount: number
  limit: number | null
}>

export type StandardPlan = Readonly<{
  rows: readonly (ChargeTierSpec & { applied: number; saved: number })[]
  remainder: number
}>

export type PackageStatusTone = 'neutral' | 'warning' | 'success'

export type PackageBadgeTone = 'neutral' | 'signal' | 'warning' | 'success'

export type PackageTraitBadge = Readonly<{
  label: string
  tone: PackageBadgeTone
}>

export type PackageRouteSpec = Readonly<{
  value: string
  label: string
  iconLabel?: string
  composition: string
  item: PackageItemData
  actions?: readonly PackageAction[]
  noteBadge?: PackageTraitBadge
}>

export type PackageMarketSpec = Readonly<{
  marketId: string
  label: string
  detail: string
  item: PackageItemData
  lowest: number | null
  sold: number | null
  traits?: readonly PackageTraitBadge[]
}>

export type PackageRoundSpec = Readonly<{
  purchase: number
  rewardName: string
  premiumCoins: number | null
  item: PackageItemData
  milestoneBadge?: PackageTraitBadge
}>

export type PackageRepeatRoundSpec = Readonly<{
  label: string
  premiumCoins: number | null
}>

export type PackageRewardSpec = Readonly<{
  id: string
  purchase: number
  label: string
  item: PackageItemData
  gold: number | null
}>

export type PackageSourceLink = Readonly<{
  label: string
  href: string
}>

export type PackageBasisItem = Readonly<{
  label: string
  value: string
  statusTone?: PackageStatusTone
  links?: readonly PackageSourceLink[]
}>

export type PackageMilestoneSpec = Readonly<{
  tag: string
  rewardName: string
  meta: string
  item: PackageItemData
  replacementGold: number | null
  replacementPending?: boolean
}>

export type PackageBlogSpec = Readonly<{
  id: string
  slug: string
  title: string
  lead: string
  publishedAt: string
  salePeriod: string
  statusLabel: string
  statusTone: PackageStatusTone
  marketReference: string
  priceSera: number
  purchaseCount: number
  tiers: readonly ChargeTierSpec[]
  rate: number
  fee: number
  definition?: PackageDefinition
  fetchedAt?: string
  milestones: readonly PackageMilestoneSpec[]
  routes: readonly PackageRouteSpec[]
  market: readonly PackageMarketSpec[]
  rounds: readonly PackageRoundSpec[]
  repeatRound: PackageRepeatRoundSpec
  rewards: readonly PackageRewardSpec[]
  basis: readonly PackageBasisItem[]
}>

export type ComputedRoute = Readonly<{
  value: string
  label: string
  iconLabel?: string
  composition: string
  item: PackageItemData
  noteBadge?: PackageTraitBadge
  netGold: number | null
  recoveryBps: number | null
  cost: number | null
  listPrice: number
  payment: number
  isLowestCost: boolean
  rounds: readonly ComputedRound[]
  replacementGold: number | null
  equivalentWon: number | null
  savingsWon: number | null
}>

export type ComputedRound = Readonly<{
  purchase: number
  rewardName: string
  premiumCoins: number | null
  item: PackageItemData
  milestoneBadge?: PackageTraitBadge
  payment: number
  paidTotal: number
  recoveredWon: number | null
  additionalCost: number | null
  cumulativeCost: number | null
}>

export type ComputedPackage = Readonly<{
  standard?: StandardPlan
  naver?: NaverPlan
  listPrice: number
  payment: number
  saved: number
  effectiveDiscount: number
  routes: readonly ComputedRoute[]
  active: ComputedRoute
}>
