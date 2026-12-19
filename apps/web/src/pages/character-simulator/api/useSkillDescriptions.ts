import { createContext, useContext } from 'react'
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

const skillDescriptionsSchema = z.object({ skills: z.array(skillDescriptionSchema) })

export type SkillDescription = z.output<typeof skillDescriptionSchema>

export const SkillDescriptionSource = createContext<Readonly<{
  identity: CharacterIdentity
  skillIdsByName: ReadonlyMap<string, string>
}> | null>(null)

export function useSkillDescription(name: string): SkillDescription | undefined {
  const source = useContext(SkillDescriptionSource)
  const skillName = name.trim()
  const skillId = source?.skillIdsByName.get(skillName)
  const result = useLoadedResult(
    [
      'character',
      source?.identity.serverId,
      source?.identity.characterId,
      SKILL_DESCRIPTIONS_PATH,
      skillId
    ],
    async () => {
      if (source === null || skillId === undefined) {
        return null
      }

      const { skills } = await requestCharacterJson(
        source.identity,
        `${SKILL_DESCRIPTIONS_PATH}/${encodeURIComponent(skillId)}`,
        skillDescriptionsSchema
      )

      const description = skills[0] ?? null

      return description
    },
    { enabled: skillId !== undefined }
  )

  const skill = result.status === 'success' ? result.value : null

  if (skill?.name.trim() === skillName) {
    return skill
  }

  return undefined
}
