import type { Meta, StoryObj } from '@storybook/react-vite'
import { defaultStringifySearch } from '@tanstack/react-router'
import { publicRefreshHandlers } from '#pages/weekly/api/adventure.handlers'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { HttpResponse, http } from 'msw'
import type { OwnedAdventure, OwnedCharacter } from '#entities/account'
import { type ClearName, publicAdventureSchema } from '#entities/adventure-guild'
import { AdventureLandingPage } from '#pages/weekly'
import { storyAdventureWeekly } from '#pages/weekly/api/adventure.fixture'

const meta = {
  component: AdventureLandingPage,
  title: 'Screens/모험단 관리',
  parameters: { layout: 'fullscreen', publicWebTheme: true },
  beforeEach({ parameters }) {
    adventures = ADVENTURES
    longRoster = parameters.longRoster === true
    characterVisibility.clear()
    characterOrders.clear()
    characterOrders.set('31', initialOrder)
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
let longRoster = false
const characterVisibility = new Map<string, OwnedCharacter['visibility']>()
const pendingRefreshes = new Set<string>()
const refreshed = new Set<string>()

const NABEL = { kind: 'raid', name: '만들어진 신 나벨' } as const
const VENUS = { kind: 'legion', name: '베누스' } as const
const MANAGEMENT_CLEAR_NAMES = [
  { kind: 'raid', name: '디레지에 레이드' },
  { kind: 'raid', name: '무너진 성자 미카엘라' },
  { kind: 'legion', name: '아포칼립스' },
  NABEL,
  VENUS
] as const satisfies readonly ClearName[]

function sampleCharacters(adventureId: string) {
  const first = adventureId === '31'
  const adventure = first ? ADVENTURES[0] : ADVENTURES[1]
  const selected = first
    ? storyAdventureWeekly.characters.slice(0, 5)
    : storyAdventureWeekly.characters.slice(5)

  if (first && longRoster) {
    for (let index = 8; index < 75; index++) {
      const character =
        storyAdventureWeekly.characters[index % storyAdventureWeekly.characters.length]!
      selected.push({
        ...character,
        characterId: `story-character-${index + 1}`,
        characterName: `캐릭터${index + 1}`
      })
    }
  }
  const characters = selected.map((character, index) => {
    const key = `${adventureId}/${character.serverId}/${character.characterId}`
    const initial = ['public', 'hidden', 'removed'] as const
    const visibility = characterVisibility.get(key) ?? initial[index] ?? 'public'
    const visible = visibility === 'public'
    const weeklyClears = managementClears(character.weeklyClears)
    if (index % 2 === 0) {
      weeklyClears.push(NABEL)
    }

    if (index % 3 === 0) {
      weeklyClears.push(VENUS)
    }

    return {
      ...character,
      adventureName: adventure.adventureName,
      visible,
      visibility,
      weeklyClears
    }
  })

  return { adventureName: adventure.adventureName, characters }
}

const initialOrder = sampleCharacters('31')
  .characters.toReversed()
  .map(({ serverId, characterId }) => `${serverId}/${characterId}`)
const characterOrders = new Map<string, readonly string[]>()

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

function managementClears(clears: readonly ClearName[]) {
  return MANAGEMENT_CLEAR_NAMES.filter((_, index) => {
    const source = storyAdventureWeekly.clearNames[index]

    return clears.some(({ kind, name }) => kind === source?.kind && name === source.name)
  })
}

const portrait = http.get(
  'https://img-api.neople.co.kr/df/servers/:serverId/characters/:characterId',
  ({ params }) => {
    const index = Number(String(params.characterId).replace('story-character-', '')) - 1
    const number = (index % storyAdventureWeekly.characters.length) + 1

    return fetch(`./boards/adventure2978/${String(number).padStart(2, '0')}.png`)
  }
)

const guestHandlers = [
  ...publicRefreshHandlers,
  portrait,
  http.get('/api/auth/session', () => HttpResponse.json({ account: null })),
  http.get('/api/public/adventures/by-name/:adventureName', ({ params }) => {
    const adventure = ADVENTURES.find((item) => item.adventureName === params.adventureName)
    if (!adventure) {
      return HttpResponse.json({ error: { code: 'ADVENTURE_NOT_FOUND' } }, { status: 404 })
    }

    const { adventureId, adventureName } = adventure

    return HttpResponse.json({ adventureId, adventureName, hasVisibleCharacters: true })
  }),
  http.get('/api/public/adventures/:adventureId/weekly', ({ params }) => {
    const adventureId = String(params.adventureId)
    const roster = managedCharacters(adventureId)
    const characters = roster.characters
      .filter((row) => row.visible)
      .map((row) => ({
        ...publicAdventureSchema.shape.characters.element.parse(row),
        weeklyClears: row.weeklyClears,
        setupWarnings: row.setupWarnings
      }))

    return HttpResponse.json({
      adventureId,
      adventureName: roster.adventureName,
      clearNames: MANAGEMENT_CLEAR_NAMES,
      characters
    })
  })
]

const handlers = [
  portrait,
  http.post('/api/account/adventures/order', async ({ request }) => {
    const { adventureIds } = (await request.json()) as { adventureIds: string[] }
    adventures = adventures.toSorted(
      (a, b) => adventureIds.indexOf(a.adventureId) - adventureIds.indexOf(b.adventureId)
    )

    return new HttpResponse(null, { status: 204 })
  }),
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
    const { targets, visibility } = (await request.json()) as {
      targets: { serverId: string; characterId: string }[]
      visibility: OwnedCharacter['visibility']
    }

    for (const { serverId, characterId } of targets) {
      characterVisibility.set(`${params.adventureId}/${serverId}/${characterId}`, visibility)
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
    const { adventureName, characters: roster } = sampleCharacters(id)
    const characters = roster
      .filter((character) => character.visibility !== 'removed')
      .map((character) => {
        if (refreshed.has(id)) {
          return { ...character, weeklyClears: MANAGEMENT_CLEAR_NAMES }
        }

        return character
      })

    return HttpResponse.json({ adventureName, clearNames: MANAGEMENT_CLEAR_NAMES, characters })
  })
]

export const 모험단검색: Story = {
  name: '모험단 검색',
  parameters: { msw: guestHandlers },
  render: () => <StoryRoute path="/adventures" />
}

export const 공개주간현황: Story = {
  tags: ['ui-example-adventure-weekly'],
  name: '공개 주간 현황',
  parameters: { msw: guestHandlers },
  render: () => <StoryRoute path="/adventures?adventureName=모험단1" />
}

export const 통합목록: Story = {
  name: '통합 목록',
  parameters: { msw: handlers },
  render: () => <StoryRoute path="/adventures?adventureId=all" />,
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
  render: () => <StoryRoute path={'/adventures' + defaultStringifySearch({ adventureId: '31' })} />
}

export const 공개및숙제설정: Story = {
  name: '캐릭터 수정',
  parameters: { msw: handlers },
  render: () => (
    <StoryRoute
      path={'/adventures' + defaultStringifySearch({ adventureId: '31', panel: 'settings' })}
    />
  )
}

export const 캐릭터변경: Story = {
  ...공개및숙제설정,
  name: '캐릭터 변경 저장',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole('button', { name: '캐릭터5 아래로' }))
    await userEvent.click(await canvas.findByRole('checkbox', { name: '전체 선택' }))
  }
}

export const 주간현황페이지: Story = {
  ...개별관리,
  name: '주간 현황 페이지',
  parameters: { msw: handlers, longRoster: true },
  play: async ({ canvas }) => {
    const pages = await canvas.findByRole('navigation', { name: '페이지' })
    const size = await canvas.findByRole('combobox', { name: '페이지당 행 수' })
    await document.fonts.ready
    pages.scrollIntoView({ block: 'end' })
    const next = canvas.getByRole('button', { name: '다음' }).getBoundingClientRect()
    const select = size.getBoundingClientRect()
    if (
      window.innerWidth >= 360 &&
      (next.right > select.left || Math.abs(next.top - select.top) > 1)
    ) {
      throw new Error('페이지 이동 버튼과 행 수 선택이 한 줄에 들어가지 않습니다.')
    }

    if (window.innerWidth < 600 && (next.width !== 32 || next.height !== 32)) {
      throw new Error('모바일 페이지 이동 버튼 크기를 확인해 주세요.')
    }
  }
}
