import {
  CHARACTER_SERVER_NAMES,
  characterImageUrl,
  type SearchedCharacter
} from '#entities/character'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'

// 캐릭터와 모험단 이름은 실제 값이 아닌 합성 값이다.

export function searchedCharacterRow({
  serverId = 'prey',
  characterId,
  characterName = '합성',
  adventureName = null
}: {
  serverId?: 'cain' | 'prey'
  characterId: string
  characterName?: string
  adventureName?: string | null
}) {
  return {
    serverId,
    characterId,
    characterName,
    serverName: CHARACTER_SERVER_NAMES[serverId],
    fame: 1000,
    imageUrl: `https://img-api.neople.co.kr/df/servers/${serverId}/characters/${characterId}?zoom=1`,
    adventureName,
    jobName: null,
    jobGrowName: null
  }
}

export function storySearchedCharacters(count: number): SearchedCharacter[] {
  return storyRankedCharacters(count).map((character, index) => {
    const { serverId, characterId, characterName, adventureName } = character
    const serverName = CHARACTER_SERVER_NAMES[serverId]
    const imageUrl = characterImageUrl(character)
    const missingDetails = index === 2
    const fame = missingDetails ? null : character.fame
    const jobName = missingDetails ? null : character.jobName
    const jobGrowName = missingDetails ? null : character.jobGrowName
    const score = missingDetails ? null : character.score

    return {
      serverId,
      characterId,
      characterName,
      serverName,
      fame,
      imageUrl,
      adventureName,
      jobName,
      jobGrowName,
      score
    }
  })
}
