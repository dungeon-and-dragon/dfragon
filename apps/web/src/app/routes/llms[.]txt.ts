import { createFileRoute } from '@tanstack/react-router'
import { indexResponse } from '#app/site-index'

export const Route = createFileRoute('/llms.txt')({
  server: {
    handlers: {
      GET: ({ request }) => indexResponse('txt', request.signal)
    }
  }
})
