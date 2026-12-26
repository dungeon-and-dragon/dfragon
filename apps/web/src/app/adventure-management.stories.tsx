import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { useState } from 'react'
import { AccountSessionProvider, type OwnedAdventure } from '#entities/account'
import type { ClearName } from '#entities/adventure-guild'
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
  parameters: { layout: 'fullscreen', publicWebTheme: true },
  beforeEach() {
    adventures = ADVENTURES
    characterVisibility.clear()
    pendingRefreshes.clear()
    refreshed.clear()
  }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>
const ADVENTURES = [
  {
    adventureId: '31',
    adventureName: '모험단1',
    color: 'blue',
    needsVerification: false,
    defaultVisible: true
  },
  {
    adventureId: '32',
    adventureName: '모험단2',
    color: 'green',
    needsVerification: false,
    defaultVisible: true
  }
] as const

let adventures: readonly OwnedAdventure[] = ADVENTURES
const characterVisibility = new Map<string, boolean>()
const pendingRefreshes = new Set<string>()
const refreshed = new Set<string>()

const MANAGEMENT_CLEAR_NAMES = [
  { kind: 'raid', name: '디레지에 레이드' },
  { kind: 'raid', name: '무너진 성자 미카엘라' },
  { kind: 'legion', name: '아포칼립스' }
] as const satisfies readonly ClearName[]

function sampleCharacters(adventureId: string) {
  const first = adventureId === '31'
  const adventure = first ? ADVENTURES[0] : ADVENTURES[1]
  const selected = first
    ? storyAdventureWeekly.characters.slice(0, 5)
    : storyAdventureWeekly.characters.slice(5)
  const characters = selected.map((character, index) => {
    const key = `${adventureId}/${character.serverId}/${character.characterId}`
    const visible = characterVisibility.get(key) ?? index !== 1

    return { ...character, adventureName: adventure.adventureName, visible }
  })

  return { adventureName: adventure.adventureName, characters }
}

const characterOrders = new Map<string, readonly string[]>([
  [
    '31',
    sampleCharacters('31')
      .characters.toReversed()
      .map(({ serverId, characterId }) => `${serverId}/${characterId}`)
  ]
])

function managedCharacters(adventureId: string) {
  const sample = sampleCharacters(adventureId)
  const order = characterOrders.get(adventureId)
  if (order === undefined) {
    return { ...sample, customOrder: false }
  }
  const positions = new Map(order.map((key, index) => [key, index]))
  const characters = sample.characters.toSorted((left, right) => {
    const first = positions.get(`${left.serverId}/${left.characterId}`) ?? Infinity
    const second = positions.get(`${right.serverId}/${right.characterId}`) ?? Infinity

    return first - second
  })

  return { ...sample, characters, customOrder: true }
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
  http.get('/api/account/adventures', () => HttpResponse.json({ adventures })),
  http.post('/api/account/adventures/:adventureId/settings', async ({ params, request }) => {
    const { defaultVisible } = (await request.json()) as Pick<OwnedAdventure, 'defaultVisible'>
    adventures = adventures.map((adventure) =>
      adventure.adventureId === params.adventureId ? { ...adventure, defaultVisible } : adventure
    )

    return new HttpResponse(null, { status: 204 })
  }),
  http.get('/api/account/adventures/:adventureId/characters', ({ params }) =>
    HttpResponse.json(managedCharacters(String(params.adventureId)))
  ),
  http.post('/api/account/adventures/:adventureId/characters', async ({ params, request }) => {
    const { targets, visible } = (await request.json()) as {
      targets: { serverId: string; characterId: string }[]
      visible: boolean
    }

    for (const { serverId, characterId } of targets) {
      characterVisibility.set(`${params.adventureId}/${serverId}/${characterId}`, visible)
    }

    return new HttpResponse(null, { status: 204 })
  }),
  http.post(
    '/api/account/adventures/:adventureId/characters/order',
    async ({ params, request }) => {
      const { characters } = (await request.json()) as {
        characters: { serverId: string; characterId: string }[]
      }
      characterOrders.set(
        String(params.adventureId),
        characters.map(({ serverId, characterId }) => `${serverId}/${characterId}`)
      )

      return new HttpResponse(null, { status: 204 })
    }
  ),
  http.post('/api/account/adventures/:adventureId/refresh', ({ params }) => {
    pendingRefreshes.add(String(params.adventureId))

    return HttpResponse.json({ accepted: true })
  }),
  http.get('/api/account/adventures/:adventureId/refresh', ({ params }) => {
    const id = String(params.adventureId)
    const pending = pendingRefreshes.delete(id)

    if (!pending) {
      refreshed.add(id)
    }

    return HttpResponse.json({ pending })
  }),
  http.get('/api/account/adventures/:adventureId/weekly', ({ params }) => {
    const id = String(params.adventureId)
    const { adventureName, characters } = sampleCharacters(id)

    return HttpResponse.json({
      adventureName,
      clearNames: MANAGEMENT_CLEAR_NAMES,
      characters: characters.map((character) => {
        if (refreshed.has(id)) {
          return { ...character, weeklyClears: MANAGEMENT_CLEAR_NAMES }
        }

        const weeklyClears = MANAGEMENT_CLEAR_NAMES.filter((_, index) => {
          const source = storyAdventureWeekly.clearNames[index]

          return character.weeklyClears.some(
            ({ kind, name }) => kind === source?.kind && name === source.name
          )
        })

        return { ...character, weeklyClears }
      })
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

export const 주간현황열설정: Story = {
  ...통합목록,
  name: '주간 현황 열 설정',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: '통합 목록' }))
    await userEvent.click(await canvas.findByRole('button', { name: '열 설정' }))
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
  name: '캐릭터 수정',
  parameters: { msw: handlers },
  render: () => <Screen initial={{ adventureId: '31', panel: 'settings' }} />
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
