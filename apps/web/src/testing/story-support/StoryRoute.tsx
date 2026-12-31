import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { useState } from 'react'
import { createQueryClient } from '#app/query-client'
import { routeTree } from '#app/routeTree.gen'
import { BrowserHostContext } from '#features/capture-search'
import { ErrorPage } from '#pages/error'
import { createStoryMultisearchHost } from '#pages/multisearch/api/multisearch.fixture'

function createStoryRouter(path: string) {
  const queryClient = createQueryClient()
  const history = createMemoryHistory({ initialEntries: [path] })

  return createRouter({
    routeTree,
    history,
    context: { queryClient },
    defaultErrorComponent: ErrorPage
  })
}

function StoryApp({ path }: { path: string }) {
  const [router] = useState(() => createStoryRouter(path))
  const [host] = useState(createStoryMultisearchHost)

  return (
    <BrowserHostContext value={host}>
      <QueryClientProvider client={router.options.context.queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </BrowserHostContext>
  )
}

export function StoryRoute({ path }: { path: string }) {
  return <StoryApp key={path} path={path} />
}
