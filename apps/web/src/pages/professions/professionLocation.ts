import { PROFESSION_RECIPE_KEY_PATTERN } from '@dfragon/lib/professions'
import { z } from 'zod'

export const PROFESSIONS_HOME = '/professions'
export const PROFESSION_PATHS = {
  alchemist: '/professions/alchemist',
  doll_controller: '/professions/doll-controller',
  enchanter: '/professions/enchanter'
} as const

const professionSearch = z.object({
  recipe: z.string().regex(PROFESSION_RECIPE_KEY_PATTERN).optional().catch(undefined),
  recipes: z.literal('all').optional().catch(undefined)
})

type ProfessionSearch = z.infer<typeof professionSearch>

export function parseProfessionSearch(search: Record<string, unknown>): ProfessionSearch {
  const { recipe, recipes } = search

  return professionSearch.parse({ recipe, recipes })
}
