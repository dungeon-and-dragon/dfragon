import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'

export const server = setupServer(
  http.get('*/site-posts', () => HttpResponse.json({ posts: [] })),
  http.get('*/site-posts/:kind/:slug', () => new HttpResponse(null, { status: 404 })),
  http.get('*/api/world-boss/rankings', () =>
    HttpResponse.json({ weekStart: null, jobs: [], entries: [] })
  ),
  http.get(
    '*/api/public/adventures/by-character/:serverId/:characterId',
    () => new HttpResponse(null, { status: 404 })
  )
)
