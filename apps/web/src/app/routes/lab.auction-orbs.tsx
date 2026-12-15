import { createFileRoute } from '@tanstack/react-router'
import { LabAuctionOrbsPage } from '#pages/lab-auction-orbs'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/lab/auction-orbs')({
  head: () => pageHead({ title: '실험실 경매 보주', path: '/lab/auction-orbs' }),
  component: LabAuctionOrbsPage
})
