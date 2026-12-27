import { ItemIcon, itemIconUrl, itemRarityOfGrade } from '#entities/character'
import { ItemDetailTooltip, type ItemTooltipDetail } from '#widgets/item-tooltip'

const ICON_ROOT = 'https://bbscdn.df.nexon.com/pg/forestbandpkg/img/'

const SALE_END = '2026-12-31 06:00'
const BUNDLE_ICON = ICON_ROOT + 'ico_pkg.png'
const CARD_ICON = ICON_ROOT + 'ico_draw_00.png'
const COIN_ICON = ICON_ROOT + 'ico_cs_00.png'

type PackageItemData = {
  name: string
  iconUrl: string
  typeDetail: string
  status: ItemTooltipDetail['status']
  rarity?: string
  availableLevel?: number
}

export const bundle: PackageItemData = {
  name: '숲속의 유랑악단 패키지',
  iconUrl: BUNDLE_ICON,
  typeDetail: '패키지',
  status: [
    { name: '판매가', value: '39,200세라' },
    { name: '구성품', value: '상자 5종' },
    { name: '판매 종료', value: SALE_END }
  ]
}

function box(label: string, iconUrl: string, contents: string, coins: number): PackageItemData {
  const name = '숲속의 유랑악단 ' + label + ' 상자'
  const coinCount = coins + '개'

  return {
    name,
    iconUrl,
    typeDetail: '상자',
    status: [
      { name: '거래', value: '교환가능' },
      { name: '구성품', value: contents },
      { name: '패키지 코인', value: coinCount },
      { name: '삭제 일시', value: SALE_END }
    ]
  }
}

const avatar = box(
  '아바타 풀세트',
  'https://bbscdn.df.nexon.com/inpage/pkg_icon/ico_ava.png',
  '아바타 9부위',
  4
)
const title = box('칭호', ICON_ROOT + 'ico_tit.png', '칭호 2종 중 1종', 3)
const creature = box('크리쳐', ICON_ROOT + 'ico_cre.png', '크리쳐 알 또는 선택 상자', 4)
const aura = box('오라', ICON_ROOT + 'ico_aura.png', '오라 2종 중 1종', 3)
const sera = box('세라', ICON_ROOT + 'ico_cera.png', '소켓 생성기, 계약, 변경권', 2)

export const boxes = { avatar, title, creature, aura, sera }

export const card: PackageItemData = {
  name: '실반 멜로디 카드',
  iconUrl: CARD_ICON,
  typeDetail: '카드',
  status: [
    { name: '거래', value: '교환가능' },
    { name: '사용처', value: '실반 하모니 박스' },
    { name: '필요 패키지 코인', value: '2개' },
    { name: '삭제 일시', value: SALE_END }
  ]
}

export const coin: PackageItemData = {
  name: '숲속의 유랑악단 패키지 코인',
  iconUrl: COIN_ICON,
  typeDetail: '코인',
  status: [
    { name: '거래', value: '계정귀속' },
    { name: '교환처', value: '실반 소네트 페어리 상점' },
    { name: '삭제 일시', value: SALE_END }
  ]
}

const bonuses = [
  { reward: '찬란한 엠블렘 2개 선택 상자', coins: 1 },
  { reward: '무기 아바타 상자', coins: 2 },
  { reward: '아바타 풀세트 상자 [E/F타입]', coins: 2 },
  { reward: '오라 상자', coins: 2 },
  { reward: '데미지 폰트 선택 상자', coins: 2 },
  { reward: '언더웨어 아바타 세트 상자', coins: 2 },
  { reward: '레어 무기 클론 아바타 선택 상자', coins: 3 },
  { reward: '종이달 오르골 칭호 선택 상자', coins: 3 },
  { reward: '실반 소네트 페어리 크리쳐 선택 상자', coins: 3 }
]

const bonusBoxes = bonuses.map(({ reward, coins }, index) => {
  const number = index + 1
  const name = '숲속의 유랑악단 주고 또주고 상자 No.' + number
  const iconUrl = ICON_ROOT + 'ico_bonus_0' + number + '.png'
  const purchaseCount = index + 2 + '개'
  const coinCount = coins + '개'

  return {
    name,
    iconUrl,
    typeDetail: '상자',
    status: [
      { name: '거래', value: '계정귀속' },
      { name: '구매 수량', value: purchaseCount },
      { name: '보상', value: reward },
      { name: '프리미엄 코인', value: coinCount }
    ]
  }
})

export const purchaseItems = [bundle, ...bonusBoxes]

const titleIcon = itemIconUrl('1c2ffe9906955ae738e416f032bb2914')

export const titleReward: PackageItemData = {
  name: '종이달 오르골[30Lv]',
  iconUrl: titleIcon,
  typeDetail: '칭호',
  rarity: '레어',
  availableLevel: 1,
  status: [
    { name: '공격력 증폭', value: '+20%' },
    { name: '버프력 증폭', value: '+2%' },
    { name: '모든 속성 강화', value: '+10' },
    { name: '30레벨 액티브 스킬 공격력', value: '+15%' }
  ]
}

const creatureIcon = itemIconUrl('caec92a4c22341c2a46b18e9f4cbb763')

export const creatureReward: PackageItemData = {
  name: '실반 소네트 페어리[30Lv]',
  iconUrl: creatureIcon,
  typeDetail: '크리쳐',
  rarity: '레어',
  availableLevel: 1,
  status: [
    { name: '공격력 증폭', value: '+40%' },
    { name: '버프력 증폭', value: '+10%' },
    { name: '모든 속성 강화', value: '+40' },
    { name: '30레벨 액티브 스킬 공격력', value: '+15%' }
  ]
}

export function PackageItem({ item, label }: { item: PackageItemData; label?: string }) {
  const { name, iconUrl, rarity = null, typeDetail, availableLevel = null, status } = item
  const detail: ItemTooltipDetail = {
    name,
    rarity,
    typeDetail,
    availableLevel,
    status,
    itemType: null,
    fame: null,
    card: null,
    explain: null,
    flavorText: null
  }

  return (
    <ItemDetailTooltip item={detail} iconUrl={iconUrl}>
      <button
        type="button"
        aria-label={label ? label + ', ' + name : name}
        className="package-item focus-ring-inset"
      >
        <ItemIcon itemId={null} src={iconUrl} rarity={itemRarityOfGrade(rarity)} />
        {label}
      </button>
    </ItemDetailTooltip>
  )
}
