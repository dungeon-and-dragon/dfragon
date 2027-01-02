import type { SimulatorCatalogRepository } from '#application/simulator-catalog/repository.js'
import { createSimulatorCatalogService } from '#application/simulator-catalog/index.js'
import { simulatorCatalogRoutes } from '#presentation/http/simulator-catalog/index.js'
import { createSitePostService } from '#application/site-posts/index.js'
import type { SitePostRepository } from '#application/site-posts/repository.js'
import { sitePostRoutes } from '#presentation/http/site-posts/index.js'
import type { AuctionOrbRepository } from '#application/auction-orbs/repository.js'
import { AuctionOrbService } from '#application/auction-orbs/index.js'
import { AuctionOrbController } from '#presentation/http/auction-orbs/index.js'
import { Hono } from 'hono'
import { except } from 'hono/combine'
import type { CollectionRepository } from '#application/collection/repository.js'
import { CollectionService } from '#application/collection/index.js'
import type { ContentClearSettingRepository } from '#application/content-clear-settings/repository.js'
import { ContentClearSettingService } from '#application/content-clear-settings/index.js'
import type { JobRepository } from '#application/jobs/repository.js'
import { JobService } from '#application/jobs/index.js'
import type { LabCandidateRepository } from '#application/lab-candidates/repository.js'
import { LabCandidateService } from '#application/lab-candidates/index.js'
import type { LabCurrencyRepository } from '#application/lab-currencies/repository.js'
import { LabCurrencyService } from '#application/lab-currencies/index.js'
import type { LabItemDetailRepository } from '#application/lab-item-details/repository.js'
import { LabItemDetailService } from '#application/lab-item-details/index.js'
import type { LabItemRepository } from '#application/lab-items/repository.js'
import { LabItemService } from '#application/lab-items/index.js'
import type { MemberRepository } from '#application/members/repository.js'
import { MemberService } from '#application/members/index.js'
import type { PatchSkillRepository } from '#application/patch-skills/repository.js'
import { PatchSkillService } from '#application/patch-skills/index.js'
import type { ProfessionRecipeRepository } from '#application/profession-recipes/repository.js'
import { ProfessionRecipeService } from '#application/profession-recipes/index.js'
import type { QueueRepository } from '#application/queues/repository.js'
import { QueueService } from '#application/queues/index.js'
import type { SearchFilterRepository } from '#application/search-filters/repository.js'
import { SearchFilterService } from '#application/search-filters/index.js'
import type { StatsSettingRepository } from '#application/stats-settings/repository.js'
import { StatsSettingService } from '#application/stats-settings/index.js'
import { CollectionController } from '#presentation/http/collection/index.js'
import { ContentClearSettingController } from '#presentation/http/content-clear-settings/index.js'
import { JobController } from '#presentation/http/jobs/index.js'
import {
  limitLargeJsonBody,
  limitJsonBody,
  requireJsonContentType
} from '#presentation/http/json-request.js'
import { LabCandidateController } from '#presentation/http/lab-candidates/index.js'
import { LabCurrencyController } from '#presentation/http/lab-currencies/index.js'
import { LabItemDetailController } from '#presentation/http/lab-item-details/index.js'
import { LabItemController } from '#presentation/http/lab-items/index.js'
import { MemberController } from '#presentation/http/members/index.js'
import { PatchSkillController } from '#presentation/http/patch-skills/index.js'
import { ProfessionRecipeController } from '#presentation/http/profession-recipes/index.js'
import { QueueController } from '#presentation/http/queues/index.js'
import { SearchFilterController } from '#presentation/http/search-filters/index.js'
import { StatsSettingController } from '#presentation/http/stats-settings/index.js'

// 아이콘, 제조법 최대 300건, 카탈로그 범위 최대 120개를 받는 경로는 일반 JSON 한도를 넘을 수 있다.
const LARGE_BODY_PATHS = [
  '/api/site-posts',
  '/api/site-posts/:id',
  '/api/auction-orbs',
  '/api/lab-currencies/*',
  '/api/lab-item-details/*',
  '/api/lab-candidates/icon',
  '/api/profession-recipes',
  '/api/simulator-catalog'
]

