import type { Meta, StoryObj } from '@storybook/react-vite'
import { delay, HttpResponse, http } from 'msw'
import { useState } from 'react'
import { SiteFrame } from '#app/SiteFrame'
import { AccountSessionProvider } from '#entities/account'
import { oathCatalogHandlers } from '#entities/catalog/api/oath-catalog.handlers'
import { type CharacterIdentity, isSameCharacter } from '#entities/character'
import { characterDetailHandlers } from '#pages/character/api/character.handlers'
import { conversionPricesHandlers } from '#pages/character-simulator/api/conversion-prices.handlers'
import { enchantOptionsHandlers } from '#pages/character-simulator/api/enchant-options.handlers'
import {
  simulatorOathCatalog,
  syntheticSimulation
} from '#pages/character-simulator/api/simulation.fixture'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import { CharacterStoryScreen } from '#testing/story-support/CharacterStoryScreen'
import { StoryFrame } from '#testing/story-support/StoryFrame'
import { todayGradeHandlers } from '#widgets/global-bar/api/today-grade.handlers'
import { itemDetailHandlers } from '#widgets/item-tooltip/api/item-detail.handlers'
import { boardParameters, boardViewport } from '../board-viewport'
import {
  ADVENTURE_ID,
  ADVENTURE_NAME,
  additionalCharacters,
  currentCharacter,
  detailFor,
  edgeCaseRoster,
  outsideCharacter,
  roster,
  type RosterCharacter
} from './characters.fixture'

const sharedHandlers = [
  todayGradeHandlers.grade(85),
  conversionPricesHandlers.prices,
  itemDetailHandlers.detail,
  oathCatalogHandlers.catalog(simulatorOathCatalog),
  ...enchantOptionsHandlers.options()
]

type SimulationBody = Parameters<typeof syntheticSimulation>[1]

function rosterHandlers(characters: readonly RosterCharacter[]) {
  return [
    ...characters.flatMap((character) => characterDetailHandlers(detailFor(character))),
    http.post<CharacterIdentity, SimulationBody>(
      `${API_BASE_URL}/characters/:serverId/:characterId/simulation`,
      async ({ params, request }) => {
        const character = characters.find((candidate) => isSameCharacter(candidate, params))

        if (character === undefined) {
          return HttpResponse.error()
        }

        const detail = detailFor(character)
        const body = await request.json()

        return HttpResponse.json(syntheticSimulation(detail, body))
      }
    ),
    http.get(
      'https://img-api.neople.co.kr/df/servers/:serverId/characters/:characterId',
      ({ params }) => {
        const character = characters.find(
          ({ serverId, characterId }) =>
            serverId === params.serverId && characterId === params.characterId
        )

        if (character !== undefined) {
          return fetch(character.imageUrl)
        }

        return HttpResponse.error()
      }
    )
  ]
}

const defaultRosterHandlers = rosterHandlers([...roster, outsideCharacter])

function boardHandlers({ owner = false, state, list = roster }: BoardOptions) {
  const account = owner
    ? { id: '1', username: 'profile1', displayName: '프로필1', avatarUrl: null }
    : null
  const characterHandlers =
    list === roster ? defaultRosterHandlers : rosterHandlers([...list, outsideCharacter])
  const characters = state === 'empty' ? [] : list.map(rosterEntry)
  const publicCharacters = characters.filter((character) => character.visible)
  const publicPath = `${API_BASE_URL}/public/adventures/${ADVENTURE_ID}/characters`

  return [
    ...characterHandlers,
    ...sharedHandlers,
    http.get(`${API_BASE_URL}/public/adventures/by-character/:serverId/:characterId`, () =>
      HttpResponse.json({
        adventureId: ADVENTURE_ID,
        adventureName: ADVENTURE_NAME,
        hasVisibleCharacters: publicCharacters.length > 0
      })
    ),
    ...(state === 'error'
      ? [
          http.get(
            publicPath,
            () => HttpResponse.json({ error: { code: 'INTERNAL_SERVER_ERROR' } }, { status: 500 }),
            { once: true }
          )
        ]
      : []),
    http.get(publicPath, async () => {
      if (state === 'loading') {
        await delay('infinite')
      }

      return HttpResponse.json({
        adventureId: ADVENTURE_ID,
        adventureName: ADVENTURE_NAME,
        characters: publicCharacters
      })
    }),
    http.get(`${API_BASE_URL}/auth/session`, () => HttpResponse.json({ account })),
    http.get(`${API_BASE_URL}/account/adventures`, () =>
      HttpResponse.json({
        adventures: owner
          ? [
              {
                adventureId: ADVENTURE_ID,
                adventureName: ADVENTURE_NAME,
                color: 'blue',
                needsVerification: false,
                defaultVisible: true
              }
            ]
          : []
      })
    ),
    http.get(`${API_BASE_URL}/account/adventures/${ADVENTURE_ID}/characters`, () =>
      HttpResponse.json({ adventureName: ADVENTURE_NAME, characters, customOrder: true })
    )
  ]
}

