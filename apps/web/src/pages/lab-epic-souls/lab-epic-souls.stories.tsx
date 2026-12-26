import type { Meta, StoryObj } from '@storybook/react-vite'
import { AccountSessionProvider } from '#entities/account'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { StoryScreen } from '#testing/story-support/StoryScreen'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { epicSoulsHandlers } from './api/epic-souls.handlers'
import { LabEpicSoulsPage } from './LabEpicSoulsPage'

const meta = {
  title: 'Screens/실험실 숨은 에소찾기',
  parameters: { layout: 'fullscreen', publicWebTheme: true },
  render: () => (
    <StoryFrame path="/lab/epic-souls">
      <AccountSessionProvider>
        <StoryScreen>
          <LabEpicSoulsPage />
        </StoryScreen>
      </AccountSessionProvider>
    </StoryFrame>
  )
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const single = [adventureHandlers.member, adventureHandlers.single]
const results = [
  oathCatalogHandlers.notUploaded,
  epicSoulsHandlers.characters,
  epicSoulsHandlers.recoveries,
  epicSoulsHandlers.refreshRecoveries
]

export const 에픽소울: Story = {
  parameters: { msw: [...single, ...results] }
}

export const 로그인전: Story = {
  parameters: { msw: [adventureHandlers.guest] }
}

export const 미연동: Story = {
  parameters: { msw: [adventureHandlers.member, adventureHandlers.unlinked] }
}

export const 모험단선택: Story = {
  tags: ['ui-example-verified-adventure'],
  parameters: { msw: [adventureHandlers.member, adventureHandlers.multiple, ...results] }
}

export const 목록받는중: Story = {
  parameters: { msw: [...single, epicSoulsHandlers.charactersLoading] }
}

export const 줄받는중: Story = {
  parameters: {
    msw: [
      ...single,
      oathCatalogHandlers.notUploaded,
      epicSoulsHandlers.characters,
      epicSoulsHandlers.recoveriesLoading
    ]
  }
}

export const 모험단없음: Story = {
  parameters: { msw: [...single, epicSoulsHandlers.noAdventure] }
}

export const 받지못함: Story = {
  parameters: { msw: [...single, epicSoulsHandlers.charactersFailure] }
}
