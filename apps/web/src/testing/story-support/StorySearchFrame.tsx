import type { ReactNode } from 'react'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { TestQueryClient } from '#testing/test-support/test-query-client'
import { TestRouter } from '#testing/test-support/test-router'

export function StorySearchFrame({ path, children }: { path: string; children: ReactNode }) {
  return (
    <TestQueryClient>
      <TestRouter path={path}>
        <AccountSessionProvider>
          <SiteFrame blogPosts={[]}>{children}</SiteFrame>
        </AccountSessionProvider>
      </TestRouter>
    </TestQueryClient>
  )
}
