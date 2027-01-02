import {
  type CharacterTimelineEventRow,
  type DatabaseTransaction,
  type StoredWeeklyCharacter,
  readAdventureWeeklyCharacters,
  readCharactersTimelineEvents,
  readPublicAdventureWeeklyRoster
} from '@dfragon/database'
import {
  type AdventureWeeklyClears,
  type WeeklyClearScope,
  toAdventureWeeklyClears
} from '#domain/adventure-guild/index.js'
import { CLEAR_CODES } from '@dfragon/server-core/domain/character-timeline/index.js'
import { startOfResetWeek } from '@dfragon/server-core/domain/seoul-time.js'
import { parseTimelineClearRow } from './timeline-rows.js'

export function parseAdventureWeeklyClears(
  characters: readonly StoredWeeklyCharacter[],
  events: readonly CharacterTimelineEventRow[],
  weekStart: Date,
  scope: WeeklyClearScope
): AdventureWeeklyClears {
  const records = events.map((event) => {
    const clears = parseTimelineClearRow(event)

    return { ...event, clears }
  })

  return toAdventureWeeklyClears(characters, records, weekStart, scope)
}

export async function readAdventureWeeklyClears(
  client: DatabaseTransaction,
  adventureId: bigint,
  now: Date
): Promise<AdventureWeeklyClears> {
  const weekStart = startOfResetWeek(now)
  const characters = await readAdventureWeeklyCharacters(client, adventureId)

  return readWeeklyClearsForCharacters(client, characters, weekStart, 'owned')
}

export async function readPublicAdventureWeeklyClears(
  client: DatabaseTransaction,
  adventureId: bigint,
  now: Date
) {
  const weekStart = startOfResetWeek(now)
  const roster = await readPublicAdventureWeeklyRoster(client, adventureId)
  if (roster === null) {
    return null
  }

  const { adventureName, characters } = roster
  const weekly = await readWeeklyClearsForCharacters(client, characters, weekStart, 'public')

  return { adventureId, adventureName, ...weekly }
}

async function readWeeklyClearsForCharacters(
  client: DatabaseTransaction,
  characters: readonly StoredWeeklyCharacter[],
  weekStart: Date,
  scope: WeeklyClearScope
): Promise<AdventureWeeklyClears> {
  const events =
    characters.length > 0
      ? await readCharactersTimelineEvents(client, characters, CLEAR_CODES, weekStart)
      : []

  return parseAdventureWeeklyClears(characters, events, weekStart, scope)
}
