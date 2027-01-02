import {
  simulatorCatalogItemSchema,
  type SimulatorCatalogItemInput
} from '@dfragon/lib/simulator-catalog'
import { sitePostDetail } from '@dfragon/lib/site-posts'
import { ENCHANT_GRADE_SLOTS } from '@dfragon/lib/enchant-grades'
import { LAB_ITEM_CATEGORIES, LAB_ITEM_TIERS } from '@dfragon/lib/lab-items'
import { PROFESSION_RECIPE_KEY_PATTERN } from '@dfragon/lib/professions'
import { statsSettingsSchema } from '@dfragon/lib/stats-settings'
import { z } from 'zod'

const timestamp = z.iso.datetime().transform((value) => new Date(value))
const count = z.int().nonnegative()

export const runTriggerSchema = z.enum(['schedule', 'catchup', 'manual'])
export const runStatusSchema = z.enum([
  'requested',
  'running',
  'succeeded',
  'failed',
  'interrupted'
])

const runSchema = z.object({
  id: z.int().positive(),
  trigger: runTriggerSchema,
  status: runStatusSchema,
  requestedAt: timestamp,
  startedAt: timestamp.nullable(),
  finishedAt: timestamp.nullable(),
  progress: z.object({ done: count, total: count.nullable() }).nullable(),
  summary: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .nullable(),
  error: z.array(z.object({ name: z.string(), code: z.string().optional() })).nullable()
})

// worker가 zod 인자 schema를 z.toJSONSchema로 바꿔 올린다. 입력 칸을 그리는 데 쓰는 키만 읽는다.
const argFieldSchema = z.object({
  type: z.string().optional(),
  enum: z.array(z.union([z.string(), z.number()])).optional()
})

const argsSchemaSchema = z.object({
  properties: z.record(z.string(), argFieldSchema).optional(),
  required: z.array(z.string()).optional()
})

const jobSchema = z.object({
  name: z.string().min(1),
  displayName: z.string(),
  description: z.string(),
  schedule: z.string().nullable(),
  paused: z.boolean(),
  nextRunAt: timestamp.nullable(),
  argsSchema: argsSchemaSchema,
  delayMinutes: count,
  neopleApi: z.object({ group: z.string(), endpoints: z.array(z.string()) }).nullable(),
  activeRun: runSchema.nullable(),
  lastFinishedRun: runSchema.nullable()
})

export const jobListSchema = z.object({
  workerSeenAt: timestamp.nullable(),
  jobs: z.array(jobSchema)
})

export const memberListSchema = z.object({
  members: z.array(
    z.object({
      id: z.string().min(1),
      displayName: z.string(),
      username: z.string(),
      adventureCount: count,
      adventureNames: z.array(z.string()),
      joinedAt: timestamp
    })
  ),
  total: count
})

export const runPageSchema = z.object({
  runs: z.array(runSchema.extend({ jobName: z.string() })),
  nextBefore: z.int().positive().nullable()
})

export const runRequestSchema = z.object({ id: z.int().positive() })

export const queueListSchema = z.object({
  queues: z.array(z.object({ name: z.string(), waiting: count, running: count }))
})

export const collectionSchema = z.object({
  waiting: count,
  oldestQueuedAt: timestamp.nullable(),
  failures: z.array(z.object({ failure: z.string(), count, lastAttemptedAt: timestamp.nullable() }))
})

export const requeueSchema = z.object({ requeued: count })

export const statsSettingSchema = z.object({
  ...statsSettingsSchema.shape,
  lastPatchStartedAt: timestamp,
  updatedAt: timestamp.nullable()
})
export type StatsSetting = z.infer<typeof statsSettingSchema>

const contentClearSettingSchema = z.object({
  id: z.string(),
  kind: z.enum(['raid', 'challenge', 'legion']),
  name: z.string(),
  shown: z.boolean(),
  scoreBandMinPopulation: z.int().nonnegative()
})

export const contentClearSettingListSchema = z.object({
  contents: z.array(contentClearSettingSchema)
})

const labItemCostSchema = z.object({ currencyId: z.int().positive(), count: z.int().positive() })

const labItemSchema = z.object({ itemName: z.string(), cost: labItemCostSchema.nullable() })

const labItemGroupSchema = z.object({
  category: z.string(),
  role: z.string(),
  tier: z.string(),
  items: z.array(labItemSchema)
})

export const labItemListSchema = z.object({ groups: z.array(labItemGroupSchema) })

const labCurrencySchema = z.object({
  id: z.int().positive(),
  name: z.string(),
  description: z.string().nullable(),
  updatedAt: timestamp
})

export const labCurrencyListSchema = z.object({ currencies: z.array(labCurrencySchema) })

const labItemCardSchema = z.object({
  slots: z.array(z.string()),
  enchants: z.array(
    z.object({
      upgrade: z.int(),
      status: z.array(z.object({ name: z.string(), value: z.string() }))
    })
  )
})

