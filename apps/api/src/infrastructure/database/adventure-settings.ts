import {
  type DatabaseClient,
  createDatabaseAdventureSettingsStore,
  readOwnedAdventureCharacters
} from '@dfragon/database'
import type {
  AdventureSettingsRepository,
  OwnedAdventureScope
} from '#application/adventure-guild/repository.js'
import { readPublicAdventureActivity } from './adventure-activity.js'
import { DatabaseAdventureGuildRepository } from './adventure-guild.js'
import { DatabaseTimelineSyncRequestRepository } from './character-timeline.js'

export function createAdventureSettingsRepository(
  client: DatabaseClient,
  development: boolean
): AdventureSettingsRepository {
  const store = createDatabaseAdventureSettingsStore(client)

  return {
    ...store,
    publicActivity: (adventureId, seasonId) =>
      client.$transaction(
        (transaction) =>
          readPublicAdventureActivity(transaction, adventureId, seasonId, new Date()),
        { isolationLevel: 'RepeatableRead' }
      ),
    withOwned: (accountId, adventureId, action) =>
      store.withOwned(accountId, adventureId, (transaction, adventureName) => {
        const repository = new DatabaseAdventureGuildRepository(transaction)
        const timelineRequests = development
          ? undefined
          : new DatabaseTimelineSyncRequestRepository(transaction)
        const scope: OwnedAdventureScope = {
          adventureId,
          adventureName,
          repository,
          timelineRequests,
          readCharacters: () => readOwnedAdventureCharacters(transaction, accountId, adventureId)
        }

        return action(scope)
      })
  }
}
