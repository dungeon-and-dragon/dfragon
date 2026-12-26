import { StatusChip } from '@dfragon/ui'
import { RANKING_JOBS } from '#entities/character'
import { storyAdventureWeekly } from '#pages/weekly/api/adventure.fixture'
import { growSprite } from '#widgets/ranking-filter'
import type { WeeklyCharacter } from '#entities/adventure-guild'

export type BoardCharacter = WeeklyCharacter & { visible: boolean }

export const CLEAR_NAMES = storyAdventureWeekly.clearNames

const ADVENTURES = [
  {
    profiles: [0, 1, 2, 3, 4, 5, 6, 7],
    fameOffsets: [0, -70, -30, 40, -135, 63, -104, 15]
  },
  {
    profiles: [2, 3, 4, 5, 0, 1, 4, 7],
    fameOffsets: [93, -29, 57, -110, 0, -90, 4, -150]
  },
  {
    profiles: [4, 0, 1, 7, 6, 7, 0, 6],
    fameOffsets: [224, -180, 0, -48, -70, -30, -40, -129]
  }
]

export const INITIAL_CHARACTERS: BoardCharacter[] = ADVENTURES.flatMap((adventure, index) =>
  adventure.profiles.map((profileIndex, memberIndex) => {
    const character = storyAdventureWeekly.characters[profileIndex]!
    const group = index + 1
    const number = index * adventure.profiles.length + memberIndex + 1
    const score =
      character.score !== null
        ? { ...character.score, value: character.score.value + group * 4200 }
        : null
    const fameOffset = adventure.fameOffsets[memberIndex] ?? 0
    const fame = character.fame !== null ? character.fame + fameOffset : null

    return {
      ...character,
      characterId: `story-character-${number}`,
      characterName: `캐릭터${number}`,
      adventureName: `모험단${group}`,
      visible: number % 5 !== 0,
      fame,
      score
    }
  })
)

export const ROLE_NAMES = { dealer: '딜러', buffer: '버퍼', synergy: '시너지' } as const

export function CharacterPortrait({ character }: { character: BoardCharacter }) {
  const job = RANKING_JOBS.find((option) => option.name === character.jobName)
  const growName = character.jobGrowName?.replace('眞 ', '')
  const grow = job?.grows.find(
    (option) => option.name === growName && (!option.role || option.role === character.role)
  )
  const sprite = job !== undefined && grow !== undefined ? growSprite(job, grow) : undefined

  if (sprite === undefined) {
    return <span className="absolute inset-0 bg-inset" />
  }

  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 bg-no-repeat"
      style={{
        backgroundImage: `url(${sprite.src})`,
        backgroundSize: '839px auto',
        backgroundPosition: `-${sprite.x + 30}px -${sprite.y + 1}px`
      }}
    />
  )
}

export function ClearDetails({ character }: { character: BoardCharacter }) {
  return (
    <dl className="tanstack-details" aria-label={`${character.characterName} 주간 클리어`}>
      {CLEAR_NAMES.map((clear) => {
        const completed = character.weeklyClears.some(
          (entry) => entry.kind === clear.kind && entry.name === clear.name
        )

        return (
          <div key={`${clear.kind}/${clear.name}`}>
            <dt>{clear.name}</dt>
            <dd>
              <StatusChip tone={completed ? 'success' : 'neutral'}>
                {completed ? '완료' : '미완료'}
              </StatusChip>
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
