import type { WorldBossRankingsResponse } from '@dfragon/lib/world-boss-rankings'
import { HttpResponse, http } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'

export const WORLD_BOSS_RANKINGS_URL = `${API_BASE_URL}/world-boss/rankings`

// Storybook의 모험단 이미지 번호에 맞는 직업을 사용한다.
const sampleJobs = [
  [10, '귀검사(남)', '버서커'],
  [3, '거너(여)', '레인저'],
  [4, '귀검사(여)', '블레이드'],
  [2, '마법사(여)', '인챈트리스'],
  [6, '나이트', '팔라딘'],
  [11, '마법사(남)', '빙결사'],
  [12, '격투가(여)', '넨마스터'],
  [9, '도적', '쿠노이치'],
  [8, '아처', '뮤즈'],
  [7, '총검사', '요원']
] as const

const entries = sampleJobs.map(([imageNumber, jobName, jobGrowName], index) => {
  const score = 5_100_000 - index * 12_000
  const serverId = index % 2 === 0 ? 'cain' : 'casillas'
  const characterId = index === 8 ? null : String(imageNumber).padStart(32, '0')
  const characterName = `캐릭터${index + 1}`

  return { jobName, jobGrowName, rank: 1, score, serverId, characterId, characterName }
})

export const worldBossRankingsFixture: WorldBossRankingsResponse = {
  weekStart: '2026-12-24',
  entries
}

export const worldBossRankingsHandler = http.get(WORLD_BOSS_RANKINGS_URL, () =>
  HttpResponse.json(worldBossRankingsFixture)
)

export const rankingPortrait = http.get(
  'https://img-api.neople.co.kr/df/servers/:serverId/characters/:characterId',
  ({ params }) => {
    if (String(params.characterId).startsWith('story-character-')) {
      return
    }

    const number = Number(params.characterId)

    if (Number.isInteger(number) && number >= 1 && number <= 12) {
      return fetch(`./boards/adventure2978/${String(number).padStart(2, '0')}.png`)
    }

    return new HttpResponse(null, { status: 404 })
  }
)
