import type { CharacterActivityInput, ClearRecordInput, ContentClearInput } from '@dfragon/database'
import {
  type ClearContent,
  toContentClearInput
} from '@dfragon/server-core/domain/content-clears/index.js'
import { latestRecentActivity } from '#domain/character-activity/index.js'
import { toClearRecordInput } from '#domain/content-clears/index.js'
import type { CollectedCharacter } from './population-collection.js'
import type { ClearCollectionRepository } from './repository.js'

export type CollectedInputs = {
  clears: ContentClearInput[]
  records: ClearRecordInput[]
  activities: CharacterActivityInput[]
}

type CollectedInputRepository = Pick<
  ClearCollectionRepository,
  'recordClears' | 'recordRecords' | 'recordActivities'
>

export function toCollectedInputs(
  collected: readonly CollectedCharacter[],
  contents: readonly ClearContent[],
  checkedAt: Date,
  isCollectedWeek: (clear: ContentClearInput) => boolean
): CollectedInputs {
  const inputs: CollectedInputs = { clears: [], records: [], activities: [] }

  for (const { character, rows } of collected) {
    const lastActiveAt = latestRecentActivity(rows, checkedAt)

    if (lastActiveAt !== undefined) {
      const { serverId, characterId } = character
      inputs.activities.push({ serverId, characterId, lastActiveAt })
    }

    for (const row of rows) {
      const clear = toContentClearInput(character, row, contents)
      if (clear !== undefined && isCollectedWeek(clear)) {
        inputs.clears.push(clear)
      }

      const record = toClearRecordInput(character, row)
      if (record !== undefined) {
        inputs.records.push(record)
      }
    }
  }

  return inputs
}

export async function recordCollectedInputs(
  repository: CollectedInputRepository,
  { clears, records, activities }: CollectedInputs
): Promise<void> {
  if (clears.length > 0) {
    await repository.recordClears(clears)
  }

  if (records.length > 0) {
    await repository.recordRecords(records)
  }

  if (activities.length > 0) {
    await repository.recordActivities(activities)
  }
}
