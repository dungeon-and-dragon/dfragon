import { isSameCharacter, isSearchableCharacterName } from '#entities/character'
import type { RosterCharacter } from '#widgets/character-table'
import type { SkillWindow } from '#entities/catalog'
import {
  CODE_A,
  CODE_B,
  CODE_INVALID,
  CODE_LEGACY_B,
  CODE_LEVEL_105,
  CODE_MISMATCH_B,
  CODE_UNAWAKENED,
  treeA,
  treeB,
  treeLegacyB,
  treeLevel105,
  treeUnawakened
} from './skill-tree'

export type Scene =
  | 'empty'
  | 'search'
  | 'loading'
  | 'invalid'
  | 'single'
  | 'second'
  | 'compare'
  | 'compare-b'
  | 'mismatch'
  | 'legacy'
  | 'awakening'
  | 'level'

type SearchCharacter = RosterCharacter & { code: string; image: string }

function character(
  index: number,
  characterName: string,
  serverId: RosterCharacter['serverId'],
  code: string
): SearchCharacter {
  return {
    characterName,
    serverId,
    characterId: `story-skill-code-${index}`,
    jobId: null,
    jobGrowId: null,
    jobName: '프리스트(여)',
    jobGrowName: '진 이단심판관',
    level: 115,
    role: 'dealer',
    fame: 128_300 - index * 517,
    score: { calculator: 'equipment', value: 472_900 - index * 8_415, approximate: null },
    image: `./boards/adventure2978/${String(index).padStart(2, '0')}.png`,
    code
  }
}

export const characters = [
  character(1, '캐릭터1', 'cain', CODE_A),
  character(2, '캐릭터2', 'diregie', CODE_B),
  character(3, '캐릭터3', 'cain', CODE_A),
  character(4, '캐릭터3', 'bakal', CODE_B),
  character(5, '캐릭터4', 'anton', CODE_A),
  character(6, '캐릭터5', 'prey', CODE_B),
  character(7, '캐릭터6', 'hilder', CODE_A),
  character(8, '캐릭터7', 'siroco', CODE_B),
  character(9, '캐릭터8', 'casillas', CODE_A),
  character(10, '캐릭터9', 'cain', CODE_B),
  character(11, '캐릭터10', 'prey', CODE_A),
  character(12, '캐릭터11', 'bakal', CODE_B),
  character(13, '캐릭터12', 'hilder', CODE_A),
  character(14, '캐릭터13', 'diregie', CODE_B),
  character(15, '캐릭터14', 'siroco', CODE_A),
  character(16, '캐릭터15', 'anton', CODE_B)
]

export type SearchResults = { status: 'results'; text: string; matches: SearchCharacter[] }

const trees = new Map<string, SkillWindow>([
  [CODE_A, treeA],
  [CODE_B, treeB],
  [CODE_LEGACY_B, treeLegacyB],
  [CODE_LEVEL_105, treeLevel105],
  [CODE_UNAWAKENED, treeUnawakened]
])

export type SearchInput =
  | { status: 'draft' | 'loading'; text: string }
  | { status: 'error'; text: string; message: string }
  | { status: 'loaded'; text: string; code: string; tree: SkillWindow; character?: RosterCharacter }

export function comparisonLimit(code: string): string | null {
  if (code === CODE_UNAWAKENED) {
    return '진 각성 전, 비교 불가'
  }

  if (code === CODE_LEVEL_105) {
    return '115레벨 외, 비교 불가'
  }

  return null
}

function loadCode(code: string, character?: RosterCharacter): SearchInput {
  const text = character?.characterName ?? code
  if (code === CODE_MISMATCH_B) {
    return { status: 'error', text, message: '직업 또는 전직 불일치' }
  }

  const tree = trees.get(code)
  if (!tree) {
    return { status: 'error', text, message: '잘못된 스킬 트리 코드' }
  }

  return { status: 'loaded', text, code, tree, character }
}

export function isCodeInput(text: string): boolean {
  return text.startsWith('SAMPLE-') || (text.length > 0 && !isSearchableCharacterName(text))
}

const CHARACTER_NOT_FOUND = '캐릭터를 찾지 못했습니다.'

export function loadCharacter(selected: RosterCharacter): SearchInput {
  const match = characters.find((candidate) => isSameCharacter(candidate, selected))
  if (!match) {
    return { status: 'error', text: selected.characterName, message: CHARACTER_NOT_FOUND }
  }

  return loadCode(match.code, match)
}

export function searchInput(text: string): SearchInput | SearchResults {
  if (isCodeInput(text)) {
    return loadCode(text)
  }

  const exact = characters.filter(({ characterName }) => characterName === text)
  const matches =
    exact.length > 0
      ? exact
      : characters.filter(({ characterName }) => characterName.startsWith(text))
  if (matches.length === 0) {
    return { status: 'error', text, message: CHARACTER_NOT_FOUND }
  }

  if (matches.length === 1) {
    return loadCharacter(matches[0])
  }

  return { status: 'results', text, matches }
}

export function initialFirst(scene: Scene): SearchInput {
  switch (scene) {
    case 'empty':
    case 'second':
      return { status: 'draft', text: '' }
    case 'loading':
      return { status: 'loading', text: CODE_A }
    case 'invalid':
      return loadCode(CODE_INVALID)
    case 'awakening':
      return loadCode(CODE_UNAWAKENED)
    case 'level':
      return loadCode(CODE_LEVEL_105)
    default:
      return loadCharacter(characters[0])
  }
}

export function initialSecond(scene: Scene): SearchInput {
  switch (scene) {
    case 'second':
    case 'compare':
    case 'compare-b':
      return loadCharacter(characters[1])
    case 'legacy':
      return loadCode(CODE_LEGACY_B)
    case 'mismatch':
      return loadCode(CODE_MISMATCH_B)
    default:
      return { status: 'draft', text: '' }
  }
}
