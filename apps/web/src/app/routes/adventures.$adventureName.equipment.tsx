import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/adventures/$adventureName/equipment')({
  beforeLoad: () => {
    throw redirect({ to: '/adventures', search: { adventureId: 'all' }, replace: true })
  }
})
