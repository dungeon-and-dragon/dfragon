import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import {
  type ItemDetail,
  ItemDetailCard,
  type ItemDetailCardOptions,
  type ItemDetailCardProps,
  type ItemDetailStatus
} from '../src/item-detail-card'

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  await act(async () => root?.unmount())
  container?.remove()
  root = undefined
  container = undefined
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function buildItem(status: readonly ItemDetailStatus[], typeDetail: string): ItemDetail {
  return {
    name: '합성 장비',
    rarity: '태초',
    availableLevel: 115,
    typeDetail,
    fame: 8500,
    status,
    explain: null,
    flavorText: null
  }
}

async function renderCard(
  status: readonly ItemDetailStatus[],
  card: ItemDetailCardOptions | null = null,
  role?: ItemDetailCardProps['role'],
  typeDetail = '광검'
) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(<ItemDetailCard item={buildItem(status, typeDetail)} card={card} role={role} />)
  })

  return [...container.querySelectorAll('.item-card-status > .tooltip-card-row')].map((row) => [
    row.children[0]?.textContent ?? '',
    row.children[1]?.textContent ?? ''
  ])
}

it('같은 값의 공격력 3종과 힘, 지능 2종을 압축하고 불필요한 스탯은 숨긴다', async () => {
  const rows = await renderCard([
    { name: '모험가 명성', value: '8500' },
    { name: '내구도', value: '48' },
    { name: '물리 방어력', value: '3000' },
    { name: '마법 방어력', value: '3000' },
    { name: '물리 공격력', value: '1757' },
    { name: '마법 공격력', value: '1757' },
    { name: '독립 공격력', value: '1757' },
    { name: '힘', value: '167' },
    { name: '지능', value: '167' },
    { name: '공격력 증가', value: '21981%' },
    { name: '적중률', value: '15%' },
    { name: '회피율', value: '5%' },
    { name: '마을 이동 속도 증가', value: '10%' },
    { name: '이동속도', value: '5%' },
    { name: 'HP 1분당 회복', value: '51' },
    { name: 'MP 1분당 회복', value: '51' },
    { name: '인벤토리 무게 한도', value: '3kg' },
    { name: '무게', value: '2.5kg' },
    { name: '항마력', value: '100' }
  ])

  expect(rows).toEqual([
    ['공격력', '1,757'],
    ['스탯', '167'],
    ['공격력 증가', '21,981%'],
    ['이동속도', '5%']
  ])
})

it('4스탯, 크리티컬, 속도를 압축하고 내성, 피해 감소, HP MAX, MP MAX를 숨긴다', async () => {
  const rows = await renderCard([
    { name: '힘', value: '100' },
    { name: '지능', value: '100' },
    { name: '체력', value: '100' },
    { name: '정신력', value: '100' },
    { name: 'HP MAX', value: '200' },
    { name: 'MP MAX', value: '200' },
    { name: '공격속도', value: '5%' },
    { name: '이동속도', value: '5%' },
    { name: '캐스트속도', value: '5%' },
    { name: '물리 크리티컬 히트', value: '3%' },
    { name: '모든 속성 강화', value: '15' },
    { name: '마법 크리티컬 히트', value: '3%' },
    { name: '모든 상태 이상 내성', value: '127' },
    { name: '모든 상태 이상 내성', value: '24%' },
    { name: '물리 피해 감소', value: '10%' },
    { name: '마법 피해 감소', value: '15%' }
  ])

  expect(rows).toEqual([
    ['스탯', '100'],
    ['모든 속도', '5%'],
    ['크리티컬', '3%'],
    ['모든 속성 강화', '15']
  ])
})

it.each<{
  caseName: string
  status: readonly ItemDetailStatus[]
  expected: readonly (readonly [string, string])[]
}>([
  {
    caseName: '공격력 값이 다르고 힘과 공격속도만 있는 무기',
    status: [
      { name: '물리 공격력', value: '1757' },
      { name: '마법 공격력', value: '1318' },
      { name: '독립 공격력', value: '1610' },
      { name: '힘', value: '96' },
      { name: '공격속도', value: '-8%' }
    ],
    expected: [
      ['물리 공격력', '1,757'],
      ['마법 공격력', '1,318'],
      ['독립 공격력', '1,610'],
      ['힘', '96'],
      ['공격속도', '-8%']
    ]
  },
  {
    caseName: '4스탯 중 힘, 지능과 체력, 정신력 값이 다른 장비',
    status: [
      { name: '힘', value: '179' },
      { name: '지능', value: '179' },
      { name: '체력', value: '100' },
      { name: '정신력', value: '100' }
    ],
    expected: [
      ['힘', '179'],
      ['지능', '179'],
      ['체력', '100'],
      ['정신력', '100']
    ]
  },
  {
    caseName: '힘, 지능, 정신력 3개만 있는 무기',
    status: [
      { name: '힘', value: '144' },
      { name: '지능', value: '144' },
      { name: '정신력', value: '161' }
    ],
    expected: [
      ['힘', '144'],
      ['지능', '144'],
      ['정신력', '161']
    ]
  }
])('값이 다르거나 일부만 있는 그룹은 행을 유지한다: $caseName', async ({ status, expected }) => {
  const rows = await renderCard(status)

  expect(rows).toEqual(expected)
})

