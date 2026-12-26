import { createFileRoute } from '@tanstack/react-router'
import { ArchivePage } from '#pages/archive'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/archive')({
  ssr: true,
  head: () => pageHead({ indexed: false, title: '아카이브', path: '/archive' }),
  component: ArchivePage
})
