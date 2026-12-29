import { formatNumber } from '@dfragon/lib/number-format'
import { ChipGroup } from '@dfragon/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { AdventureNameForm } from '#features/adventure-search'
import { AuctionOrbGrid, AuctionOrbChoice, type AuctionOrbItem } from '#widgets/auction-orb-choice'
import { TestRouter } from '#testing/test-support/test-router'
import { Board } from '../Board'
import { boardParameters, boardViewport } from '../board-viewport'
import auction from './Auction.html?raw'
import { contents, type Content, groups, orbs } from './auction-orbs.fixture'
import { ComparisonTable } from './ComparisonTable'

type Category = 'recommended' | 'same' | 'unknown'

const header = auction.slice(
  auction.indexOf('<header'),
  auction.indexOf('</header>') + '</header>'.length
)
function countOf(orb: AuctionOrbItem) {
  if (orb.role === 'buffer') {
    return 1
  }

  return 4
}
function Preview() {
  const [content, setContent] = useState<Content>('diregie')
  const [selected, setSelected] = useState(1)
  const [category, setCategory] = useState<Category>('recommended')
  const orb = orbs.find((item) => item.id === selected)!
  const filters = [
    { value: 'recommended', label: `추천 ${formatNumber(countOf(orb))}` },
    { value: 'same', label: `동일 이상 ${formatNumber(1)}` },
    { value: 'unknown', label: `확인 필요 ${formatNumber(1)}` }
  ] as const
  function select(id: number) {
    setSelected(id)
    setCategory('recommended')
  }
  function changeContent(next: Content) {
    setContent(next)
    select(groups[next][0])
  }
  function reset() {
    setCategory('recommended')
  }

  return (
    <div className="min-h-dvh overflow-x-clip bg-canvas font-sans text-sm text-fg">
      <Board html={header} />
      <main className="page screen">
        <div className="section flex flex-wrap items-center justify-between gap-3 px-4">
          <AdventureNameForm
            initialName="모험단1"
            onAdventureOpen={reset}
            className="max-sm:w-full"
          />
          <ChipGroup
            aria-label="콘텐츠"
            items={contents}
            value={content}
            onValueChange={changeContent}
          />
        </div>
        <h1 className="sr-only">마부 현황</h1>
        <AuctionOrbGrid>
          {groups[content].map((id) => {
            const item = orbs.find((entry) => entry.id === id)!

            return (
              <AuctionOrbChoice
                key={id}
                orb={item}
                selected={id === selected}
                onSelect={select}
                count={countOf(item)}
              />
            )
          })}
        </AuctionOrbGrid>
        <div className="p-4">
          <ChipGroup
            aria-label="비교 결과"
            items={filters}
            value={category}
            onValueChange={setCategory}
          />
        </div>
        <ComparisonTable orbId={selected} role={orb.role} category={category} />
      </main>
    </div>
  )
}
const desktop = boardViewport(1440)
const mobile = boardViewport(390)
const meta = {
  title: 'Boards/경매 보주 #2697/모험단 표와 카드 가격',
  parameters: boardParameters,
  globals: desktop
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>
function renderPreview() {
  return (
    <TestRouter path="/lab/auction-orbs">
      <Preview />
    </TestRouter>
  )
}
export const Desktop: Story = { name: '현재 PC', render: renderPreview }
export const Mobile: Story = { name: '현재 모바일', globals: mobile, render: renderPreview }
