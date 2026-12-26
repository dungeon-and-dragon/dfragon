import { delay, HttpResponse, http } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { ownedCharactersUrl } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { storyAdventureCharacters, storyEpicSouls, storyRecoveries } from './epic-souls.fixture'

export const EPIC_SOUL_RECOVERY_URL = `${API_BASE_URL}/characters/:serverId/:characterId/epic-soul-recovery`

const STORY_CHARACTER_PREFIX = 'story-character-'

function failure(message: string) {
  return HttpResponse.json({ error: { code: 'INTERNAL_SERVER_ERROR', message } }, { status: 500 })
}

const characters = http.get(ownedCharactersUrl, ({ params }) => {
  if (params.adventureId === '32') {
    const adventureName = '모험단2'
    const characters = storyAdventureCharacters(8)
      .characters.slice(6)
      .map((character) => ({
        ...character,
        adventureName
      }))

    return HttpResponse.json({ adventureName, characters })
  }

  return HttpResponse.json(storyAdventureCharacters())
})
const noAdventure = http.get(ownedCharactersUrl, () =>
  HttpResponse.json(storyAdventureCharacters(0))
)
const charactersLoading = http.get(ownedCharactersUrl, async () => {
  await delay('infinite')
})
const charactersFailure = http.get(ownedCharactersUrl, () =>
  failure('모험단 캐릭터를 받지 못했습니다.')
)
const recoveries = http.get(EPIC_SOUL_RECOVERY_URL, ({ params }) => {
  const number = Number(String(params.characterId).replace(STORY_CHARACTER_PREFIX, ''))
  const recovery = storyRecoveries()[number - 1] ?? null

  return HttpResponse.json(recovery)
})
const refreshRecoveries = http.post(EPIC_SOUL_RECOVERY_URL, ({ params }) => {
  const number = Number(String(params.characterId).replace(STORY_CHARACTER_PREFIX, ''))
  const recovery = storyRecoveries()[number - 1] ?? storyEpicSouls([], 2)

  return HttpResponse.json(recovery)
})
const recoveriesLoading = http.get(EPIC_SOUL_RECOVERY_URL, async () => {
  await delay('infinite')
})

export const epicSoulsHandlers = {
  characters,
  noAdventure,
  charactersLoading,
  charactersFailure,
  recoveries,
  refreshRecoveries,
  recoveriesLoading
}
