import { createFileRoute } from '@tanstack/react-router'
import { SkillCodePage } from '#pages/skill-code'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/skill-code')({
  head: () => pageHead({ title: '스킬 비교', path: '/skill-code', indexed: false }),
  component: SkillCodePage
})
