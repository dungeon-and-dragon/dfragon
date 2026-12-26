import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import {
  ClearDetailPage,
  clearGroupName,
  contentAddressOf,
  isKnownContentId,
  nightmareSearchOf,
  parseClearDetailSearch
} from '#pages/clears'
import { pageHead } from '#shared/lib/page-head'

export const Route = createFileRoute('/clears/$content')({
  ssr: true,
  validateSearch: parseClearDetailSearch,
  // 컨텐츠 id로 연 상세 주소의 북마크가 깨지지 않게 그 컨텐츠의 묶음 주소로 넘긴다.
  beforeLoad: ({ params: { content }, search: { week } }) => {
    const { group, stage } = contentAddressOf(content)
    const nightmareSearch = nightmareSearchOf(group, week)

    if (nightmareSearch !== undefined) {
      throw redirect({ to: '/clears/closed/nightmare', search: nightmareSearch, replace: true })
    }

    if (isKnownContentId(content)) {
      throw redirect({
        to: '/clears/$content',
        params: { content: group },
        search: { stage, week },
        replace: true
      })
    }

    if (clearGroupName(group) === undefined) {
      throw notFound()
    }
  },
  head: ({ params: { content } }) => {
    const groupName = clearGroupName(content)
    const title = groupName !== undefined ? `${groupName} 클리어 집계` : '클리어 집계'

    return pageHead({ indexed: false, title, path: `/clears/${encodeURIComponent(content)}` })
  },
  component: ClearDetailPage
})
