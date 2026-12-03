import { createFileRoute } from '@tanstack/react-router'
import { CharacterSkillRatesPage } from '#pages/character-skill-rates'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/c/$serverId/$characterId_/skill-rates')({
  head: ({ params: { serverId, characterId } }) => {
    const path = `/c/${encodeURIComponent(serverId)}/${encodeURIComponent(characterId)}/skill-rates`

    return pageHead({ title: '스킬 퍼쿨', path, indexed: false })
  },
  component: CharacterSkillRatesPage
})
