import { createFileRoute } from '@tanstack/react-router'
import { OwnedAdventureDetailPage } from '#pages/weekly'

export const Route = createFileRoute('/adventures/owned/$adventureId')({
  component: OwnedAdventureDetailPage
})
