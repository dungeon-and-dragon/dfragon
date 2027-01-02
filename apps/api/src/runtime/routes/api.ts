import { publicPostRoutes } from '#presentation/http/site-posts/index.js'
import type { AccessLogEnv } from '@dfragon/http-server'
import { Hono } from 'hono'
import { AccountController, simulatorPresetRoutes } from '#presentation/http/account/index.js'
import { AdventureVerificationController } from '#presentation/http/adventure-verification/index.js'
import {
  AdventureGuildController,
  OwnedAdventureController
} from '#presentation/http/adventure-guild/index.js'
import { CharacterDetailController } from '#presentation/http/character-detail/index.js'
import { CharacterHistoryController } from '#presentation/http/character-history/index.js'
import { CharacterImageController } from '#presentation/http/character-image/index.js'
import { CharacterSearchController } from '#presentation/http/character-search/index.js'
import { EpicSoulRecoveryController } from '#presentation/http/epic-soul-recovery/index.js'
import { EquipmentSimulationController } from '#presentation/http/equipment-simulation/index.js'
import { ClearStatsController } from '#presentation/http/content-clears/index.js'
import { HealthController } from '#presentation/http/health/index.js'
import { ItemDetailController } from '#presentation/http/item-detail/index.js'
import { LabItemController } from '#presentation/http/lab-items/index.js'
import { NeopleMaintenanceController } from '#presentation/http/neople-maintenance/index.js'
import { PackagePricesController } from '#presentation/http/package-prices/index.js'
import { ProfessionsController } from '#presentation/http/professions/index.js'
import { RankingStatsController } from '#presentation/http/ranking-stats/index.js'
import { SkillCodeController } from '#presentation/http/skill-codes/index.js'
import { SkillRatesController } from '#presentation/http/skill-rates/index.js'
import { SoulPriceController } from '#presentation/http/soul-prices/index.js'
import { AmplifyPriceController } from '#presentation/http/amplify-prices/index.js'
import { ConversionPriceController } from '#presentation/http/conversion-prices/index.js'
import { TodayGradeController } from '#presentation/http/today-grade/index.js'
import { VersionController } from '#presentation/http/version/index.js'
import { WorldBossRankingsController } from '#presentation/http/world-boss-rankings/index.js'
import type { ApiServices } from '#runtime/api-services.js'

export function createApiRoutes(services: ApiServices): Hono<AccessLogEnv> {
  const routes = new Hono<AccessLogEnv>()
  if (services.accountLogin !== undefined) {
    const { service, webOrigin, simulatorPresets } = services.accountLogin
    routes.route('/auth', new AccountController(service, webOrigin).routes())
    if (simulatorPresets !== undefined) {
      routes.route(
        '/account/simulator-presets',
        simulatorPresetRoutes(simulatorPresets, service, webOrigin)
      )
    }

    if (services.adventureSettings !== undefined) {
      const owned = new OwnedAdventureController(services.adventureSettings, service, webOrigin)
      routes.route('/account/adventures', owned.routes())
    }

    if (services.adventureVerificationService !== undefined) {
      const verification = new AdventureVerificationController(
        services.adventureVerificationService,
        service,
        webOrigin,
        services.verificationClock
      )
      routes.route('/account/adventure-verifications', verification.routes())
    }
  }

  const health = new HealthController(services.checkReady)
  routes.route('/health', health.routes())
  routes.route('/ready', health.readinessRoutes())

  if (services.readMaintenance) {
    routes.route(
      '/neople/maintenance',
      new NeopleMaintenanceController(services.readMaintenance).routes()
    )
  }

  routes.route('/site-posts', publicPostRoutes(services.sitePosts))
  routes.route('/version', new VersionController(services.buildInfo).routes())
  routes.route('/characters', new CharacterSearchController(services.search).routes())
  routes.route(
    '/characters',
    new CharacterDetailController(services.details, services.avatarPrices).routes()
  )
  routes.route(
    '/characters',
    new EquipmentSimulationController(services.equipmentSimulation, services.labItems).routes()
  )
  routes.route('/characters', new SkillRatesController(services.skillRates).routes())
  routes.route('/skill-codes', new SkillCodeController(services.skillCodes).routes())
  routes.route('/characters', new EpicSoulRecoveryController(services.epicSoulRecovery).routes())
  routes.route('/characters', new CharacterImageController(services.characterImage).routes())
  routes.route('/characters', new CharacterHistoryController(services.characterHistory).routes())
  routes.route(
    '/',
    new AdventureGuildController(
      services.adventureGuild,
      services.adventureSettings,
      services.accountLogin?.webOrigin
    ).routes()
  )
  routes.route('/', new RankingStatsController(services.rankingStats).routes())
  routes.route('/world-boss', new WorldBossRankingsController(services.worldBossRankings).routes())
  routes.route('/stats/clears', new ClearStatsController(services.clearStats).routes())
  routes.route('/lab', new LabItemController(services.labItems).routes())
  routes.route('/items', new TodayGradeController(services.todayGrade).routes())
  routes.route('/items', new SoulPriceController(services.soulPrices).routes())
  routes.route('/items', new AmplifyPriceController(services.amplifyPrices).routes())
  routes.route('/items', new ConversionPriceController(services.conversionPrices).routes())

  if (services.packagePrices) {
    routes.route('/blog/packages', new PackagePricesController(services.packagePrices).routes())
  }

  routes.route('/', new ProfessionsController(services.professions).routes())
  // Hono는 먼저 붙인 route부터 맞추므로, 고정 경로를 itemId로 받지 않게 그 뒤에 붙인다.
  routes.route('/items', new ItemDetailController(services.itemDetail).routes())

  return routes
}
