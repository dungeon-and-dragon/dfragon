import type { ReactNode } from 'react'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { CharacterSearchCards, CharacterSearchPanel } from '#pages/character-search'
import { ListBox } from '#shared/ui/ListBox'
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

export function StoryPendingCharacterSearch(): React.JSX.Element {
  const query = { characterName: '캐릭터', serverId: 'all' }
  const results = (
    <div className="site-panel">
      <ListBox name={query.characterName}>
        <CharacterSearchCards result={{ status: 'loading' }} characterPage="detail" />
      </ListBox>
    </div>
  )

  return (
    <StorySearchFrame path="/">
      <CharacterSearchPanel query={query} results={results} />
    </StorySearchFrame>
  )
}
