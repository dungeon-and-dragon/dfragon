import {
  isRareArtifact,
  type SimulatorCatalogItemInput,
  simulatorCatalogItemSchema,
  simulatorCatalogSeed,
  withSimulatorArtifactDefaults
} from '@dfragon/lib/simulator-catalog'
import { isRecord } from '@dfragon/lib/utils/shape-check'
import { DEFAULT_STATS_SETTINGS } from '@dfragon/lib/stats-settings'
import type { input } from 'zod'
import {
  type AuctionOrb,
  type statsSettingSchema,
  type memberListSchema,
  type OrbDraft,
  type SearchFilterChoice,
  searchFilterVisibilitySchema
} from '#ops-api/ops-schemas'
export type RunBody = {
  id: number
  trigger: 'schedule' | 'catchup' | 'manual'
  status: 'requested' | 'running' | 'succeeded' | 'failed' | 'interrupted'
  args: unknown
  requestedAt: string
  startedAt: string | null
  finishedAt: string | null
  progress: { done: number; total: number | null } | null
  summary: Record<string, string | number | boolean | null> | null
  error: Array<{ name: string; code?: string; frames?: string[] }> | null
}

export type JobBody = {
  name: string
  displayName: string
  description: string
  schedule: string | null
  paused: boolean
  nextRunAt: string | null
  argsSchema: object
  delayMinutes: number
  neopleApi: { group: string; endpoints: string[] } | null
  activeRun: RunBody | null
  lastFinishedRun: RunBody | null
}

type MemberBody = input<typeof memberListSchema>['members'][number]
const MEMBERS_PAGE_SIZE = 50

export type CollectionBody = {
  waiting: number
  oldestQueuedAt: string | null
  failures: Array<{ failure: string; count: number; lastAttemptedAt: string | null }>
}

export type ContentClearSettingBody = {
  id: string
  kind: 'raid' | 'challenge' | 'legion'
  name: string
  collected: boolean
  shown: boolean
  scoreBandMinPopulation: number
  live: boolean
}

export type LabItemBody = {
  itemName: string
  cost: { currencyId: number; count: number } | null
}

export type LabItemGroupBody = {
  category: string
  role: string
  tier: string
  items: LabItemBody[]
}

export type LabCurrencyBody = {
  id: number
  name: string
  description: string | null
  updatedAt: string
}

type LabItemCardBody = {
  slots: string[]
  enchants: { upgrade: number; status: { name: string; value: string }[] }[]
}

export type LabItemDetailBody = {
  itemName: string
  description: string | null
  itemRarity: string | null
  itemTypeDetail: string | null
  availableLevel: number | null
  fame: number | null
  card: LabItemCardBody | null
  hasIcon: boolean
  updatedAt: string
}

type LabItemDetailRequest = {
  itemName: string
  description: string
  itemRarity: string | null
  itemTypeDetail: string
  availableLevel: number | null
  fame: number | null
  card: LabItemCardBody | null
  icon?: string | null
}

type LabCurrencyRequest = { name: string; description: string; icon?: string }

export type LabCandidateExclusionBody = {
  itemName: string
  excludedAt: string
}

type LabCandidateExclusionRequest = { itemName: string }

export type LabCandidateBody = {
  itemName: string
  kind: 'TITLE' | 'CREATURE' | 'AURA' | 'ENCHANT'
  categories: string[]
  roles: string[]
  itemRarity: string | null
  fame: number | null
  availableLevel: number | null
  itemTypeDetail: string | null
  options: { name: string; value: string }[]
  buffLines: string[]
  card: LabItemCardBody | null
  description: string | null
  sourceItemId: string
  versionId: string
  importedAt: string
  hasIcon: boolean
  iconUpdatedAt: string | null
  itemId: string | null
  unitPrice: number | null
  checkedAt: string | null
  previousPrice: { itemId: string | null; unitPrice: number | null; checkedAt: string } | null
  wearCount: number | null
  wearCountedAt: string | null
  priceItemName: string
  recommendedTier: '종결' | '준종결' | null
  badge: '미조회' | '검색 없음' | '매물 없음' | null
}

