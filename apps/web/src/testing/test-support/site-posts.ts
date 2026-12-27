import { http, HttpResponse } from 'msw'

export const forestBand = {
  kind: 'blog',
  slug: 'forest-band',
  title: '숲속의 유랑악단 패키지 주또주 분석',
  summary: '패키지 비교',
  publishedAt: '2026-12-27T11:56:24.248Z',
  sortOrder: 0,
  category: null,
  baselineDate: null,
  toolPath: null,
  analysisKey: 'forest-band'
}
export const publishedForestBand = [
  http.get('*/site-posts', () => HttpResponse.json({ posts: [{ ...forestBand, hasBody: true }] })),
  http.get('*/site-posts/blog/forest-band', () =>
    HttpResponse.json({ ...forestBand, bodyMarkdown: '## 보상\n\n카드와 칭호' })
  )
]
