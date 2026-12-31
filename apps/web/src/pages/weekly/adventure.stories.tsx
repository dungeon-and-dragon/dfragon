import type { Meta, StoryObj } from '@storybook/react-vite'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { adventureHandlers as account } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { adventureHandlers } from './api/adventure.handlers'
import { OwnedWeeklyPage } from './OwnedAdventurePages'

const session = [account.member, account.single]
const detailPath = '/adventures/owned/31'

const meta = {
  component: OwnedWeeklyPage,
  title: 'Screens/모험단',
  parameters: { layout: 'fullscreen', msw: [...session, ...adventureHandlers.adventure] }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const 모험단: Story = {
  tags: ['ui-example-adventure-list'],
  render: () => <StoryRoute path={detailPath} />
}

export const 시즌10: Story = {
  render: () => <StoryRoute path={`${detailPath}?season=10`} />
}

export const 시즌9: Story = {
  render: () => <StoryRoute path={`${detailPath}?season=9`} />
}

export const 받는중: Story = {
  parameters: { msw: [...session, ...adventureHandlers.loading] },
  render: () => <StoryRoute path={detailPath} />
}

export const 받지못함: Story = {
  parameters: { msw: [...session, ...adventureHandlers.failure] },
  render: () => <StoryRoute path={detailPath} />
}

export const 장비: Story = {
  render: () => <StoryRoute path={`${detailPath}/equipment`} />
}

export const 장비_다른서버: Story = {
  render: () => <StoryRoute path={`${detailPath}/equipment?server=siroco`} />
}

export const 장비_받는중: Story = {
  parameters: { msw: [...session, ...adventureHandlers.loading] },
  render: () => <StoryRoute path={`${detailPath}/equipment`} />
}

export const 장비_받지못함: Story = {
  parameters: { msw: [...session, ...adventureHandlers.failure] },
  render: () => <StoryRoute path={`${detailPath}/equipment`} />
}

export const 장비_캐릭터없음: Story = {
  parameters: { msw: [...session, ...adventureHandlers.emptyEquipment] },
  render: () => <StoryRoute path={`${detailPath}/equipment`} />
}

export const 타임라인: Story = {
  render: () => <StoryRoute path={`${detailPath}/timeline`} />
}

export const 타임라인_획득: Story = {
  render: () => <StoryRoute path={`${detailPath}/timeline?kind=acquisition`} />
}

export const 타임라인_받는중: Story = {
  parameters: { msw: [...session, ...adventureHandlers.loading] },
  render: () => <StoryRoute path={`${detailPath}/timeline`} />
}

export const 타임라인_받지못함: Story = {
  parameters: { msw: [...session, ...adventureHandlers.failure] },
  render: () => <StoryRoute path={`${detailPath}/timeline`} />
}
