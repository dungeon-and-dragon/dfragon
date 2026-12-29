import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from './button'
import {
  type ItemDetail,
  ItemDetailCard,
  type ItemDetailCardOptions,
  type ItemDetailCardProps
} from './item-detail-card'
import { Tooltip } from './tooltip'

// 합성 아이템이다.
const equipment: ItemDetail = {
  name: '합성 광검',
  rarity: '태초',
  availableLevel: 115,
  typeDetail: '광검',
  fame: 8500,
  status: [
    { name: '모험가 명성', value: '8500' },
    { name: '물리 공격력', value: '1757' },
    { name: '마법 공격력', value: '1757' },
    { name: '독립 공격력', value: '1757' },
    { name: '힘', value: '167' },
    { name: '지능', value: '167' },
    { name: '공격력 증가', value: '21981%' },
    { name: '적중률', value: '15%' }
  ],
  explain: '[합성 옵션]\n공격 시 합성 효과가 발동합니다.',
  flavorText: '합성 문구'
}

const unevenEquipment: ItemDetail = {
  name: '합성 대검',
  rarity: '에픽',
  availableLevel: 115,
  typeDetail: '대검',
  fame: 8500,
  status: [
    { name: '모험가 명성', value: '8500' },
    { name: '물리 공격력', value: '1757' },
    { name: '마법 공격력', value: '1318' },
    { name: '독립 공격력', value: '1610' },
    { name: '힘', value: '96' },
    { name: '공격속도', value: '-8%' }
  ],
  explain: '[합성 옵션]\n공격 시 합성 효과가 발동합니다.',
  flavorText: '합성 문구'
}

const card: ItemDetail = {
  name: '합성 카드',
  rarity: '레전더리',
  availableLevel: null,
  typeDetail: '카드',
  fame: null,
  status: [],
  explain: '합성 카드 설명',
  flavorText: null
}

const cardOptions: ItemDetailCardOptions = {
  slots: ['무기', '보조장비'],
  rows: [
    { name: '모든 속성 강화', value: '15', emphasized: true },
    { name: '공격력', value: '30', emphasized: false },
    { name: '모험가 명성', value: '210', emphasized: false }
  ]
}

function ItemDetailCardStory(props: Omit<ItemDetailCardProps, 'icon'>) {
  return (
    <Tooltip.Provider>
      <Tooltip.Root defaultOpen>
        <Tooltip.Trigger render={<Button size="sm" />}>{props.item.name}</Tooltip.Trigger>
        <Tooltip.Popup side="right" align="start" sideOffset={8}>
          <div className="tooltip-item">
            <ItemDetailCard {...props} />
          </div>
        </Tooltip.Popup>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}

const meta = {
  title: 'Components/ItemDetailCard',
  component: ItemDetailCardStory,
  args: { item: equipment, card: null },
  decorators: [
    (Story) => (
      <div className="min-h-[360px] p-4">
        <Story />
      </div>
    )
  ]
} satisfies Meta<typeof ItemDetailCardStory>

export default meta

type Story = StoryObj<typeof meta>

export const Equipment: Story = {}

const roleEquipment: ItemDetail = {
  ...equipment,
  status: [
    ...equipment.status,
    { name: '모든 상태 이상 내성', value: '35%' },
    { name: '물리 피해 감소', value: '5%' },
    { name: '마법 피해 감소', value: '5%' },
    { name: '버프력', value: '11640' },
    { name: '최종 데미지 증가', value: '63.9%' }
  ]
}

export const Dealer: Story = {
  args: { item: roleEquipment, role: 'dealer' }
}

export const Buffer: Story = {
  args: { item: roleEquipment, role: 'buffer' }
}

const aura: ItemDetail = {
  name: '합성 오라',
  rarity: '레어',
  typeDetail: '오라',
  availableLevel: 1,
  fame: null,
  status: [
    { name: '힘', value: '100' },
    { name: '지능', value: '100' },
    { name: '물리 크리티컬 히트', value: '5%' },
    { name: '마법 크리티컬 히트', value: '5%' },
    { name: '모든 속성 강화', value: '70' },
    { name: '공격력 증폭', value: '9%' },
    { name: '버프력 증폭', value: '6%' }
  ],
  explain: null,
  flavorText: null
}

export const DealerAura: Story = {
  args: { item: aura, role: 'dealer' }
}

export const BufferAura: Story = {
  args: { item: aura, role: 'buffer' }
}

export const UnevenStats: Story = {
  args: { item: unevenEquipment }
}

export const EnchantCard: Story = {
  args: { item: card, card: cardOptions }
}

export const Mythic: Story = {
  args: { item: { ...equipment, name: '합성 신화 무기', rarity: '신화' } }
}

export const BuffLines: Story = {
  args: { buffs: ['1~95레벨 스킬 / Lv +1', '[버프 강화] 50레벨 액티브 스킬 / Lv +2'] }
}
