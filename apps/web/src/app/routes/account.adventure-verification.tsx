import { createFileRoute } from '@tanstack/react-router'
import { AdventureVerificationPage } from '#pages/account'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/account/adventure-verification')({
  head: () =>
    pageHead({ title: '모험단 인증', path: '/account/adventure-verification', indexed: false }),
  component: AdventureVerificationPage
})
