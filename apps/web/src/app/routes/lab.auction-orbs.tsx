import { createFileRoute } from '@tanstack/react-router'
import { LabAuctionOrbsPage } from '#pages/lab-auction-orbs'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/lab/auction-orbs')({
  head: () =>
    pageHead({
      title: '마부 현황',
      path: '/lab/auction-orbs',
      description:
        '경매 보주를 선택해 모험단 캐릭터별로 현재 마법부여와 비교하고 명성과 점수 변화를 확인해 보세요.'
    }),
  component: LabAuctionOrbsPage
})
