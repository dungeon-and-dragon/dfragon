import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { useState } from 'react'
import { AccountSessionProvider } from '#entities/account'
import {
  type ManagementSelection,
  OwnedAdventureWorkspace,
  PublicAdventureScreen
} from '#pages/weekly'
import { storyAdventureWeekly } from '#pages/weekly/api/adventure.fixture'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { SiteFrame } from './SiteFrame'

const meta = {
  title: 'Screens/모험단 관리',
  parameters: { layout: 'fullscreen', publicWebTheme: true }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>
const ADVENTURES = [
  {
    adventureId: '31',
    adventureName: '모험단1',
    alias: '본계정',
    color: 'blue',
    needsVerification: false,
    defaultVisible: true,
    defaultWeekly: true
  },
  {
    adventureId: '32',
    adventureName: '모험단2',
    alias: '부계정',
    color: 'green',
    needsVerification: false,
    defaultVisible: true,
    defaultWeekly: false
  }
] as const

function sampleCharacters(adventureId: string) {
  const first = adventureId === '31'
  const adventure = first ? ADVENTURES[0] : ADVENTURES[1]
  const selected = first
    ? storyAdventureWeekly.characters.slice(0, 5)
    : storyAdventureWeekly.characters.slice(5)
  const characters = selected.map((character, index) => {
    const visible = index !== 1
    const weekly = index !== 2

    return { ...character, adventureName: adventure.adventureName, visible, weekly }
  })

  return { adventureName: adventure.adventureName, characters }
}

const publicCharacters = http.get(
  '/api/public/adventures/:adventureId/characters',
  ({ params }) => {
    const adventureId = String(params.adventureId)
    const { adventureName, characters } = sampleCharacters(adventureId)

    return HttpResponse.json({
      adventureId,
      adventureName,
      characters: characters.filter(({ visible }) => visible)
    })
  }
)

const handlers = [
  todayGradeHandlers.grade(85),
  http.get('/api/auth/session', () =>
    HttpResponse.json({
      account: { id: '1', username: 'profile1', displayName: '프로필1', avatarUrl: null }
    })
  ),
  http.get('/api/account/adventures', () => HttpResponse.json({ adventures: ADVENTURES })),
  http.get('/api/account/adventures/:adventureId/characters', ({ params }) =>
    HttpResponse.json(sampleCharacters(String(params.adventureId)))
  ),
  http.get('/api/account/adventures/:adventureId/weekly', ({ params }) => {
    const { adventureName, characters } = sampleCharacters(String(params.adventureId))

    return HttpResponse.json({
      adventureName,
      clearNames: storyAdventureWeekly.clearNames,
      characters: characters.filter(({ weekly }) => weekly)
    })
  }),
  publicCharacters
]

function Screen({ initial }: { initial: ManagementSelection }): React.JSX.Element {
  const [selection, setSelection] = useState(initial)

  return (
    <StoryFrame path="/adventures">
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          <OwnedAdventureWorkspace
            accountId="1"
            requestedId={selection.adventureId}
            panel={selection.panel}
            onNavigate={setSelection}
          />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}

export const 통합목록: Story = {
  name: '통합 목록',
  parameters: { msw: handlers },
  render: () => <Screen initial={{ adventureId: 'all' }} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: '통합 목록' }))
  }
}

export const 모험단별그룹: Story = {
  ...통합목록,
  name: '모험단별 그룹',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: '모험단별 그룹' }))
  }
}

export const 개별관리: Story = {
  name: '개별 관리',
  parameters: { msw: handlers },
  render: () => <Screen initial={{ adventureId: '31' }} />
}

export const 공개및숙제설정: Story = {
  name: '공개 및 숙제 설정',
  parameters: { msw: handlers },
  render: () => <Screen initial={{ adventureId: '31', panel: 'settings' }} />
}

export const 공개미리보기: Story = {
  name: '공개 미리보기',
  parameters: { msw: handlers },
  render: () => <Screen initial={{ adventureId: '31', panel: 'preview' }} />
}

export const 공개목록: Story = {
  name: '공개 목록',
  parameters: {
    msw: [
      todayGradeHandlers.grade(85),
      http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
      publicCharacters
    ]
  },
  render: () => (
    <StoryFrame path="/adventures/public/31">
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          <PublicAdventureScreen adventureId="31" />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}
