import { createFileRoute } from '@tanstack/react-router'
import { indexResponse } from '#app/site-index'

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: ({ request }) => indexResponse('xml', request.signal)
    }
  }
})