const labItemDetailSchema = z.object({
  itemName: z.string(),
  description: z.string().nullable(),
  itemRarity: z.string().nullable(),
  itemTypeDetail: z.string().nullable(),
  availableLevel: z.int().nullable(),
  fame: z.int().nullable(),
  card: labItemCardSchema.nullable(),
  hasIcon: z.boolean(),
  updatedAt: timestamp
})

export const labItemDetailListSchema = z.object({ details: z.array(labItemDetailSchema) })

export const labCurrencyAdditionSchema = z.object({ id: z.int().positive() })

const statusLineSchema = z.object({ name: z.string(), value: z.string() })

const labCandidateSchema = z.object({
  itemName: z.string(),
  kind: z.enum(['TITLE', 'CREATURE', 'AURA', 'ENCHANT']),
  categories: z.array(z.enum(LAB_ITEM_CATEGORIES)),
  itemRarity: z.string().nullable(),
  fame: z.int().nullable(),
  availableLevel: z.int().nullable(),
  itemTypeDetail: z.string().nullable(),
  options: z.array(statusLineSchema),
  buffLines: z.array(z.string()),
  card: labItemCardSchema.nullable(),
  description: z.string().nullable(),
  hasIcon: z.boolean(),
  iconUpdatedAt: timestamp.nullable(),
  unitPrice: z.number().nullable(),
  previousPrice: z.object({ unitPrice: z.number().nullable() }).nullable(),
  wearCount: z.int().nullable(),
  wearCountedAt: timestamp.nullable(),
  priceItemName: z.string(),
  recommendedTier: z.enum(LAB_ITEM_TIERS).nullable(),
  badge: z.enum(['미조회', '검색 없음', '매물 없음']).nullable()
})

export const labCandidateListSchema = z.object({ candidates: z.array(labCandidateSchema) })

const priceHistoryEntrySchema = z.object({
  id: z.int(),
  unitPrice: z.number().nullable(),
  checkedAt: timestamp
})

export const labCandidatePriceHistorySchema = z.object({
  history: z.array(priceHistoryEntrySchema)
})

const labCandidateExclusionSchema = z.object({ itemName: z.string(), excludedAt: timestamp })

export const labCandidateExclusionListSchema = z.object({
  exclusions: z.array(labCandidateExclusionSchema)
})

const adoptionRate = z.number().nonnegative()

const patchSkillSchema = z.object({
  name: z.string(),
  before: adoptionRate,
  after: adoptionRate,
  defaultShown: z.boolean(),
  shown: z.boolean(),
  highestLevel: count,
  levelCap: z.int().positive().nullable()
})

export const patchSkillListSchema = z.object({
  sampleSizes: z.object({ before: count, after: count }),
  skills: z.array(patchSkillSchema)
})

// 스킬 창 데이터는 운영 app이 아니라 edge가 /skilltab/ 아래에 내는 파일이고, 운영 화면은 아이콘과 습득 레벨만 읽는다.
export const skillWindowIndexSchema = z.object({
  jobs: z.array(z.object({ jobName: z.string(), file: z.string() }))
})

const skillWindowSkillSchema = z.object({
  // 게임 데이터의 이름 끝에 공백이 붙은 스킬이 있어(마창사의 `어비셜 인베이더 `) 집계의 스킬 이름과 이어지도록 뗀다.
  name: z.string().trim(),
  requiredLevel: z.int().nullable(),
  icon: z.object({ x: z.int(), y: z.int() })
})

const skillWindowAdvancementSchema = z.object({
  growtype: z.int(),
  name: z.string(),
  awakeningNames: z.array(z.string()),
  slots: z.array(z.object({ skillId: z.int() }))
})

export const skillWindowJobSchema = z.object({
  jobName: z.string(),
  sprite: z.string(),
  advancements: z.array(skillWindowAdvancementSchema),
  skills: z.record(z.string(), skillWindowSkillSchema)
})

export const failureSchema = z.object({ error: z.object({ code: z.string() }) })

