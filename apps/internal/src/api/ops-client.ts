import type { SitePostDetail } from '@dfragon/lib/site-posts'
import type { EnchantGradeRole, EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import { parseProfessionsCatalog, type ProfessionsCatalog } from '@dfragon/lib/professions'
import { SKILL_WINDOW_INDEX_PATH } from '@dfragon/lib/skill-window'
import ky, { type KyInstance, type KyResponse } from 'ky'
import type { z } from 'zod'
import {
  type AuctionOrb,
  type SimulatorCatalogDraft,
  simulatorCatalogSchema,
  savedSimulatorCatalogItemSchema,
  seededSimulatorCatalogSchema,
  type OrbDraft,
  auctionOrbsSchema,
  savedOrbSchema,
  type Collection,
  collectionSchema,
  type StatsSetting,
  statsSettingSchema,
  type ContentClearSettingList,
  contentClearSettingListSchema,
  failureSchema,
  type JobList,
  jobListSchema,
  type LabCandidateExclusionList,
  type LabCandidateKind,
  type LabCandidateList,
  type LabCandidatePriceHistory,
  labCandidateExclusionListSchema,
  labCandidateListSchema,
  labCandidatePriceHistorySchema,
  type LabCurrencyList,
  type LabItemCard,
  type LabItemDetailList,
  type LabItemGroup,
  type LabItemList,
  labCurrencyAdditionSchema,
  labCurrencyListSchema,
  labItemDetailListSchema,
  labItemListSchema,
  type MemberList,
  memberListSchema,
  type PatchSkillList,
  patchSkillListSchema,
  type ProfessionRecipeList,
  type ProfessionRecipeVisibility,
  professionRecipeListSchema,
  professionRecipeSchema,
  type QueueList,
  queueListSchema,
  requeueSchema,
  type RunPage,
  runPageSchema,
  runRequestSchema,
  type ManagedPost,
  managedPostSchema,
  postListSchema,
  type SearchFilterChoices,
  type SearchFilterVisibility,
  searchFilterChoicesSchema,
  searchFilterVisibilitySchema,
  type SkillWindowJob,
  skillWindowIndexSchema,
  skillWindowJobSchema
} from './ops-schemas'

export const JOB_ALREADY_RUNNING = 'JOB_ALREADY_RUNNING'
export const LAB_CURRENCY_DUPLICATE = 'LAB_CURRENCY_DUPLICATE'

export class OpsRequestFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined
  ) {
    super(code ?? `HTTP ${status}`)
    this.name = 'OpsRequestFailure'
  }
}

export type LabCurrencyDraft = { name: string; description: string }

// icon을 빼면 저장한 아이콘을 그대로 두고, null이면 지운다.
export type LabItemDetailDraft = {
  itemName: string
  description: string
  itemRarity: string | null
  itemTypeDetail: string
  availableLevel: number | null
  fame: number | null
  card: LabItemCard | null
  icon?: string | null
}

export type LabCandidateQuery =
  | { kind: Exclude<LabCandidateKind, 'ENCHANT'> }
  | { kind: 'ENCHANT'; category: EnchantGradeSlot; role: EnchantGradeRole }

export type ContentClearSettingChange = {
  contentId: string
  shown?: boolean
  scoreBandMinPopulation?: number
}

export type PatchSkillQuery = {
  jobId: string
  jobGrowId: string
  role?: 'dealer' | 'buffer'
}

export type PatchSkillVisibilityChange = {
  jobId: string
  jobGrowId: string
  skillName: string
  shown: boolean
}

export type PatchSkillLevelCapChange = {
  jobId: string
  jobGrowId: string
  skillName: string
  maxLevel: number | null
}

