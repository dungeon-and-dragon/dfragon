import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { useState } from 'react'
import { AccountSessionProvider } from '#entities/account'
import { storyRankedCharacters } from '#entities/ranking/api/ranked-characters.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import {
  adventureHandlers,
  publicAdventureHandlers
} from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { AdventureLink } from './AdventureLink'
import { AdventureRosterDialog, type RosterCharacter } from './AdventureRosterDialog'
import { PublicAdventureRosterDialog } from './PublicAdventureRosterDialog'

const meta = {
  title: 'Patterns/모험단',
  parameters: { publicWebTheme: true },
  decorators: [
    (Story) => (
      <StoryFrame>
        <Story />
      </StoryFrame>
    )
  ]
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>
const adventure = { adventureId: '31', adventureName: '모험단1', hasVisibleCharacters: true }
const characters = storyRankedCharacters(13)

function VisitorRoster(): React.JSX.Element {
  const [open, setOpen] = useState(true)

  function close(): void {
    setOpen(false)
  }

  return (
    <AccountSessionProvider>
      <AdventureLink
        name={adventure.adventureName}
        serverId="cain"
        characterId="story-character-1"
        eager
      />
      {open && <PublicAdventureRosterDialog adventure={adventure} close={close} />}
    </AccountSessionProvider>
  )
}

export const 공개캐릭터: Story = {
  parameters: {
    msw: [
      adventureHandlers.guest,
      ...publicAdventureHandlers,
      http.get(`${API_BASE_URL}/public/adventures/by-character/cain/story-character-1`, () =>
        HttpResponse.json(adventure)
      )
    ]
  },
  render: () => <VisitorRoster />
}

function SelectedRoster(): React.JSX.Element {
  const [open, setOpen] = useState(true)
  const [current, setCurrent] = useState<RosterCharacter>(characters[1]!)

  function close(): void {
    setOpen(false)
  }

  function select(character: RosterCharacter): void {
    setCurrent(character)
    close()
  }

  function show(): void {
    setOpen(true)
  }

  return (
    <>
      <button type="button" className="link focus-ring" aria-haspopup="dialog" onClick={show}>
        {adventure.adventureName}
      </button>
      {open && (
        <AdventureRosterDialog
          name={adventure.adventureName}
          current={current}
          roster={{ status: 'ready', characters }}
          retry={show}
          close={close}
          select={select}
        />
      )}
    </>
  )
}

export const 현재캐릭터: Story = {
  render: () => <SelectedRoster />
}