export type PatchSkillBody = {
  name: string
  before: number
  after: number
  defaultShown: boolean
  shown: boolean
  highestLevel: number
  levelCap: number | null
}

export type PatchSkillListBody = {
  sampleSizes: { before: number; after: number }
  skills: PatchSkillBody[]
}

type PatchSkillVisibilityRequest = {
  jobId: string
  jobGrowId: string
  skillName: string
  shown: boolean
}

type PatchSkillLevelCapRequest = {
  jobId: string
  jobGrowId: string
  skillName: string
  maxLevel: number | null
}

/** 운영 app처럼 남성 크루세이더만 역할을 나누고, 노출 설정은 역할과 관계없이 전직에 붙는다. */
export function patchSkillKey(jobId: string, jobGrowId: string, role?: string): string {
  return [jobId, jobGrowId, role ?? ''].join('|')
}

const NO_PATCH_SKILLS: PatchSkillListBody = { sampleSizes: { before: 0, after: 0 }, skills: [] }

export type PriceHistoryBody = {
  id: number
  itemName: string
  itemId: string | null
  unitPrice: number | null
  checkedAt: string
}

/** 추천 등급과 배지는 운영 app이 계산하므로 테스트가 기대하는 값을 그대로 넣는다. */
export function labCandidate(
  overrides: Partial<LabCandidateBody> & Pick<LabCandidateBody, 'itemName'>
): LabCandidateBody {
  return {
    kind: 'TITLE',
    categories: ['TITLE'],
    roles: ['all'],
    itemRarity: '레어',
    fame: 100,
    availableLevel: null,
    itemTypeDetail: null,
    options: [],
    buffLines: [],
    card: null,
    description: null,
    sourceItemId: 'synthetic-item',
    versionId: 'synthetic-version',
    importedAt: '2026-11-10T00:00:00.000Z',
    hasIcon: false,
    iconUpdatedAt: null,
    itemId: 'synthetic-item',
    unitPrice: 1_000_000,
    checkedAt: '2026-11-10T05:00:00.000Z',
    previousPrice: null,
    wearCount: null,
    wearCountedAt: null,
    priceItemName: overrides.itemName,
    recommendedTier: null,
    badge: null,
    ...overrides
  }
}

const CANDIDATE_KINDS: readonly string[] = ['TITLE', 'CREATURE', 'AURA']

/** 운영 app처럼 종류 밖의 query 키를 받지 않고, 마법부여는 부위와 역할을 함께 받는다. */
function isCandidateQuery(query: Record<string, string>): boolean {
  const keys = Object.keys(query).sort().join(',')

  if (query.kind === 'ENCHANT') {
    return keys === 'category,kind,role'
  }

  return keys === 'kind' && CANDIDATE_KINDS.includes(query.kind ?? '')
}

/** 운영 app처럼 빈 설명과 아이템 종류는 값 없음으로 둔다. */
function storedText(value: string): string | null {
  const trimmed = value.trim()

  if (trimmed === '') {
    return null
  }

  return trimmed
}

export type RecordedRequest = {
  method: string
  path: string
  contentType: string | null
  body: unknown
}

export const NO_ARGS_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {},
  additionalProperties: false
}

export function run(overrides: Partial<RunBody> & Pick<RunBody, 'id'>): RunBody {
  return {
    trigger: 'schedule',
    status: 'succeeded',
    args: {},
    requestedAt: '2026-11-09T15:00:00.000Z',
    startedAt: '2026-11-09T15:00:00.000Z',
    finishedAt: '2026-11-09T15:02:41.000Z',
    progress: null,
    summary: null,
    error: null,
    ...overrides
  }
}