export type SavePost = { post: SitePostDetail; revision?: { id: number; version: number } }
export type PostSwitch = { id: number; version: number; shown: boolean }
export type OpsClient = {
  readSitePosts: () => Promise<z.infer<typeof postListSchema>>
  readSitePost: (id: number) => Promise<ManagedPost>
  savePost: (input: SavePost) => Promise<ManagedPost>
  setPostVisibility: (input: PostSwitch) => Promise<ManagedPost>
  readProfessionsCatalog: () => Promise<ProfessionsCatalog>
  readProfessionRecipes: () => Promise<ProfessionRecipeList>
  setProfessionRecipeVisibility: (
    change: Pick<ProfessionRecipeVisibility, 'recipeKey' | 'shown'>
  ) => Promise<ProfessionRecipeVisibility>
  readSearchFilters: () => Promise<SearchFilterChoices>
  setSearchFilterVisibility: (change: SearchFilterVisibility) => Promise<SearchFilterVisibility>
  readJobs: () => Promise<JobList>
  readMembers: (page: number) => Promise<MemberList>
  readRuns: (before: number | undefined) => Promise<RunPage>
  requestRun: (name: string, args: Record<string, unknown>) => Promise<void>
  setPaused: (name: string, paused: boolean) => Promise<void>
  readQueues: () => Promise<QueueList>
  readCollection: () => Promise<Collection>
  requeue: (failure: string | undefined) => Promise<number>
  readStatsSetting: () => Promise<StatsSetting>
  updateStatsSetting: (setting: StatsSetting) => Promise<StatsSetting>
  readContentClearSettings: () => Promise<ContentClearSettingList>
  changeContentClearSetting: (change: ContentClearSettingChange) => Promise<void>
  readSimulatorCatalog: () => Promise<z.output<typeof simulatorCatalogSchema>>
  saveSimulatorCatalogItem: (input: SimulatorCatalogDraft) => Promise<{ id: string }>
  seedSimulatorCatalog: () => Promise<{ added: number }>
  readAuctionOrbs: () => Promise<{ orbs: AuctionOrb[] }>
  saveAuctionOrb: (input: OrbDraft) => Promise<{ id: number }>
  readLabItems: () => Promise<LabItemList>
  replaceLabItems: (group: LabItemGroup) => Promise<void>
  readLabCurrencies: () => Promise<LabCurrencyList>
  addLabCurrency: (currency: LabCurrencyDraft, icon: string) => Promise<void>
  updateLabCurrency: (
    id: number,
    currency: LabCurrencyDraft,
    icon: string | undefined
  ) => Promise<void>
  labCurrencyIconUrl: (id: number, updatedAt: Date) => string
  readLabItemDetails: () => Promise<LabItemDetailList>
  saveLabItemDetail: (detail: LabItemDetailDraft) => Promise<void>
  labItemIconUrl: (itemName: string, updatedAt: Date) => string
  readLabCandidates: (query: LabCandidateQuery) => Promise<LabCandidateList>
  readLabCandidatePriceHistory: (itemName: string) => Promise<LabCandidatePriceHistory>
  labCandidateIconUrl: (itemName: string, updatedAt: Date) => string
  readLabCandidateExclusions: () => Promise<LabCandidateExclusionList>
  excludeLabCandidate: (itemName: string) => Promise<void>
  includeLabCandidate: (itemName: string) => Promise<void>
  readPatchSkills: (query: PatchSkillQuery) => Promise<PatchSkillList>
  setPatchSkillVisibility: (change: PatchSkillVisibilityChange) => Promise<void>
  setPatchSkillLevelCap: (change: PatchSkillLevelCapChange) => Promise<void>
  readSkillWindow: (jobName: string) => Promise<SkillWindowJob | null>
}

async function throwFailure(response: KyResponse): Promise<never> {
  const body: unknown = await response.json().catch(() => undefined)
  const failure = failureSchema.safeParse(body)
  throw new OpsRequestFailure(response.status, failure.data?.error.code)
}

async function readBody<Schema extends z.ZodType>(
  response: KyResponse,
  schema: Schema
): Promise<z.output<Schema>> {
  if (!response.ok) {
    return throwFailure(response)
  }

  return schema.parse(await response.json())
}

async function expectNoContent(response: KyResponse): Promise<void> {
  if (!response.ok) {
    await throwFailure(response)
  }
}

function jobPath(name: string, action: string): string {
  return `jobs/${encodeURIComponent(name)}/${action}`
}

