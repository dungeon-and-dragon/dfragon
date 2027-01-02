import { createFileRoute } from '@tanstack/react-router'
import { LabEpicSoulsPage } from '#pages/lab-epic-souls'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/lab/epic-souls')({
  head: () =>
    pageHead({
      title: '숨은 에소찾기',
      path: '/lab/epic-souls',
      description:
        '모험단 캐릭터의 에픽 장비를 레전더리로 낮추면 돌려받는 에픽 소울을 캐릭터별, 부위별로 확인해 보세요.'
    }),
  component: LabEpicSoulsPage
})