it('단위가 다르거나 같은 이름이 중복된 행을 보존하고 key 경고를 내지 않는다', async () => {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const rows = await renderCard([
    { name: '물리 크리티컬 히트', value: '3%' },
    { name: '마법 크리티컬 히트', value: '3' },
    { name: '힘', value: '100' },
    { name: '힘', value: '100' }
  ])

  expect(rows).toEqual([
    ['물리 크리티컬 히트', '3%'],
    ['마법 크리티컬 히트', '3'],
    ['힘', '100'],
    ['힘', '100']
  ])
  expect(errorSpy).not.toHaveBeenCalled()
})

it.each<{ caseName: string; status: readonly ItemDetailStatus[] }>([
  { caseName: '빈 배열', status: [] },
  {
    caseName: '숨겨지는 스탯만 있는 배열',
    status: [
      { name: '모험가 명성', value: '210' },
      { name: '물리 방어력', value: '1500' }
    ]
  }
])(
  '표시할 스탯이 없으면 스탯 구역을 그리지 않고 카드 옵션은 기존 규칙을 유지한다: $caseName',
  async ({ status }) => {
    const rows = await renderCard(status, {
      slots: ['무기'],
      rows: [
        { name: '공격력 증가', value: '+12345.60%', emphasized: true },
        { name: '적중률', value: '5%', emphasized: false },
        { name: '모험가 명성', value: '210', emphasized: false },
        { name: '내구도', value: '10', emphasized: false }
      ]
    })

    expect(rows).toEqual([])
    expect(container?.querySelector('.item-card-status')).toBeNull()

    const cardOptionNames = [...container!.querySelectorAll('.item-card-option-name')].map(
      (node) => node.textContent
    )

    expect(cardOptionNames).toEqual(['공격력 증가', '적중률'])

    const cardOptionValues = [...container!.querySelectorAll('.item-card-option-value')].map(
      (node) => node.textContent
    )

    expect(cardOptionValues).toEqual(['+12,345.60%', '5%'])
  }
)

it.each([
  { role: 'dealer', names: ['공격력 증가', '최종 데미지 증가', '힘'] },
  { role: 'buffer', names: ['버프력', '힘'] },
  { role: undefined, names: ['공격력 증가', '최종 데미지 증가', '버프력', '힘'] }
] as const)('역할이 $role인 장비의 관련 스탯을 표시한다', async ({ role, names }) => {
  const rows = await renderCard(
    [
      { name: '공격력 증가', value: '21981%' },
      { name: '최종 데미지 증가', value: '60%' },
      { name: '버프력', value: '1650' },
      { name: '힘', value: '100' }
    ],
    {
      slots: ['무기'],
      rows: [
        { name: '공격력 증가', value: '15%', emphasized: true },
        { name: '최종 데미지 증가', value: '1%', emphasized: false },
        { name: '버프력', value: '100', emphasized: false }
      ]
    },
    role
  )

  expect(rows.map(([name]) => name)).toEqual(names)
  expect(
    [...container!.querySelectorAll('.item-card-option-name')].map((node) => node.textContent)
  ).toEqual(['공격력 증가', '최종 데미지 증가', '버프력'])
})

const ALL_STATUS_NAMES = [
  '공격력',
  '스탯',
  '모든 속성 강화',
  '공격력 증폭',
  '버프력 증폭',
  '크리티컬'
]
const DEALER_STATUS_NAMES = ['공격력', '스탯', '모든 속성 강화', '공격력 증폭', '크리티컬']
const BUFFER_STATUS_NAMES = ['공격력', '스탯', '버프력 증폭']

it.each([
  { typeDetail: '오라', role: 'buffer', names: BUFFER_STATUS_NAMES },
  { typeDetail: '크리쳐', role: 'buffer', names: BUFFER_STATUS_NAMES },
  { typeDetail: '오라', role: 'dealer', names: DEALER_STATUS_NAMES },
  { typeDetail: '크리쳐', role: 'dealer', names: DEALER_STATUS_NAMES },
  { typeDetail: '오라', role: undefined, names: ALL_STATUS_NAMES },
  { typeDetail: '크리쳐', role: undefined, names: ALL_STATUS_NAMES },
  { typeDetail: '광검', role: 'buffer', names: ALL_STATUS_NAMES },
  { typeDetail: '광검', role: 'dealer', names: ALL_STATUS_NAMES }
] as const)(
  '장비 종류 $typeDetail, 역할 $role 조건에 맞는 스탯을 표시한다',
  async ({ typeDetail, role, names }) => {
    const rows = await renderCard(
      [
        { name: '물리 공격력', value: '50' },
        { name: '마법 공격력', value: '50' },
        { name: '독립 공격력', value: '50' },
        { name: '힘', value: '100' },
        { name: '지능', value: '100' },
        { name: '모든 속성 강화', value: '20' },
        { name: '공격력 증폭', value: '7%' },
        { name: '버프력 증폭', value: '3%' },
        { name: '물리 크리티컬 히트', value: '5%' },
        { name: '마법 크리티컬 히트', value: '5%' }
      ],
      { slots: ['오라'], rows: [{ name: '공격력 증폭', value: '1%', emphasized: false }] },
      role,
      typeDetail
    )

    expect(rows.map(([name]) => name)).toEqual(names)
    expect(container?.querySelector('.item-card-option-name')?.textContent).toBe('공격력 증폭')
  }
)

it.each(['물리 크리티컬 히트', '마법 크리티컬 히트', '크리티컬'])(
  '버퍼 오라에서 %s 행이 하나만 있으면 숨긴다',
  async (name) => {
    const rows = await renderCard([{ name, value: '5%' }], null, 'buffer', '오라')

    expect(rows).toEqual([])
  }
)
