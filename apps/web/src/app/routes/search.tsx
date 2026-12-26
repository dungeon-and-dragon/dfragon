import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/search')({
  ssr: true,
  beforeLoad: () => {
    throw redirect({ to: '/', search: true, hash: true, replace: true, statusCode: 301 })
  }
})
