import { z } from 'zod'
import type { CharacterIdentity } from '#entities/character'
import { requestCharacterJson } from '#entities/character-detail'
import { useLoadedResult } from '#shared/lib/useLoadedResult'

export const SKILL_DESCRIPTIONS_PATH = '/skill-descriptions'

const skillDescriptionSchema = z.object({
  name: z.string(),
  kind: z.enum(['active', 'passive']),
  description: z.string().nullable(),
  effect: z.string().nullable(),
  levels: z.array(
    z.object({
      level: z.number().int(),
      cooldown: z.number().nullable(),
      mp: z.number().nullable(),
      values: z.record(z.string(), z.union([z.number(), z.string()]).nullable())
    })
  )
})

// 스킬 탭 묶음과 이름으로 잇도록 이름으로 찾는 Map으로 만든다.
const skillDescriptionsSchema = z
  .object({ skills: z.array(skillDescriptionSchema) })
  .transform(
    ({ skills }): SkillDescriptions => new Map(skills.map((skill) => [skill.name.trim(), skill]))
  )

export type SkillDescription = z.output<typeof skillDescriptionSchema>
export type SkillDescriptions = ReadonlyMap<string, SkillDescription>

const NO_DESCRIPTIONS: SkillDescriptions = new Map()

/** 설명은 없어도 화면을 쓸 수 있어, 받는 중이거나 받지 못하면 비어 있다. */
export function useSkillDescriptions(
  { serverId, characterId }: CharacterIdentity,
  enabled: boolean
): SkillDescriptions {
  const result = useLoadedResult(
    ['character', serverId, characterId, SKILL_DESCRIPTIONS_PATH],
    () =>
      requestCharacterJson(
        { serverId, characterId },
        SKILL_DESCRIPTIONS_PATH,
        skillDescriptionsSchema
      ),
    { enabled }
  )

  if (result.status !== 'success') {
    return NO_DESCRIPTIONS
  }

  return result.value
}