function rosterEntry(character: RosterCharacter) {
  const { guildId, guildName, level, jobId, jobGrowId } = detailFor(character).character

  return {
    serverId: character.serverId,
    characterId: character.characterId,
    characterName: character.characterName,
    adventureName: ADVENTURE_NAME,
    jobName: character.jobName,
    jobGrowName: character.jobGrowName,
    jobId,
    jobGrowId,
    level,
    fame: character.fame,
    role: character.role,
    score: character.score,
    visible: character.visible,
    guildId,
    guildName,
    equipmentSet: null,
    oathSet: null
  }
}

const meta = {
  id: 'boards-adventure2978',
  title: 'Boards/모험단 전환 팝업 #2978',
  parameters: { ...boardParameters, publicWebTheme: true },
  globals: { ...boardViewport(1440), colorMode: 'light' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

type BoardOptions = {
  owner?: boolean
  outside?: boolean
  state?: 'loading' | 'empty' | 'error'
  list?: readonly RosterCharacter[]
}

function RosterBoard({ outside = false, list = roster }: BoardOptions): React.JSX.Element {
  const [active, setActive] = useState<RosterCharacter>(
    outside ? outsideCharacter : currentCharacter
  )

  function changeCharacter(next: CharacterIdentity): void {
    const character = list.find((item) => isSameCharacter(item, next))
    if (character !== undefined) {
      setActive(character)
      window.scrollTo(0, 0)
    }
  }

  return (
    <StoryFrame path={`/c/${active.serverId}/${active.characterId}`}>
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          <CharacterStoryScreen
            key={`${active.serverId}/${active.characterId}`}
            character={active}
            initialTab="equipment"
            onCharacterChange={changeCharacter}
          />
        </SiteFrame>
      </AccountSessionProvider>
    </StoryFrame>
  )
}

function board(options: BoardOptions = {}, mobile = false): Story {
  const msw = boardHandlers(options)
  const viewport = mobile ? boardViewport(375) : undefined

  return {
    ...(viewport !== undefined ? { globals: { ...viewport, colorMode: 'light' } } : {}),
    parameters: { msw },
    render: () => <RosterBoard {...options} />,
    play: async ({ canvas, userEvent }) => {
      const trigger = await canvas.findByRole('button', { name: ADVENTURE_NAME })
      await userEvent.click(trigger)
    }
  }
}

export const PublicDesktop: Story = { name: '방문자 데스크톱 확정', ...board() }
export const PublicMobile: Story = { name: '방문자 모바일 확정', ...board({}, true) }
export const FivePagesMobile: Story = {
  name: '모바일 5페이지 확정',
  ...board({ list: [...roster, ...additionalCharacters] }, true)
}
export const OwnerDesktop: Story = { name: '소유자 데스크톱 확정', ...board({ owner: true }) }
export const OwnerMobile: Story = { name: '소유자 모바일 확정', ...board({ owner: true }, true) }
export const CurrentOutside: Story = {
  name: '현재 캐릭터 비공개 확정',
  ...board({ outside: true })
}
export const LongNameAndScores: Story = {
  name: '긴 이름과 수치 예외 확정',
  ...board({ list: edgeCaseRoster }, true)
}
export const Loading: Story = { name: '로딩 확정', ...board({ state: 'loading' }) }
export const Empty: Story = { name: '빈 목록 확정', ...board({ owner: true, state: 'empty' }) }
export const Failure: Story = { name: '실패와 재시도 확정', ...board({ state: 'error' }) }
