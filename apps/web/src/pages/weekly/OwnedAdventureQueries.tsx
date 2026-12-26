import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'

export function OwnedAdventureQueries({
  children,
  retainInactive = false
}: {
  children: ReactNode
  retainInactive?: boolean
}): React.JSX.Element {
  const [client] = useState(() => {
    const cacheOptions = retainInactive ? {} : { gcTime: 0 }

    return new QueryClient({
      defaultOptions: {
        queries: { retry: false, ...cacheOptions }
      }
    })
  })
  useEffect(() => () => client.clear(), [client])

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
