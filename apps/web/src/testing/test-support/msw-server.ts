import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'

export const server = setupServer(
  http.get(
    '*/api/public/adventures/by-character/:serverId/:characterId',
    () => new HttpResponse(null, { status: 404 })
  )
)
