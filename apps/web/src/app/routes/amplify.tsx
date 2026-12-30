import { createFileRoute } from '@tanstack/react-router'
import { AmplifyPage } from '#pages/amplify'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/amplify')({
  ssr: true,
  head: () => pageHead({ title: '강화, 증폭 기댓값 계산기', path: '/amplify' }),
  component: AmplifyPage
})
