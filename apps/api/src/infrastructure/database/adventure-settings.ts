import {
  type DatabaseClient,
  createDatabaseAdventureSettingsStore,
  hasAdventureTimelineSyncRequests,
  readOwnedAdventureCharacters,
  readPublicAdventureCharacterKeys
} from '@dfragon/database'
import type {
  AdventureSettingsRepository,
  OwnedAdventureScope
} from '#application/adventure-guild/repository.js'
import { readPublicAdventureActivity } from './adventure-activity.js'
import { DatabaseAdventureGuildRepository } from './adventure-guild.js'
import { readPublicAdventureWeeklyClears } from './adventure-weekly.js'
import { DatabaseTimelineSyncRequestRepository } from './character-timeline.js'

export function createAdventureSettingsRepository(
  client: DatabaseClient,
  development: boolean
): AdventureSettingsRepository {
  const store = createDatabaseAdventureSettingsStore(client)

  return {
    ...store,
    publicWeekly: (adventureId) =>
      client.$transaction(
        (transaction) => readPublicAdventureWeeklyClears(transaction, adventureId, new Date()),
        { isolationLevel: 'RepeatableRead' }
      ),
    readPublicRefreshStatus(adventureId) {
      if (development) {
        return Promise.resolve({ characters: [], timelinePending: false })
      }

      return client.$transaction(
        async (transaction) => {
          const characters =
            (await readPublicAdventureCharacterKeys(transaction, adventureId)) ?? []
          const timelinePending =
            characters.length > 0 &&
            (await hasAdventureTimelineSyncRequests(transaction, adventureId, { publicOnly: true }))

          return { characters, timelinePending }
        },
        { isolationLevel: 'RepeatableRead' }
      )
    },
    requestPublicRefresh(adventureId, requestTimeline) {
      if (development) {
        return Promise.resolve([])
      }

      return client.$transaction(async (transaction) => {
        const characters = (await readPublicAdventureCharacterKeys(transaction, adventureId)) ?? []
        if (characters.length > 0) {
          await requestTimeline(characters, new DatabaseTimelineSyncRequestRepository(transaction))
        }

        return characters
      })
    },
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
