import { createFileRoute } from '@tanstack/react-router'
import { SkillCodePage } from '#pages/skill-code'
import { isDevelopmentSite } from '#shared/config/development-site'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/skill-code')({
  ssr: true,
  head: ({ match }) =>
    pageHead({
      title: '스킬 비교',
      path: '/skill-code',
      description:
        '캐릭터 이름이나 스킬 트리 코드를 입력해 같은 전직의 두 스킬 트리를 비교해 보세요.',
      indexed: !isDevelopmentSite && Object.keys(match.search).length === 0
    }),
  component: SkillCodePage
})
