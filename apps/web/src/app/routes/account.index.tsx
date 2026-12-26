import { createFileRoute } from '@tanstack/react-router'
import { AccountPage } from '#pages/account'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/account/')({
  head: () => pageHead({ title: '계정 설정', path: '/account', indexed: false }),
  component: AccountPage
})
