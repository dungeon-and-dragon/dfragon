import type {
  CharacterCandidateCacheEntry,
  StoredAdventureName,
  StoredCharacterCandidateCache,
  StoredCharacterScoreRow,
  StoredCharacterSearchInput,
  StoredCharacterSearchRow
} from '@dfragon/database'

export interface CharacterCandidateCacheStore {
  read(characterName: string, now: Date): Promise<StoredCharacterCandidateCache | null>
  write(
    characterName: string,
    entry: CharacterCandidateCacheEntry,
    signal: AbortSignal
  ): Promise<boolean>
}

export interface CharacterSearchRepository {
  readAdventureNames(
    characters: readonly { serverId: string; characterId: string }[]
  ): Promise<StoredAdventureName[]>
  readCharacterScores(
    characters: readonly { serverId: string; characterId: string }[]
  ): Promise<StoredCharacterScoreRow[]>
  searchCharacters(input: StoredCharacterSearchInput): Promise<StoredCharacterSearchRow[]>
}