export interface OpsRouteOptions {
  readonly simulatorCatalog?: SimulatorCatalogRepository
  readonly auctionOrbs: AuctionOrbRepository
  readonly statsSettings?: StatsSettingRepository
  readonly sitePosts?: SitePostRepository
  readonly jobs: JobRepository
  readonly members?: MemberRepository
  readonly readQueueCounts: QueueRepository['readCounts']
  readonly collection: CollectionRepository
  readonly contentClearSettings: ContentClearSettingRepository
  readonly labItems: LabItemRepository
  readonly labCurrencies: LabCurrencyRepository
  readonly labItemDetails: LabItemDetailRepository
  readonly labCandidates: LabCandidateRepository
  readonly professionRecipes: ProfessionRecipeRepository
  readonly patchSkills: PatchSkillRepository
  readonly searchFilters: SearchFilterRepository
}

export function createOpsRoutes({
  statsSettings,
  sitePosts,
  auctionOrbs,
  simulatorCatalog,
  jobs,
  members,
  readQueueCounts,
  collection,
  contentClearSettings,
  labItems,
  labCurrencies,
  labItemDetails,
  labCandidates,
  professionRecipes,
  patchSkills,
  searchFilters
}: OpsRouteOptions): Hono {
  const auctionOrbController = new AuctionOrbController(
    new AuctionOrbService(auctionOrbs, labItems)
  )
  const queues: QueueRepository = { readCounts: readQueueCounts }
  const jobController = new JobController(new JobService(jobs))
  const queueController = new QueueController(new QueueService(queues))
  const collectionController = new CollectionController(new CollectionService(collection))
  const contentClearSettingController = new ContentClearSettingController(
    new ContentClearSettingService(contentClearSettings)
  )
  const labItemController = new LabItemController(new LabItemService(labItems, labCurrencies))
  const labCurrencyController = new LabCurrencyController(new LabCurrencyService(labCurrencies))
  const labItemDetailController = new LabItemDetailController(
    new LabItemDetailService(labItemDetails)
  )
  const labCandidateController = new LabCandidateController(new LabCandidateService(labCandidates))
  const patchSkillController = new PatchSkillController(new PatchSkillService(patchSkills))
  const professionRecipeController = new ProfessionRecipeController(
    new ProfessionRecipeService(professionRecipes)
  )
  const searchFilterController = new SearchFilterController(new SearchFilterService(searchFilters))
  const routes = new Hono()

  routes.use(requireJsonContentType, except(LARGE_BODY_PATHS, limitJsonBody))

  for (const path of LARGE_BODY_PATHS) {
    routes.use(path, limitLargeJsonBody)
  }

  routes.route('/api/auction-orbs', auctionOrbController.routes())
  routes.route('/api/jobs', jobController.routes())
  routes.route('/api/queues', queueController.routes())
  routes.route('/api/collection', collectionController.routes())
  routes.route('/api/content-clear-settings', contentClearSettingController.routes())
  routes.route('/api/lab-items', labItemController.routes())
  routes.route('/api/lab-currencies', labCurrencyController.routes())
  routes.route('/api/lab-item-details', labItemDetailController.routes())
  routes.route('/api/lab-candidates', labCandidateController.routes())
  routes.route('/api/profession-recipes', professionRecipeController.routes())
  routes.route('/api/patch-skills', patchSkillController.routes())
  routes.route('/api/search-filters', searchFilterController.routes())

  if (simulatorCatalog) {
    routes.route(
      '/api/simulator-catalog',
      simulatorCatalogRoutes(createSimulatorCatalogService(simulatorCatalog))
    )
  }

  if (statsSettings) {
    const controller = new StatsSettingController(new StatsSettingService(statsSettings))
    routes.route('/api/stats-settings', controller.routes())
  }

  if (members) {
    const service = new MemberService(members)
    const controller = new MemberController(service)
    routes.route('/api/members', controller.routes())
  }

  if (sitePosts) {
    const service = createSitePostService(sitePosts)
    routes.route('/api/site-posts', sitePostRoutes(service))
  }

  return routes
}
