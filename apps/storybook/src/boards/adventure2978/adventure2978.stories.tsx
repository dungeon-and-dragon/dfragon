import type { Meta, StoryObj } from '@storybook/react-vite'
import { HttpResponse, http } from 'msw'
import { useCallback, useEffect, useState } from 'react'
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
import { RosterPopup, type PopupStatus } from './RosterPopup'

const sharedHandlers = [
  todayGradeHandlers.grade(85),
  conversionPricesHandlers.prices,
  itemDetailHandlers.detail,
  oathCatalogHandlers.catalog(simulatorOathCatalog),
  ...enchantOptionsHandlers.options(),
  http.get(`${API_BASE_URL}/public/adventures/by-character/:serverId/:characterId`, () =>
    HttpResponse.json({
      adventureId: ADVENTURE_ID,
      adventureName: ADVENTURE_NAME,
      hasVisibleCharacters: true
    })
  )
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

function boardHandlers(owner: boolean, characters: readonly RosterCharacter[]) {
  const account = owner
    ? { id: '1', username: 'profile1', displayName: '프로필1', avatarUrl: null }
    : null
  const characterHandlers =
    characters === roster
      ? defaultRosterHandlers
      : rosterHandlers([...characters, outsideCharacter])

  return [
    ...characterHandlers,
    ...sharedHandlers,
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
    )
  ]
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
  state?: PopupStatus
  list?: readonly RosterCharacter[]
}

function RosterBoard({
  owner = false,
  outside = false,
  state = 'ready',
  list = roster
}: BoardOptions): React.JSX.Element {
  const [active, setActive] = useState<RosterCharacter>(
    outside ? outsideCharacter : currentCharacter
  )
  const [open, setOpen] = useState(true)
  const [status, setStatus] = useState(state)
  const [retrying, setRetrying] = useState(false)
  const characters =
    status === 'empty' ? [] : list.filter((character) => owner || character.visible)

  const bindDetail = useCallback((element: HTMLDivElement | null) => {
    if (element === null) {
      return
    }

    function openFromAdventure(event: MouseEvent): void {
      const anchor =
        event.target instanceof HTMLElement ? event.target.closest<HTMLAnchorElement>('a') : null

      if (
        anchor?.closest('[aria-label="캐릭터 요약"]') == null ||
        anchor.textContent !== ADVENTURE_NAME
      ) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      anchor.focus({ preventScroll: true })
      setOpen(true)
    }

    element.addEventListener('click', openFromAdventure, true)

    return () => element.removeEventListener('click', openFromAdventure, true)
  }, [])

  useEffect(() => {
    if (!retrying) {
      return
    }

    const timer = window.setTimeout(() => {
      setStatus('ready')
      setRetrying(false)
    }, 400)

    return () => window.clearTimeout(timer)
  }, [retrying])

  function close(): void {
    setOpen(false)
  }

  function retry(): void {
    setStatus('loading')
    setRetrying(true)
  }

  function select(character: RosterCharacter): void {
    if (!isSameCharacter(character, active)) {
      setActive(character)
      window.scrollTo(0, 0)
    }

    close()
  }

  return (
    <StoryFrame path={`/c/${currentCharacter.serverId}/${currentCharacter.characterId}`}>
      <AccountSessionProvider>
        <SiteFrame blogPosts={[]}>
          <div ref={bindDetail}>
            <CharacterStoryScreen
              key={`${active.serverId}/${active.characterId}`}
              character={active}
              initialTab="equipment"
            />
          </div>
        </SiteFrame>
        {open && (
          <RosterPopup
            characters={characters}
            current={active}
            status={status}
            close={close}
            retry={retry}
            select={select}
          />
        )}
      </AccountSessionProvider>
    </StoryFrame>
  )
}

function board(options: BoardOptions = {}, mobile = false): Story {
  const msw = boardHandlers(options.owner === true, options.list ?? roster)
  const viewport = mobile ? boardViewport(375) : undefined

  return {
    ...(viewport !== undefined ? { globals: { ...viewport, colorMode: 'light' } } : {}),
    parameters: { msw },
    render: () => <RosterBoard {...options} />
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