export type RunTrigger = z.infer<typeof runTriggerSchema>
export type RunStatus = z.infer<typeof runStatusSchema>
export type Run = z.infer<typeof runSchema>
export type ArgField = z.infer<typeof argFieldSchema>
export type Job = z.infer<typeof jobSchema>
export type JobList = z.infer<typeof jobListSchema>
export type MemberList = z.infer<typeof memberListSchema>
export type RunPage = z.infer<typeof runPageSchema>
export type QueueList = z.infer<typeof queueListSchema>
export type Collection = z.infer<typeof collectionSchema>
export type ContentClearSetting = z.infer<typeof contentClearSettingSchema>
export type ContentClearSettingList = z.infer<typeof contentClearSettingListSchema>
export type LabItemCost = z.infer<typeof labItemCostSchema>
export type LabItem = z.infer<typeof labItemSchema>
export type LabItemGroup = z.infer<typeof labItemGroupSchema>
export type LabCurrency = z.infer<typeof labCurrencySchema>
export type LabCurrencyList = z.infer<typeof labCurrencyListSchema>
export type LabItemCard = z.infer<typeof labItemCardSchema>
export type LabItemDetail = z.infer<typeof labItemDetailSchema>
export type LabItemDetailList = z.infer<typeof labItemDetailListSchema>
export type LabItemList = z.infer<typeof labItemListSchema>
export type LabCandidate = z.infer<typeof labCandidateSchema>
export type LabCandidateKind = LabCandidate['kind']
export type LabCandidateBadge = NonNullable<LabCandidate['badge']>
export type LabCandidateList = z.infer<typeof labCandidateListSchema>
export type PriceHistoryEntry = z.infer<typeof priceHistoryEntrySchema>
export type LabCandidatePriceHistory = z.infer<typeof labCandidatePriceHistorySchema>
export type LabCandidateExclusion = z.infer<typeof labCandidateExclusionSchema>
export type LabCandidateExclusionList = z.infer<typeof labCandidateExclusionListSchema>
export type PatchSkill = z.infer<typeof patchSkillSchema>
export type PatchSkillList = z.infer<typeof patchSkillListSchema>
export type SkillWindowJob = z.infer<typeof skillWindowJobSchema>

export const ORB_CONTENTS = ['michaela', 'diregie', 'antienbi'] as const
export const AUCTION_KINDS = ['normal', 'special', 'hard', 'event'] as const
const sourceSchema = z.object({
  content: z.enum(ORB_CONTENTS),
  kind: z.enum(AUCTION_KINDS),
  stage: z.enum(['unknown', 'max']).transform(() => 'max' as const),
  startsOn: z.iso.date().nullable(),
  endsOn: z.iso.date().nullable()
})
export const savedOrbSchema = z.object({ id: z.int().positive() })
const auctionOrbSchema = savedOrbSchema.extend({
  name: z.string(),
  itemId: z.string().nullable(),
  icon: z.string().nullable(),
  cardName: z.string(),
  slot: z.enum(ENCHANT_GRADE_SLOTS),
  role: z.enum(['dealer', 'buffer']),
  sources: z.array(sourceSchema).min(1)
})
export const auctionOrbsSchema = z.object({ orbs: z.array(auctionOrbSchema) })
export type AuctionOrb = z.infer<typeof auctionOrbSchema>
export type OrbSource = z.infer<typeof sourceSchema>
export type OrbDraft = Omit<AuctionOrb, 'id' | 'icon'> & { id: number | null; icon?: string }

export const professionRecipeSchema = z.object({
  recipeKey: z.string().regex(PROFESSION_RECIPE_KEY_PATTERN),
  shown: z.boolean(),
  updatedAt: timestamp
})
export const professionRecipeListSchema = z.object({ recipes: z.array(professionRecipeSchema) })
export type ProfessionRecipeVisibility = z.infer<typeof professionRecipeSchema>
export type ProfessionRecipeList = z.infer<typeof professionRecipeListSchema>

export const SEARCH_FILTER_KINDS = [
  'equipmentSet',
  'weapon',
  'uniqueItem',
  'oathSet',
  'oathOption'
] as const

export const searchFilterVisibilitySchema = z.object({
  kind: z.enum(SEARCH_FILTER_KINDS),
  id: z.string(),
  option: z.string().nullable(),
  shown: z.boolean()
})
const searchFilterChoiceSchema = searchFilterVisibilitySchema.extend({
  name: z.string(),
  slotId: z.string().nullable(),
  typeDetail: z.string().nullable(),
  rarity: z.string().nullable(),
  level: z.int().nullable(),
  count: z.int().nonnegative()
})
export const searchFilterChoicesSchema = z.object({ choices: z.array(searchFilterChoiceSchema) })
export type SearchFilterVisibility = z.infer<typeof searchFilterVisibilitySchema>
export type SearchFilterChoice = z.infer<typeof searchFilterChoiceSchema>
export type SearchFilterChoices = z.infer<typeof searchFilterChoicesSchema>

export const managedPostSchema = sitePostDetail.extend({
  id: z.int().positive(),
  version: z.int().positive(),
  shown: z.boolean()
})
export type ManagedPost = z.infer<typeof managedPostSchema>
const postRow = managedPostSchema.pick({
  id: true,
  kind: true,
  title: true,
  slug: true,
  publishedAt: true,
  version: true,
  shown: true
})
export type PostRow = z.infer<typeof postRow>
export const postListSchema = z.object({ posts: z.array(postRow) })

export const simulatorCatalogSchema = z.object({ items: z.array(simulatorCatalogItemSchema) })
export const savedSimulatorCatalogItemSchema = z.object({ id: z.string() })
export const seededSimulatorCatalogSchema = z.object({ added: z.int().nonnegative() })
export type SimulatorCatalogDraft = Omit<SimulatorCatalogItemInput, 'id'> & { id?: string }
