import { createFileRoute } from '@tanstack/react-router'
import { AdventureVerificationPage } from '#pages/account'
import { pageHead } from '#shared/lib/page-head'

const ADVENTURE_ID = /^[1-9][0-9]{0,18}$/

function parseSearch(search: Record<string, unknown>): { adventureId?: string } {
  if (typeof search.adventureId === 'string' && ADVENTURE_ID.test(search.adventureId)) {
    return { adventureId: search.adventureId }
  }

  return {}
}

export const Route = createFileRoute('/account/adventure-verification')({
  head: () =>
    pageHead({ title: '모험단 인증', path: '/account/adventure-verification', indexed: false }),
  validateSearch: parseSearch,
  component: AdventureVerificationPage
})
