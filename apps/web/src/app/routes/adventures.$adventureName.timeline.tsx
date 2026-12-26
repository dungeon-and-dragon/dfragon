import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/adventures/$adventureName/timeline')({
  beforeLoad: () => {
    throw redirect({ to: '/adventures', search: { adventureId: 'all' }, replace: true })
  }
})
