import { CHARACTER_SERVER_NAMES, type ListScore, RANKING_JOBS } from '#entities/character'
import type {
  GrowRanking,
  NightmareRankedCharacter,
  NightmareRanking
} from '#pages/clears/nightmare/nightmare-ranking'

const CHARACTERS_PER_GROW = 100
const SERVER_IDS = Object.keys(CHARACTER_SERVER_NAMES) as (keyof typeof CHARACTER_SERVER_NAMES)[]
// 2026-12-03 게임 랭킹의 전직별 1위(약 120만~133만)와 100위(약 27만~95만) 폭을 흉내 낸 합성 액션 포인트다.
const TOP_SCORE = 1_330_000
const TOP_STEP = 2_000
const RANK_STEP = 5_000
const TRIAL_STEPS = [1_250_000, 1_150_000, 1_050_000, 950_000, 850_000] as const
const FAME_BASE = 110_000
const FAME_DIVISOR = 50
// 전직마다 장비 점수 대비 액션 포인트가 다르게 나오도록 비율을 7단계로 돌리고, 캐릭터마다 ±5%를 흔든다.
// story에서 클리어하지 않은 캐릭터 행이 보이도록 몇 명마다 한 명은 클리어 기록이 없게 둔다.
const UNCLEARED_EVERY = 4
const SCORE_RATIOS = [0.7, 0.74, 0.78, 0.82, 0.86, 0.9, 0.94] as const
const SCORE_SWING = [-0.05, 0.02, -0.01, 0.05, 0, -0.03, 0.03] as const
const BUFF_SCORE_RATIO = 4
// 버퍼 전직이다. 남자 크루세이더는 목록 하나에 딜러와 버퍼가 섞인다.
const BUFFER_GROWS = new Set(['크루세이더(여)', '인챈트리스', '뮤즈', '패러메딕'])

function trialsOf(actionPoint: number): number[] {
  if (actionPoint >= TRIAL_STEPS[0]) {
    return [3, 3, 3, 3]
  }

  if (actionPoint >= TRIAL_STEPS[1]) {
    return [3, 3, 3, 2]
  }

  if (actionPoint >= TRIAL_STEPS[2]) {
    return [3, 3, 3, 1]
  }

  if (actionPoint >= TRIAL_STEPS[3]) {
    return [3, 3, 3, 0]
  }

  if (actionPoint >= TRIAL_STEPS[4]) {
    return [0, 3, 3, 0]
  }

  return [0, 0, 0, 0]
}

function scoreOf(
  growName: string,
  growIndex: number,
  index: number,
  actionPoint: number
): ListScore {
  const isMaleCrusaderBuffer = growName === '크루세이더(남)' && index % 2 === 1
  if (BUFFER_GROWS.has(growName) || isMaleCrusaderBuffer) {
    const buffScore = Math.round(actionPoint * BUFF_SCORE_RATIO)

    return { calculator: 'buff', value: buffScore, approximate: null }
  }

  const ratio =
    (SCORE_RATIOS[growIndex % SCORE_RATIOS.length] ?? 0.8) +
    (SCORE_SWING[index % SCORE_SWING.length] ?? 0)
  const equipmentScore = Math.round(actionPoint * ratio)

  return { calculator: 'equipment', value: equipmentScore, approximate: null }
}

function charactersOf(growName: string, growIndex: number): NightmareRankedCharacter[] {
  const top = TOP_SCORE - growIndex * TOP_STEP

  return Array.from({ length: CHARACTERS_PER_GROW }, (_, index) => {
    const rank = index + 1
    const actionPoint = top - index * (RANK_STEP + growIndex * 40)
    const serverId = SERVER_IDS[(growIndex + index) % SERVER_IDS.length] ?? 'cain'
    const number = String(growIndex * CHARACTERS_PER_GROW + rank).padStart(4, '0')
    const characterId = number.padStart(32, '0')
    const trials = trialsOf(actionPoint)
    const maxFame = FAME_BASE + Math.round(actionPoint / FAME_DIVISOR)
    const maxScore = scoreOf(growName, growIndex, index, actionPoint)
    const cleared = index % UNCLEARED_EVERY !== UNCLEARED_EVERY - 1

    return {
      rank,
      actionPoint,
      serverId,
      characterId,
      characterName: `캐릭터${number}`,
      trials,
      maxFame,
      maxScore,
      cleared
    }
  })
}

// 남자 크루세이더는 딜러, 버퍼 칩이 같은 전직 id라 랭킹에는 한 번만 있다.
function rankedGrows(): (Omit<GrowRanking, 'characters'> & { name: string })[] {
  const grows = RANKING_JOBS.flatMap(({ jobId, name: jobName, grows }) =>
    grows.map(({ jobGrowId, name }) => {
      const growName = name === '크루세이더' ? `크루세이더${jobName.slice(-3)}` : name

      return { jobId, jobGrowId, name: growName }
    })
  )

  return grows.filter(
    (grow, index) =>
      grows.findIndex(
        (other) => other.jobId === grow.jobId && other.jobGrowId === grow.jobGrowId
      ) === index
  )
}

const fixtureGrows = rankedGrows().map(({ jobId, jobGrowId, name }, index) => {
  const characters = charactersOf(name, index)

  return { jobId, jobGrowId, characters }
})

export const nightmareRankingFixture: NightmareRanking = {
  season: '20261105',
  collectedAt: '2026-12-02T18:27:53.000Z',
  grows: fixtureGrows
}
