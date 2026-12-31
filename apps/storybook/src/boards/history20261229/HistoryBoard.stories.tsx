import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { characterImageUrl } from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { adventureHandlers } from '#widgets/verified-adventure/api/verified-adventure.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import { HistoryFeedBoard } from './HistoryBoard'

const dealer = storyCharacterDetail('dealer')
const portrait = new URL(characterImageUrl(dealer.character))

const portraitHandler = http.get(`${portrait.origin}${portrait.pathname}`, async () => {
  const url = new URL('./boards/adventure2978/15.png', window.location.href)
  const image = await fetch(url)

  return HttpResponse.arrayBuffer(await image.arrayBuffer(), {
    headers: { 'Content-Type': 'image/png' }
  })
})

const msw = [portraitHandler, todayGradeHandlers.grade(85), adventureHandlers.guest]
const desktopViewport = boardViewport(1440)
const mobileViewport = boardViewport(390)

const meta = {
  id: 'boards-history20261229',
  title: 'Boards/캐릭터 히스토리 개편',
  tags: ['ui-reusable'],
  parameters: { ...boardParameters, publicWebTheme: true, msw },
  globals: desktopViewport
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const FeedDesktop: Story = {
  name: '히스토리 피드 PC 확정',
  render: () => <HistoryFeedBoard />
}

export const FeedMobile: Story = {
  name: '히스토리 피드 모바일 확정',
  globals: mobileViewport,
  render: () => <HistoryFeedBoard />
}