// 데이터 묶음을 아직 올리지 않은 곳에서는 index가 없으므로 null로 돌려주고, 직업 파일과 sprite는 index 주소를 기준으로 푼다.
async function readSkillWindow(
  http: KyInstance,
  baseUrl: string,
  jobName: string
): Promise<SkillWindowJob | null> {
  const indexUrl = new URL(SKILL_WINDOW_INDEX_PATH, baseUrl)
  const indexResponse = await http.get(indexUrl)

  if (indexResponse.status === 404) {
    return null
  }

  const index = await readBody(indexResponse, skillWindowIndexSchema)
  const entry = index.jobs.find((job) => job.jobName === jobName)

  if (entry === undefined) {
    return null
  }

  const jobUrl = new URL(entry.file, indexUrl)
  const job = await readBody(await http.get(jobUrl), skillWindowJobSchema)
  const sprite = new URL(job.sprite, indexUrl).href

  return { ...job, sprite }
}

export function createOpsClient(baseUrl: string, transport: typeof fetch): OpsClient {
  // 화면이 1초마다 다시 읽으므로 ky가 따로 재시도하지 않는다.
  const http: KyInstance = ky.create({
    baseUrl,
    fetch: transport,
    retry: 0,
    throwHttpErrors: false,
    cache: 'no-store'
  })

  return {
    readProfessionsCatalog: async () => {
      const response = await http.get(new URL('/professions/professions.v1.json', baseUrl))

      if (!response.ok) {
        return throwFailure(response)
      }

      const catalog = parseProfessionsCatalog(await response.json())

      if (catalog === null) {
        throw new Error('전문직업 데이터 형식이 올바르지 않습니다.')
      }

      return catalog
    },
    readProfessionRecipes: async () =>
      readBody(await http.get('profession-recipes'), professionRecipeListSchema),
    setProfessionRecipeVisibility: async ({ recipeKey, shown }) => {
      const path = `profession-recipes/${encodeURIComponent(recipeKey)}`

      return readBody(await http.patch(path, { json: { shown } }), professionRecipeSchema)
    },
    readSitePosts: async () => readBody(await http.get('site-posts'), postListSchema),
    readSitePost: async (id) => readBody(await http.get('site-posts/' + id), managedPostSchema),
    savePost: async ({ post, revision }) => {
      const response = revision
        ? await http.put('site-posts/' + revision.id, {
            json: { ...post, version: revision.version }
          })
        : await http.post('site-posts', { json: post })

      return readBody(response, managedPostSchema)
    },
    setPostVisibility: async ({ id, ...json }) =>
      readBody(await http.patch('site-posts/' + id + '/visibility', { json }), managedPostSchema),
    readSearchFilters: async () =>
      readBody(await http.get('search-filters'), searchFilterChoicesSchema),
    setSearchFilterVisibility: async (json) =>
      readBody(await http.patch('search-filters', { json }), searchFilterVisibilitySchema),
    readJobs: async () => readBody(await http.get('jobs'), jobListSchema),
    readMembers: async (page) =>
      readBody(await http.get('members', { searchParams: { page } }), memberListSchema),
    readRuns: async (before) => {
      const searchParams = before !== undefined ? { before } : {}

      return readBody(await http.get('jobs/runs', { searchParams }), runPageSchema)
    },
    requestRun: async (name, args) => {
      await readBody(await http.post(jobPath(name, 'runs'), { json: { args } }), runRequestSchema)
    },
    setPaused: async (name, paused) => {
      const action = paused ? 'pause' : 'resume'
      await expectNoContent(await http.post(jobPath(name, action), { json: {} }))
    },
    readQueues: async () => readBody(await http.get('queues'), queueListSchema),
    readCollection: async () => readBody(await http.get('collection'), collectionSchema),
    requeue: async (failure) => {
      const body = failure !== undefined ? { failure } : {}
      const { requeued } = await readBody(
        await http.post('collection/requeue', { json: body }),
        requeueSchema
      )

      return requeued
    },
    readStatsSetting: async () => readBody(await http.get('stats-settings'), statsSettingSchema),
    updateStatsSetting: async (json) =>
      readBody(await http.patch('stats-settings', { json }), statsSettingSchema),
    readContentClearSettings: async () =>
      readBody(await http.get('content-clear-settings'), contentClearSettingListSchema),
    changeContentClearSetting: async ({ contentId, ...change }) => {
      const path = `content-clear-settings/${encodeURIComponent(contentId)}`
      await expectNoContent(await http.patch(path, { json: change }))
    },
    readSimulatorCatalog: async () =>
      readBody(
        await http.get('simulator-catalog', { searchParams: { includeRareArtifacts: 'true' } }),
        simulatorCatalogSchema
      ),
    saveSimulatorCatalogItem: async (json) =>
      readBody(await http.post('simulator-catalog', { json }), savedSimulatorCatalogItemSchema),
    seedSimulatorCatalog: async () =>
      readBody(
        await http.post('simulator-catalog/seed', { json: {} }),
        seededSimulatorCatalogSchema
      ),
    readAuctionOrbs: async () => readBody(await http.get('auction-orbs'), auctionOrbsSchema),
    saveAuctionOrb: async (json) =>
      readBody(await http.post('auction-orbs', { json }), savedOrbSchema),
    readLabItems: async () => readBody(await http.get('lab-items'), labItemListSchema),
    replaceLabItems: async (group) => {
      await expectNoContent(await http.put('lab-items', { json: group }))
    },
    readLabCurrencies: async () =>
      readBody(await http.get('lab-currencies'), labCurrencyListSchema),
    addLabCurrency: async ({ name, description }, icon) => {
      await readBody(
        await http.post('lab-currencies', { json: { name, description, icon } }),
        labCurrencyAdditionSchema
      )
    },
    updateLabCurrency: async (id, { name, description }, icon) => {
      const json = { name, description, icon }
      await expectNoContent(await http.put(`lab-currencies/${id}`, { json }))
    },
    labCurrencyIconUrl: (id, updatedAt) =>
      new URL(`lab-currencies/${id}/icon?v=${updatedAt.getTime()}`, baseUrl).href,
    readLabItemDetails: async () =>
      readBody(await http.get('lab-item-details'), labItemDetailListSchema),
    saveLabItemDetail: async (detail) => {
      await expectNoContent(await http.put('lab-item-details', { json: detail }))
    },
    labItemIconUrl: (itemName, updatedAt) => {
      const query = new URLSearchParams({ itemName, v: String(updatedAt.getTime()) })

      return new URL(`lab-item-details/icon?${query}`, baseUrl).href
    },
    readLabCandidates: async (query) =>
      readBody(await http.get('lab-candidates', { searchParams: query }), labCandidateListSchema),
    readLabCandidatePriceHistory: async (itemName) =>
      readBody(
        await http.get('lab-candidates/history', { searchParams: { itemName } }),
        labCandidatePriceHistorySchema
      ),
    labCandidateIconUrl: (itemName, updatedAt) => {
      const version = String(updatedAt.getTime())
      const query = new URLSearchParams({ itemName, v: version })

      return new URL(`lab-candidates/icon?${query}`, baseUrl).href
    },
    readLabCandidateExclusions: async () =>
      readBody(await http.get('lab-candidates/exclusions'), labCandidateExclusionListSchema),
    excludeLabCandidate: async (itemName) => {
      const json = { itemName }
      await expectNoContent(await http.post('lab-candidates/exclusions', { json }))
    },
    includeLabCandidate: async (itemName) => {
      const json = { itemName }
      await expectNoContent(await http.delete('lab-candidates/exclusions', { json }))
    },
    readPatchSkills: async (query) =>
      readBody(await http.get('patch-skills', { searchParams: query }), patchSkillListSchema),
    setPatchSkillVisibility: async (change) => {
      await expectNoContent(await http.put('patch-skills/visibility', { json: change }))
    },
    setPatchSkillLevelCap: async (change) => {
      await expectNoContent(await http.put('patch-skills/level-cap', { json: change }))
    },
    readSkillWindow: async (jobName) => readSkillWindow(http, baseUrl, jobName)
  }
}
