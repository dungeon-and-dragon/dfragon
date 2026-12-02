import { z } from 'zod'
import { characterIdentitySchema, listScoreSchema } from '#entities/character'

// 시련은 게임 랭킹의 순서대로 캐릭터 HP 소실, 제한 시간 감소, 몬스터 무력화 증가, 몬스터 체력 증가이고 단계는 0~3이다.
export const TRIALS = ['HP 소실', '시간 감소', '무력화 증가', '체력 증가'] as const
export const MAX_TRIAL_LEVEL = 3

const rankedCharacterSchema = z.object({
  rank: z.number().int().positive(),
  actionPoint: z.number().int().nonnegative(),
  serverId: characterIdentitySchema.shape.serverId,
  characterId: characterIdentitySchema.shape.characterId.nullable(),
  characterName: z.string().min(1),
  trials: z.array(z.number().int().min(0).max(MAX_TRIAL_LEVEL)).length(TRIALS.length),
  // DFragon에 저장한 캐릭터의 최고 명성과 같은 종류 이력의 최고 점수다.
  maxFame: z.number().int().nonnegative().nullable(),
  maxScore: listScoreSchema,
  // 박제할 때 보상 칭호를 받은 기록이 있거나 시련을 하나라도 골랐으면 true다. 시련은 보스를 잡아야 남는다.
  cleared: z.boolean()
})

const growRankingSchema = z.object({
  jobId: z.string().min(1),
  jobGrowId: z.string().min(1),
  characters: z.array(rankedCharacterSchema)
})

export const nightmareRankingSchema = z.object({
  season: z.string().min(1),
  collectedAt: z.iso.datetime({ offset: true }),
  grows: z.array(growRankingSchema)
})

export type NightmareRanking = z.infer<typeof nightmareRankingSchema>
export type GrowRanking = z.infer<typeof growRankingSchema>
export type NightmareRankedCharacter = z.infer<typeof rankedCharacterSchema>
