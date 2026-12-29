import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { CharacterStoryScreen } from '#testing/story-support/CharacterStoryScreen'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { details, type Role } from './headerEnhancements.fixture'

export function HeaderEnhancementsBoard({ role }: { role: Role }) {
  const { serverId, characterId } = details[role].character

  return (
    <StoryFrame path={`/c/${serverId}/${characterId}`}>
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          <CharacterStoryScreen initialTab="equipment" character={details[role].character} />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}
