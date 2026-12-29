import { cardOptionRows } from '@dfragon/lib/enchant-options'
import { ItemDetailCard, type ItemDetail, type ItemDetailCardOptions } from '@dfragon/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { ItemIcon, ItemName } from '#entities/character'
import {
  storyCardDetail,
  storyItemDetail,
  STORY_CARD_ITEM_ID
} from '#widgets/item-tooltip/api/item-detail.fixture'
import { boardParameters, boardViewport } from '../board-viewport'
import './itemTooltip.css'

const costume: ItemDetail = {
  name: '초록 트레이닝복 에이',
  rarity: '레어',
  availableLevel: null,
  typeDetail: null,
  fame: null,
  status: [],
  explain: '에이가 입을 수 있는 초록 트레이닝복 코스튬입니다. 사용 시 에이의 옷장에 등록됩니다.',
  flavorText: null
}

const card = storyCardDetail(STORY_CARD_ITEM_ID)
const rows = card.card && cardOptionRows(card.card, undefined)
const options = card.card && rows && { slots: card.card.slots, rows }
const sword = storyItemDetail('sword')
const unevenSword: ItemDetail = {
  ...sword,
  name: '합성 대검',
  status: [
    { name: '물리 공격력', value: '1757' },
    { name: '마법 공격력', value: '1318' },
    { name: '독립 공격력', value: '1610' },
    { name: '힘', value: '96' },
    { name: '공격속도', value: '-8%' }
  ]
}

type Example = { label: string; item: ItemDetail; card?: ItemDetailCardOptions | null }

const examples: Example[] = [
  { label: '일반 아이템', item: costume },
  {
    label: '전문직업 제작물',
    item: { ...costume, name: '달빛 물약', explain: '사용 시 달빛의 기운을 얻습니다.' }
  },
  {
    label: '전문직업 재료',
    item: {
      ...costume,
      name: '달빛 꽃잎',
      rarity: '언커먼',
      explain: '달빛 가루를 만드는 데 사용합니다.'
    }
  },
  { label: '마법부여 카드', item: card, card: options },
  { label: '장비', item: sword },
  { label: '장비 (스탯 다름)', item: unevenSword }
]

function Comparison() {
  return (
    <main className="item-tooltip-board bg-surface text-fg">
      <div className="mx-auto flex max-w-[60rem] flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-4 px-2">
          <h1 className="text-base font-semibold">아이템 툴팁</h1>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-fg-muted">던전앤라이프 원본</span>
            <div className="tooltip">
              <div className="flex w-[13rem] flex-col gap-1 p-1 whitespace-normal">
                <ItemName name={costume.name} rarity="rare" />
                <span className="whitespace-pre-line">{costume.explain}</span>
              </div>
            </div>
          </div>
        </header>
        <div className="rounded-panel bg-canvas">
          {examples.map(({ label, item, card = null }) => (
            <section key={label} className="comparison-row">
              <h2 className="text-sm font-semibold">{label}</h2>
              <div className="flex flex-col items-start gap-2">
                <span className="text-xs text-fg-muted">기존</span>
                <div className="tooltip">
                  <div className="tooltip-card tooltip-item">
                    <ItemDetailCard
                      item={item}
                      card={card}
                      icon={<ItemIcon itemId={null} rarity={null} size="sm" />}
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-start gap-2">
                <span className="text-xs font-semibold text-fg">변경 후</span>
                <div className="tooltip">
                  <div className="tooltip-item">
                    <ItemDetailCard item={item} card={card} />
                  </div>
                </div>
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}

const meta = {
  title: 'Boards/아이템 툴팁',
  id: 'boards-item-tooltip',
  component: Comparison,
  parameters: { ...boardParameters, publicWebTheme: true },
  globals: boardViewport(1440)
} satisfies Meta<typeof Comparison>

export default meta
type Story = StoryObj<typeof meta>
export const Desktop: Story = { name: '공용 툴팁 비교' }
export const Mobile: Story = { name: '공용 툴팁 비교 모바일', globals: boardViewport(390) }
