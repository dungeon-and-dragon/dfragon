import { type DecodedSkillCode, decodedSkillCodeSchema } from '#entities/catalog'
import {
  characterDetailViewSchema,
  isSameCharacter,
  isSearchableCharacterName,
  type SearchedCharacter
} from '#entities/character'
import { requestCharacterJson } from '#entities/character-detail'
import { characterSearchQuery } from '#features/character-search'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { ALL_CHARACTER_SERVERS } from '#shared/config/server-options'
import type { CharacterFilter } from '#pages/skill-code/model/character-filter'
import type { RosterCharacter } from '#widgets/character-table'

const MIN_CODE_LENGTH = 20
const MAX_CODE_LENGTH = 800
const INVALID_CODE = '잘못된 스킬 트리 코드'
const LOAD_ERROR = '스킬 창을 받지 못했습니다.'

export type SkillCharacter = Pick<RosterCharacter, 'serverId' | 'characterId' | 'characterName'>

type LoadedCode = {
  status: 'loaded'
  text: string
  code: string
  decoded: DecodedSkillCode
  character: SkillCharacter | undefined
}

export type SearchResults = { status: 'results'; text: string; matches: RosterCharacter[] }
type InputError = { status: 'error'; text: string; message: string }
type LoadResult = LoadedCode | InputError
export type CodeInput = { status: 'draft' | 'loading'; text: string } | LoadResult

function rosterCharacterOf(row: SearchedCharacter): RosterCharacter {
  const role = row.score?.calculator === 'buff' ? 'buffer' : null

  return { ...row, role, level: null, jobId: null, jobGrowId: null }
}

async function decode(
  code: string,
  signal: AbortSignal,
  character?: SkillCharacter
): Promise<LoadResult> {
  const text = character?.characterName ?? code
  if (code.length < MIN_CODE_LENGTH || code.length > MAX_CODE_LENGTH) {
    return { status: 'error', text, message: INVALID_CODE }
  }

  const request = dfragonHttp.post(`${API_BASE_URL}/skill-codes/decode`, { json: { code }, signal })
  const response = await request
  if (response.status === 400) {
    return { status: 'error', text, message: INVALID_CODE }
  }

  if (response.status !== 200) {
    return { status: 'error', text, message: LOAD_ERROR }
  }

  const parsed = decodedSkillCodeSchema.safeParse(await request.json())
  if (!parsed.success || !parsed.data.jobId || parsed.data.jobId.includes(code)) {
    return { status: 'error', text, message: LOAD_ERROR }
  }

  return { status: 'loaded', text, code, decoded: parsed.data, character }
}

async function loadCharacter(character: SkillCharacter, signal: AbortSignal): Promise<LoadResult> {
  const schema = characterDetailViewSchema
    .pick({ character: true, skillStyle: true })
    .refine((detail) => isSameCharacter(detail.character, character))
  const detail = await requestCharacterJson(character, '', schema, { signal })
  const code = detail.skillStyle?.hash?.trim()
  if (!code) {
    return { status: 'error', text: character.characterName, message: '스킬 트리 코드 없음' }
  }

  return decode(code, signal, character)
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
    const exact = rows.filter(({ characterName }) => characterName === text)
    const matches = exact.length
      ? exact
      : rows.filter(({ characterName }) => characterName.startsWith(text))
    if (matches.length === 0) {
      return { status: 'error', text, message: '캐릭터를 찾지 못했습니다.' }
    }

    if (matches.length === 1) {
      return await loadCharacter(rosterCharacterOf(matches[0]), signal)
    }

    return { status: 'results', text, matches: matches.map(rosterCharacterOf) }
  } catch {
    return { status: 'error', text, message: LOAD_ERROR }
  }
}
