import { createFileRoute } from '@tanstack/react-router'
import { ConsentPage } from '#pages/account'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/account/consent')({
  head: () => pageHead({ title: '가입 약관', path: '/account/consent', indexed: false }),
  component: ConsentPage
})
