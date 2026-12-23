import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'

export function OwnedAdventureQueries({ children }: { children: ReactNode }): React.JSX.Element {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0 }
        }
      })
  )
  useEffect(() => () => client.clear(), [client])

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
