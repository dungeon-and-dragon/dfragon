import { matchingOathSetId } from '@dfragon/lib/oath-set-options'
import { type DecodedSkillCode, decodedSkillCodeSchema } from '#entities/catalog'
import {
  characterDetailViewSchema,
  isSameCharacter,
  isSearchableCharacterName,
  type CharacterDisplay,
  type SearchedCharacter,
  toMainEquipmentSet
} from '#entities/character'
import { requestCharacterJson } from '#entities/character-detail'
import { characterNameMatches, characterSearchQuery } from '#features/character-search'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { ALL_CHARACTER_SERVERS } from '#shared/config/server-options'
import type { CharacterFilter } from '#pages/skill-code/model/character-filter'

const MIN_CODE_LENGTH = 20
const MAX_CODE_LENGTH = 800
const LOAD_ERROR = '스킬 창을 받지 못했습니다.'

export type SkillCharacter = Pick<SearchedCharacter, 'serverId' | 'characterId' | 'characterName'>

type CharacterSet = { id: number | null; name: string | null }

export type CharacterSets = {
  equipment: CharacterSet | null
  oath: CharacterSet | null
}

type SelectedSkillCharacter = CharacterDisplay & { sets: CharacterSets }

type LoadedCode = {
  status: 'loaded'
  text: string
  code: string
  decoded: DecodedSkillCode
  character: SelectedSkillCharacter | undefined
}

export type SearchResults = { status: 'results'; text: string; matches: SearchedCharacter[] }
type InputError = { status: 'error'; text: string; message: string }
type LoadResult = LoadedCode | InputError | { status: 'invalid-code' }
export type CodeInput = { status: 'draft' | 'loading'; text: string } | LoadedCode | InputError

async function decode(
  code: string,
  signal: AbortSignal,
  character?: SelectedSkillCharacter
): Promise<LoadResult> {
  const text = character?.characterName ?? code
  if (code.length < MIN_CODE_LENGTH || code.length > MAX_CODE_LENGTH) {
    return { status: 'invalid-code' }
  }

  const request = dfragonHttp.post(`${API_BASE_URL}/skill-codes/decode`, { json: { code }, signal })
  const response = await request
  if (response.status === 400) {
    return { status: 'invalid-code' }
  }

  if (response.status !== 200) {
    return { status: 'error', text, message: LOAD_ERROR }
  }

  const parsed = decodedSkillCodeSchema.safeParse(await request.json())
  if (!parsed.success || !parsed.data.jobId || parsed.data.jobId.includes(code)) {
    return { status: 'error', text, message: LOAD_ERROR }
  }

  if (parsed.data.skills.length === 0) {
    return { status: 'invalid-code' }
  }

  return { status: 'loaded', text, code, decoded: parsed.data, character }
}

async function loadCharacter(character: SkillCharacter, signal: AbortSignal): Promise<LoadResult> {
  const schema = characterDetailViewSchema
    .pick({
      character: true,
      card: true,
      skillStyle: true,
      equipment: true,
      oath: true
    })
    .refine((detail) => isSameCharacter(detail.character, character))
  const detail = await requestCharacterJson(character, '', schema, { signal })
  const code = detail.skillStyle?.hash?.trim()
  if (!code) {
    return { status: 'error', text: character.characterName, message: '스킬 트리 코드 없음' }
  }

  const equipmentSet = toMainEquipmentSet(detail.equipment.setItemInfo)
  const oathSet = detail.oath?.setInfo

  return decode(code, signal, {
    ...detail.character,
    characterName: detail.character.characterName?.trim() || character.characterName,
    role: detail.card?.role ?? null,
    sets: {
      equipment: equipmentSet && {
        id: matchingOathSetId(equipmentSet.id),
        name: equipmentSet.name
      },
      oath: oathSet ? { id: oathSet.setId, name: oathSet.setName } : null
    }
  })
}

export async function loadInput(
  text: string,
  signal: AbortSignal,
  selected?: SkillCharacter,
  characterFilter?: CharacterFilter
): Promise<LoadResult | SearchResults> {
  try {
    if (selected) {
      return await loadCharacter(selected, signal)
    }

    if (!isSearchableCharacterName(text)) {
      return await decode(text, signal)
    }

    const { queryFn } = characterSearchQuery(
      { serverId: ALL_CHARACTER_SERVERS, characterName: text },
      signal
    )
    const candidates = await queryFn()
    signal.throwIfAborted()
    const rows = characterFilter ? candidates.filter(characterFilter.matches) : candidates
    const matches = characterNameMatches(rows, text)
    if (matches.status === 'empty') {
      return { status: 'error', text, message: '캐릭터를 찾지 못했습니다.' }
    }

    if (matches.status === 'single') {
      return await loadCharacter(matches.character, signal)
    }

    return { status: 'results', text, matches: matches.characters }
  } catch {
    return { status: 'error', text, message: LOAD_ERROR }
  }
}
