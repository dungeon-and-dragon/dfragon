import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { guildHandlers } from './api/guild.handlers'
import { GuildPage } from './GuildPage'

const meta = {
  component: GuildPage,
  title: 'Screens/길드',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 길드: Story = {
  parameters: { msw: [guildHandlers.members(48)] },
  render: () => <StoryRoute path="/guilds/guild-1" />
}

export const 길드원없음: Story = {
  parameters: { msw: [guildHandlers.members(0)] },
  render: () => <StoryRoute path="/guilds/guild-1" />
}

export const 받는중: Story = {
  parameters: { msw: [guildHandlers.loading] },
  render: () => <StoryRoute path="/guilds/guild-1" />
}

export const 받지못함: Story = {
  parameters: { msw: [guildHandlers.failure] },
  render: () => <StoryRoute path="/guilds/guild-1" />
}
