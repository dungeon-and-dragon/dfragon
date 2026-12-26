import {
  CHARACTER_SERVER_NAMES,
  type CharacterCardScore,
  type CharacterDetailView,
  type ListScore
} from '#entities/character'
import { dealerCard } from '#entities/character/api/character-cards.fixture'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'

const DEALER_DETAIL = storyCharacterDetail('dealer')
const BUFFER_DETAIL = storyCharacterDetail('buffer')
const SCORE_VERSIONS = dealerCard.score!.versions
export const ADVENTURE_NAME = '모험단1'
export const ADVENTURE_ID = '31'
const CURRENT_CHARACTER_NUMBER = 15

const JOBS = [
  ['귀검사(남)', '웨펀마스터', 'dealer'],
  ['마법사(여)', '인챈트리스', 'buffer'],
  ['거너(여)', '레인저', 'dealer'],
  ['귀검사(여)', '블레이드', 'dealer'],
  ['프리스트(남)', '크루세이더', 'buffer'],
  ['나이트', '팔라딘', 'dealer'],
  ['총검사', '요원', 'dealer'],
  ['아처', '뮤즈', 'buffer'],
  ['도적', '쿠노이치', 'dealer'],
  ['귀검사(남)', '버서커', 'dealer'],
  ['마법사(남)', '빙결사', 'dealer'],
  ['격투가(여)', '넨마스터', 'dealer'],
  ['아처', '트래블러', 'dealer']
] as const

const PORTRAIT_BOUNDS = [
  [51, 67, 95, 140],
  [13, 65, 105, 142],
  [50, 76, 85, 134],
  [57, 86, 113, 121],
  [51, 43, 81, 166],
  [50, 96, 137, 113],
  [31, 64, 123, 151],
  [45, 102, 105, 103],
  [46, 75, 93, 135],
  [59, 77, 90, 133],
  [33, 18, 83, 189],
  [65, 93, 65, 115],
  [42, 101, 109, 103],
  [25, 78, 138, 131],
  [61, 67, 72, 142],
  [32, 79, 123, 126],
  [62, 86, 120, 118],
  [48, 62, 77, 141],
  [51, 96, 132, 114],
  [31, 54, 113, 157],
  [51, 91, 96, 114],
  [52, 58, 92, 149],
  [34, 56, 127, 164],
  [22, 22, 115, 188],
  [43, 78, 88, 129],
  [59, 101, 87, 107]
] as const

const characterFixtures = storyRankedCharacters(PORTRAIT_BOUNDS.length)
type PortraitBounds = readonly [left: number, top: number, width: number, height: number]

export type RosterCharacter = Pick<
  CharacterDetailView['character'],
  'serverId' | 'characterId' | 'jobName' | 'jobGrowName' | 'fame'
> & {
  characterName: string
  imageUrl: string
  portraitBounds: PortraitBounds
  role: 'dealer' | 'buffer'
  score: ListScore
  visible: boolean
}

export const roster = PORTRAIT_BOUNDS.map((portraitBounds, index): RosterCharacter => {
  const fixture = characterFixtures[index]!
  const number = index + 1
  const [jobName, grow, role] = JOBS[index % JOBS.length]!
  const { serverId, characterId, fame } = fixture
  const value = role === 'buffer' ? 4_120_000 - index * 1_700 : 1_388_832 - index * 613
  const character: RosterCharacter = {
    serverId,
    characterId,
    characterName: fixture.characterName,
    imageUrl: `./boards/adventure2978/${String(number).padStart(2, '0')}.png`,
    portraitBounds,
    jobName,
    jobGrowName: `眞 ${grow}`,
    role,
    fame,
    score: {
      calculator: role === 'buffer' ? 'buff' : 'equipment',
      value,
      approximate: null
    },
    visible: number !== 12
  }

  if (number === CURRENT_CHARACTER_NUMBER) {
    const { jobName, jobGrowName, serverId, fame } = DEALER_DETAIL.character
    const score = DEALER_DETAIL.card?.score

    return {
      ...character,
      jobName,
      jobGrowName,
      serverId,
      fame,
      role: 'dealer',
      score: {
        calculator: 'equipment',
        value: score?.value ?? score?.approximate?.value ?? 1_369_647,
        approximate: score?.approximate ?? null
      }
    }
  }

  return character
})

export const currentCharacter = roster[CURRENT_CHARACTER_NUMBER - 1]!
export const outsideCharacter = { ...currentCharacter, characterId: 'story-no-public-card' }

export const additionalCharacters: readonly RosterCharacter[] = roster.map((character, index) => {
  const number = roster.length + index + 1

  return {
    ...character,
    characterId: `story-character-${number}`,
    characterName: `캐릭터${number}`,
    visible: true
  }
})

export const edgeCaseRoster: readonly RosterCharacter[] = roster.map((character, index) => {
  if (index === CURRENT_CHARACTER_NUMBER) {
    return { ...character, characterName: '아주긴캐릭터이름예시16', fame: null, score: null }
  }

  if (index === CURRENT_CHARACTER_NUMBER + 1 && character.score !== null) {
    return {
      ...character,
      score: { ...character.score, approximate: { source: 'common_level_skip_computed' } }
    }
  }

  return character
})

function detailScoreOf(score: ListScore): CharacterCardScore | null {
  if (score === null) {
    return null
  }

  const { calculator, value, approximate } = score

  if (approximate === null) {
    return { calculator, value, skipped: null, approximate: null, versions: SCORE_VERSIONS }
  }

  return {
    calculator,
    value: null,
    skipped: { kind: 'unresolved', message: '장비 정보 부족' },
    approximate: { ...approximate, value, warning: '근사값' },
    versions: SCORE_VERSIONS
  }
}

export function detailFor(character: RosterCharacter): CharacterDetailView {
  const detail = character.role === 'buffer' ? BUFFER_DETAIL : DEALER_DETAIL
  const { serverId, characterId, characterName, jobName, jobGrowName, fame } = character
  const score = detailScoreOf(character.score)

  return {
    ...detail,
    character: {
      ...detail.character,
      serverId,
      serverName: CHARACTER_SERVER_NAMES[serverId],
      characterId,
      characterName,
      adventureName: ADVENTURE_NAME,
      jobName,
      jobGrowName,
      fame
    },
    card: { role: character.role, score }
  }
}
