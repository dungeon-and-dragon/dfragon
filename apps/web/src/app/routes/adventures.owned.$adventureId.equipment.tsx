import { createFileRoute } from '@tanstack/react-router'
import { OwnedEquipmentPage, parseEquipmentSearch } from '#pages/weekly'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/adventures/owned/$adventureId/equipment')({
  head: ({ params }) =>
    pageHead({
      title: '모험단 장비',
      path: `/adventures/owned/${encodeURIComponent(params.adventureId)}/equipment`,
      indexed: false
    }),
  validateSearch: parseEquipmentSearch,
  component: OwnedEquipmentPage
})
