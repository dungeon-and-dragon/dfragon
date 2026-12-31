import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import {
  createSeatOrder,
  PARTY_SEAT_LAYOUT,
  RAID_SEAT_LAYOUT,
  type SearchMode,
  type SeatArrangement,
  type SlotCard,
  type SlotCardActions,
  swapSeats,
  useSearchModeStore
} from '#features/capture-search'
import { StoryRoute } from '#testing/story-support/StoryRoute'
import { StorySearchFrame } from '#testing/story-support/StorySearchFrame'
import { storyPartyCards, storyRaidCards } from '#pages/multisearch/api/multisearch.fixture'
import { PartyScreen } from './PartyScreen'
import { RaidScreen } from './RaidScreen'
import { BoardFrame } from './components/BoardFrame'
import { MultisearchPage } from './MultisearchPage'
import { MULTISEARCH_ONBOARDING_STORAGE_KEY } from './components/multisearch-onboarding-storage'

const meta = {
  component: MultisearchPage,
  title: 'Screens/멀티서치',
  parameters: { layout: 'fullscreen' }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

const actions: SlotCardActions = {
  lookupSlot: () => {},
  pickCandidate: () => {},
  changeSnapshotAdventure: () => {}
}

function useStorySeats(mode: SearchMode): SeatArrangement {
  const layout = mode === 'party' ? PARTY_SEAT_LAYOUT : RAID_SEAT_LAYOUT
  const [seatOrder, setSeatOrder] = useState(() => createSeatOrder(layout))

  function swap(from: number, to: number): boolean {
    setSeatOrder((order) => swapSeats(order, from, to))

    return true
  }

  return { layout, seatOrder, canMoveSeats: true, swapSeats: swap }
}

function Frame({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <StorySearchFrame path="/lab/multisearch">
      <div className="section">
        <BoardFrame>{children}</BoardFrame>
      </div>
    </StorySearchFrame>
  )
}

// 검색 결과는 화면 공유로 회차를 돌려야 생기므로, 결과가 채워진 표는 화면의 행 값을 바로 넘겨 그린다.
function FilledSeats({
  mode,
  cards
}: {
  mode: SearchMode
  cards: readonly SlotCard[]
}): React.JSX.Element {
  const seats = useStorySeats(mode)
  const Screen = mode === 'party' ? PartyScreen : RaidScreen

  return (
    <Frame>
      <Screen resetKey="story" slots={cards} seats={seats} actions={actions} />
    </Frame>
  )
}

function stage(mode: SearchMode, guide = false): Story {
  return {
    beforeEach() {
      const previous = useSearchModeStore.getState().searchMode
      const seen = localStorage.getItem(MULTISEARCH_ONBOARDING_STORAGE_KEY)
      useSearchModeStore.getState().changeSearchMode(mode)
      if (guide) {
        localStorage.removeItem(MULTISEARCH_ONBOARDING_STORAGE_KEY)
      } else {
        localStorage.setItem(MULTISEARCH_ONBOARDING_STORAGE_KEY, '1')
      }

      return () => {
        useSearchModeStore.getState().changeSearchMode(previous)
        if (seen === null) {
          localStorage.removeItem(MULTISEARCH_ONBOARDING_STORAGE_KEY)
        } else {
          localStorage.setItem(MULTISEARCH_ONBOARDING_STORAGE_KEY, seen)
        }
      }
    },
    render: () => <StoryRoute path="/lab/multisearch" />
  }
}

export const 파티: Story = stage('party')

export const 파티검색결과: Story = {
  render: () => <FilledSeats mode="party" cards={storyPartyCards} />
}

export const 공대: Story = stage('raid')

export const 공대검색결과: Story = {
  render: () => <FilledSeats mode="raid" cards={storyRaidCards} />
}

export const 사용방법: Story = stage('raid', true)