export function job(overrides: Partial<JobBody> & Pick<JobBody, 'name'>): JobBody {
  return {
    displayName: overrides.name,
    description: '',
    schedule: '0 0 * * *',
    paused: false,
    nextRunAt: '2026-11-10T15:00:00.000Z',
    argsSchema: NO_ARGS_SCHEMA,
    delayMinutes: 10,
    neopleApi: null,
    activeRun: null,
    lastFinishedRun: null,
    ...overrides
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

const API_PREFIX_PATTERN = /^\/api\//
const SKILLTAB_PREFIX = '/skilltab/'
const JOB_ACTION_PATH_PATTERN = /^jobs\/([^/]+)\/(runs|pause|resume)$/
const CONTENT_CLEAR_SETTING_PATH_PATTERN = /^content-clear-settings\/([^/]+)$/
const LAB_CURRENCY_PATH_PATTERN = /^lab-currencies\/(\d+)$/

const failure = (status: number, code: string) => json(status, { error: { code } })

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** 운영 포트의 경로와 응답 형태를 흉내 내는 메모리 API다. 화면이 보낸 요청은 `requests`에 남는다. */
export class FakeOpsApi {
  workerSeenAt: string | null = '2026-11-10T05:31:00.000Z'
  jobs: JobBody[] = []
  members: MemberBody[] = []
  runs: Record<string, RunBody[]> = {}
  runPageSize = 20
  queues = [
    { name: 'timeline-sync', waiting: 0, running: 4 },
    { name: 'enhancement-backfill', waiting: 0, running: 1 },
    { name: 'season-backfill', waiting: 9870, running: 1 }
  ]
  collection: CollectionBody = { waiting: 0, oldestQueuedAt: null, failures: [] }
  professionsCatalog: unknown = null
  professionRecipes = new Map<string, { recipeKey: string; shown: boolean; updatedAt: string }>()
  searchFilterChoices: SearchFilterChoice[] = []
  statsSetting: input<typeof statsSettingSchema> = {
    ...DEFAULT_STATS_SETTINGS,
    lastPatchStartedAt: DEFAULT_STATS_SETTINGS.lastPatchStartedAt.toISOString(),
    updatedAt: null
  }
  contentClearSettings: ContentClearSettingBody[] = []
  auctionOrbs: AuctionOrb[] = []
  simulatorCatalog: SimulatorCatalogItemInput[] = []
  labItems: LabItemGroupBody[] = []
  labCurrencies: LabCurrencyBody[] = []
  labCurrencyIcons = new Map<number, string>()
  labItemDetails: LabItemDetailBody[] = []
  labCandidates: LabCandidateBody[] = []
  labCandidateHistory: Record<string, PriceHistoryBody[]> = {}
  labCandidateQueries: Record<string, string>[] = []
  labCandidateExclusions: LabCandidateExclusionBody[] = []
  patchSkills: Record<string, PatchSkillListBody> = {}
  patchSkillQueries: Record<string, string>[] = []
  /** edge가 /skilltab/ 아래에 내는 스킬 창 데이터 파일이다. 주소의 path로 찾고, 없으면 404로 답한다. */
  skilltabFiles: Record<string, unknown> = {}
  now = () => new Date().toISOString()
  requests: RecordedRequest[] = []
  private nextRunId = 1000
  nextCatalogId = 1

  readonly fetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    const text = await request.text()
    const body: unknown = text !== '' ? JSON.parse(text) : undefined
    this.requests.push({
      method: request.method,
      path: url.pathname,
      contentType: request.headers.get('content-type'),
      body
    })

    return this.respond(request.method, url, body)
  }

  writes(): RecordedRequest[] {
    return this.requests.filter(({ method }) => method !== 'GET')
  }

  private respond(method: string, url: URL, body: unknown): Response {
    if (url.pathname.startsWith(SKILLTAB_PREFIX)) {
      return this.readSkilltabFile(url.pathname)
    }

    const path = url.pathname.replace(API_PREFIX_PATTERN, '')
    if (method === 'GET' && path === 'jobs') {
      return json(200, { workerSeenAt: this.workerSeenAt, jobs: this.jobs })
    }

    if (method === 'GET' && path === 'members') {
      const page = Number(url.searchParams.get('page') ?? '1')
      const offset = (page - 1) * MEMBERS_PAGE_SIZE
      const members = this.members.slice(offset, offset + MEMBERS_PAGE_SIZE)

      return json(200, { members, total: this.members.length })
    }

    if (method === 'GET' && path === 'queues') {
      return json(200, { queues: this.queues })
    }

    if (method === 'GET' && path === 'collection') {
      return json(200, this.collection)
    }

    if (method === 'POST' && path === 'collection/requeue') {
      return this.requeue(body)
    }

    if (path === 'simulator-catalog' && method === 'GET') {
      const items = withSimulatorArtifactDefaults(this.simulatorCatalog)
      if (url.searchParams.get('includeRareArtifacts') !== 'true') {
        return json(200, { items: items.filter((item) => !isRareArtifact(item)) })
      }

      return json(200, { items })
    }

    if (path === 'simulator-catalog' && method === 'POST') {
      const input =
        isRecord(body) && body.id === undefined
          ? { ...body, id: 'catalog-' + this.nextCatalogId++ }
          : body
      const parsed = simulatorCatalogItemSchema.safeParse(input)
      if (!parsed.success) {
        return json(400, { error: { code: 'INVALID_REQUEST' } })
      }
      const item = parsed.data
      this.simulatorCatalog = [...this.simulatorCatalog.filter(({ id }) => id !== item.id), item]

      return json(200, { id: item.id })
    }

    if (path === 'simulator-catalog/seed' && method === 'POST') {
      const added = simulatorCatalogSeed().filter(
        (item) => !this.simulatorCatalog.some(({ id }) => id === item.id)
      )
      this.simulatorCatalog.push(...added)

      return json(200, { added: added.length })
    }

    if (path === 'auction-orbs' && method === 'GET') {
      return json(200, { orbs: this.auctionOrbs })
    }

    if (path === 'auction-orbs' && method === 'POST') {
      const draft = body as OrbDraft
      const id = draft.id ?? this.auctionOrbs.length + 1
      const original = this.auctionOrbs.find((orb) => orb.id === id)
      const icon = draft.icon ? 'data:image/png;base64,' + draft.icon : (original?.icon ?? null)
      this.auctionOrbs = [
        ...this.auctionOrbs.filter((orb) => orb.id !== id),
        { ...draft, id, icon }
      ]

      return json(200, { id })
    }

    if (method === 'GET' && path === 'lab-items') {
      return json(200, { groups: this.labItems })
    }

    if (method === 'PUT' && path === 'lab-items') {
      return this.replaceLabItems(body as LabItemGroupBody)
    }

    if (method === 'GET' && path === 'lab-item-details') {
      return json(200, { details: this.labItemDetails })
    }

    if (method === 'PUT' && path === 'lab-item-details') {
      return this.saveLabItemDetail(body as LabItemDetailRequest)
    }

    if (method === 'GET' && path === 'lab-candidates') {
      return this.readLabCandidates(url)
    }

    if (method === 'GET' && path === 'lab-candidates/history') {
      const itemName = url.searchParams.get('itemName') ?? ''
      const history = this.labCandidateHistory[itemName] ?? []

      return json(200, { history })
    }

    if (method === 'GET' && path === 'lab-candidates/exclusions') {
      return json(200, { exclusions: this.labCandidateExclusions })
    }

    if (method === 'POST' && path === 'lab-candidates/exclusions') {
      return this.excludeLabCandidate(body as LabCandidateExclusionRequest)
    }

    if (method === 'DELETE' && path === 'lab-candidates/exclusions') {
      return this.includeLabCandidate(body as LabCandidateExclusionRequest)
    }

    if (method === 'GET' && path === 'lab-candidates/icon') {
      return this.readLabCandidateIcon(url)
    }

    if (method === 'GET' && path === 'lab-currencies') {
      return json(200, { currencies: this.labCurrencies })
    }

    if (method === 'POST' && path === 'lab-currencies') {
      return this.addLabCurrency(body as LabCurrencyRequest & { icon: string })
    }

    if (method === 'PUT' && LAB_CURRENCY_PATH_PATTERN.test(path)) {
      const [, id] = LAB_CURRENCY_PATH_PATTERN.exec(path) ?? []

      return this.updateLabCurrency(Number(id), body as LabCurrencyRequest)
    }

    if (method === 'GET' && url.pathname === '/professions/professions.v1.json') {
      return json(200, this.professionsCatalog)
    }

    if (method === 'GET' && path === 'profession-recipes') {
      const recipes = [...this.professionRecipes.values()]

      return json(200, { recipes })
    }

    if (method === 'PATCH' && path.startsWith('profession-recipes/')) {
      const recipeKey = path.slice('profession-recipes/'.length)
      const { shown } = body as { shown: boolean }
      const updatedAt = this.now()
      const row = { recipeKey, shown, updatedAt }
      this.professionRecipes.set(recipeKey, row)

      return json(200, row)
    }

    if (method === 'GET' && path === 'search-filters') {
      return json(200, { choices: this.searchFilterChoices })
    }

    if (method === 'PATCH' && path === 'search-filters') {
      const result = searchFilterVisibilitySchema.safeParse(body)

      if (!result.success) {
        return failure(400, 'INVALID_REQUEST')
      }

      const { kind, id, option, shown } = result.data
      const choice = this.searchFilterChoices.find(
        (row) => row.kind === kind && row.id === id && row.option === option
      )

      if (choice === undefined) {
        return failure(404, 'NOT_FOUND')
      }

      choice.shown = shown

      return json(200, result.data)
    }

    if (method === 'GET' && path === 'stats-settings') {
      return json(200, this.statsSetting)
    }

    if (method === 'PATCH' && path === 'stats-settings') {
      const change = body as input<typeof statsSettingSchema>
      if (change.updatedAt !== this.statsSetting.updatedAt) {
        return failure(409, 'STATS_SETTING_CONFLICT')
      }
      this.statsSetting = { ...change, updatedAt: this.now() }

      return json(200, this.statsSetting)
    }

    if (method === 'GET' && path === 'content-clear-settings') {
      return json(200, { contents: this.contentClearSettings })
    }

    if (method === 'PATCH' && CONTENT_CLEAR_SETTING_PATH_PATTERN.test(path)) {
      const [, id] = CONTENT_CLEAR_SETTING_PATH_PATTERN.exec(path) ?? []

      return this.changeContentClearSetting(decodeURIComponent(id ?? ''), body)
    }

    if (method === 'GET' && path === 'patch-skills') {
      return this.readPatchSkills(url)
    }

    if (method === 'PUT' && path === 'patch-skills/visibility') {
      return this.setPatchSkillVisibility(body as PatchSkillVisibilityRequest)
    }

    if (method === 'PUT' && path === 'patch-skills/level-cap') {
      return this.setPatchSkillLevelCap(body as PatchSkillLevelCapRequest)
    }

    if (method === 'GET' && path === 'jobs/runs') {
      return this.runPage(url)
    }

    const [, name, action] = JOB_ACTION_PATH_PATTERN.exec(path) ?? []
    const target = this.jobs.find((candidate) => candidate.name === decodeURIComponent(name ?? ''))
    if (target === undefined) {
      return failure(404, 'JOB_NOT_FOUND')
    }

    if (method === 'POST' && action === 'runs') {
      return this.requestRun(target, body)
    }

    if (method === 'POST' && (action === 'pause' || action === 'resume')) {
      target.paused = action === 'pause'
      target.nextRunAt = target.paused ? null : '2026-11-10T15:00:00.000Z'

      return new Response(null, { status: 204 })
    }

    return failure(404, 'NOT_FOUND')
  }

  private runPage(url: URL): Response {
    const before = Number(url.searchParams.get('before') ?? Number.POSITIVE_INFINITY)
    const runs = Object.entries(this.runs)
      .flatMap(([jobName, jobRuns]) => jobRuns.map((entry) => ({ ...entry, jobName })))
      .filter(({ id }) => id < before)
      .sort((left, right) => right.id - left.id)
    const page = runs.slice(0, this.runPageSize)
    const nextBefore = runs.length > this.runPageSize ? (page.at(-1)?.id ?? null) : null

    return json(200, { runs: page, nextBefore })
  }

  private requestRun(target: JobBody, body: unknown): Response {
    if (target.activeRun !== null) {
      return failure(409, 'JOB_ALREADY_RUNNING')
    }
    const args = (body as { args?: unknown }).args ?? {}
    const requested = run({
      id: this.nextRunId++,
      trigger: 'manual',
      status: 'requested',
      args,
      requestedAt: '2026-11-10T05:32:00.000Z',
      startedAt: null,
      finishedAt: null
    })
    target.activeRun = requested
    this.runs[target.name] = [requested, ...(this.runs[target.name] ?? [])]

    return json(202, { id: requested.id })
  }

  private requeue(body: unknown): Response {
    const { failure: kind } = body as { failure?: string }
    const matched = this.collection.failures.filter(
      (entry) => kind === undefined || entry.failure === kind
    )
    const requeued = matched.reduce((total, { count }) => total + count, 0)
    this.collection = {
      ...this.collection,
      waiting: this.collection.waiting + requeued,
      failures: this.collection.failures.filter((entry) => !matched.includes(entry))
    }

    return json(200, { requeued })
  }

  private readLabCandidates(url: URL): Response {
    const query = Object.fromEntries(url.searchParams)
    this.labCandidateQueries.push(query)

    if (!isCandidateQuery(query)) {
      return failure(400, 'INVALID_REQUEST')
    }

    const { kind, category, role } = query
    const candidates = this.labCandidates.filter(
      (candidate) =>
        candidate.kind === kind &&
        (category === undefined || candidate.categories.includes(category)) &&
        (role === undefined || candidate.roles.includes(role))
    )

    return json(200, { candidates })
  }

  private readLabCandidateIcon(url: URL): Response {
    const itemName = url.searchParams.get('itemName')
    const candidate = this.labCandidates.find((entry) => entry.itemName === itemName)

    if (candidate === undefined || !candidate.hasIcon) {
      return failure(404, 'LAB_CANDIDATE_ICON_NOT_FOUND')
    }

    return new Response(PNG_SIGNATURE, { status: 200, headers: { 'Content-Type': 'image/png' } })
  }

  /** 운영 app처럼 실험실 아이템 묶음에 든 이름은 409로 거절하고, 제외하면 후보 줄을 지워 최근 순 목록 앞에 넣는다. */
  private excludeLabCandidate({ itemName }: LabCandidateExclusionRequest): Response {
    const selected = this.labItems.some(({ items }) =>
      items.some((item) => item.itemName === itemName)
    )

    if (selected) {
      return failure(409, 'LAB_CANDIDATE_IN_LAB_ITEMS')
    }

    if (!this.labCandidateExclusions.some((exclusion) => exclusion.itemName === itemName)) {
      const excludedAt = this.now()
      this.labCandidateExclusions = [{ itemName, excludedAt }, ...this.labCandidateExclusions]
    }

    this.labCandidates = this.labCandidates.filter((candidate) => candidate.itemName !== itemName)

    return new Response(null, { status: 204 })
  }

  private includeLabCandidate({ itemName }: LabCandidateExclusionRequest): Response {
    this.labCandidateExclusions = this.labCandidateExclusions.filter(
      (exclusion) => exclusion.itemName !== itemName
    )

    return new Response(null, { status: 204 })
  }

  /** 운영 app처럼 묶음 하나만 바꾸고, 비운 묶음은 목록에서 뺀다. 입력 검증은 운영 app 테스트가 맡는다. */
  private replaceLabItems(group: LabItemGroupBody): Response {
    const others = this.labItems.filter(
      ({ category, role, tier }) =>
        category !== group.category || role !== group.role || tier !== group.tier
    )
    this.labItems = group.items.length > 0 ? [...others, group] : others

    return new Response(null, { status: 204 })
  }

  /** 운영 app처럼 아이콘을 빼면 그대로 두고 null이면 지운다. 입력 검증은 운영 app 테스트가 맡는다. */
  private saveLabItemDetail({
    itemName,
    description,
    itemRarity,
    itemTypeDetail,
    availableLevel,
    fame,
    card,
    icon
  }: LabItemDetailRequest): Response {
    const saved = this.labItemDetails.find((detail) => detail.itemName === itemName)
    const hasIcon = icon === undefined ? (saved?.hasIcon ?? false) : icon !== null
    const updatedAt = this.now()
    const stored = storedText(description)
    const storedTypeDetail = storedText(itemTypeDetail)
    const detail = {
      itemName,
      description: stored,
      itemRarity,
      itemTypeDetail: storedTypeDetail,
      availableLevel,
      fame,
      card,
      hasIcon,
      updatedAt
    }

    const others = this.labItemDetails.filter((candidate) => candidate.itemName !== itemName)
    this.labItemDetails = [...others, detail]

    return new Response(null, { status: 204 })
  }

  /** 운영 app처럼 이름이 겹치면 409로 답한다. 아이콘 형식 검증은 운영 app 테스트가 맡는다. */
  private addLabCurrency({
    name,
    description,
    icon
  }: LabCurrencyRequest & { icon: string }): Response {
    if (this.labCurrencies.some((currency) => currency.name === name)) {
      return failure(409, 'LAB_CURRENCY_DUPLICATE')
    }

    const id = this.labCurrencies.length + 1
    const stored = storedText(description)
    const updatedAt = this.now()
    const added = { id, name, description: stored, updatedAt }
    this.labCurrencies = [...this.labCurrencies, added]
    this.labCurrencyIcons.set(id, icon)

    return json(201, { id })
  }

  private updateLabCurrency(id: number, { name, description, icon }: LabCurrencyRequest): Response {
    if (this.labCurrencies.some((currency) => currency.name === name && currency.id !== id)) {
      return failure(409, 'LAB_CURRENCY_DUPLICATE')
    }

    this.labCurrencies = this.labCurrencies.map((currency) => {
      if (currency.id !== id) {
        return currency
      }

      const stored = storedText(description)
      const updatedAt = this.now()

      return { ...currency, name, description: stored, updatedAt }
    })

    if (icon !== undefined) {
      this.labCurrencyIcons.set(id, icon)
    }

    return new Response(null, { status: 204 })
  }

  private readSkilltabFile(path: string): Response {
    const file = this.skilltabFiles[path]

    if (file === undefined) {
      return new Response(null, { status: 404 })
    }

    return json(200, file)
  }

  private readPatchSkills(url: URL): Response {
    const query = Object.fromEntries(url.searchParams)
    const { jobId = '', jobGrowId = '', role } = query
    const list = this.patchSkills[patchSkillKey(jobId, jobGrowId, role)] ?? NO_PATCH_SKILLS

    this.patchSkillQueries.push(query)

    return json(200, list)
  }

  private setPatchSkillVisibility({
    jobId,
    jobGrowId,
    skillName,
    shown
  }: PatchSkillVisibilityRequest): Response {
    const prefix = patchSkillKey(jobId, jobGrowId, '')

    for (const [key, list] of Object.entries(this.patchSkills)) {
      if (key.startsWith(prefix)) {
        for (const skill of list.skills.filter(({ name }) => name === skillName)) {
          skill.shown = shown
        }
      }
    }

    return new Response(null, { status: 204 })
  }

  private setPatchSkillLevelCap({
    jobId,
    jobGrowId,
    skillName,
    maxLevel
  }: PatchSkillLevelCapRequest): Response {
    const prefix = patchSkillKey(jobId, jobGrowId, '')

    for (const [key, list] of Object.entries(this.patchSkills)) {
      if (key.startsWith(prefix)) {
        for (const skill of list.skills.filter(({ name }) => name === skillName)) {
          skill.levelCap = maxLevel
        }
      }
    }

    return new Response(null, { status: 204 })
  }

  private changeContentClearSetting(id: string, body: unknown): Response {
    const target = this.contentClearSettings.find((candidate) => candidate.id === id)

    if (target === undefined) {
      return failure(404, 'CONTENT_CLEAR_NOT_FOUND')
    }

    Object.assign(target, body)

    return new Response(null, { status: 204 })
  }
}
