import { createFileRoute } from '@tanstack/react-router'
import { CharacterSkillRatesPage, parseSimulatorSearch } from '#pages/character-simulator'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/c/$serverId/$characterId_/skill-rates')({
  validateSearch: parseSimulatorSearch,
  head: ({ params: { serverId, characterId } }) => {
    const path = `/c/${encodeURIComponent(serverId)}/${encodeURIComponent(characterId)}/skill-rates`

    return pageHead({ title: '스킬 퍼쿨', path, indexed: false })
  },
  component: CharacterSkillRatesPage
})
