// @vitest-environment jsdom
import { expect, it } from 'vitest'
import type { ItemStats } from '#entities/ranking'
import { skillLevelChart, weaponBars } from './item-stats-bars'

const item = (name: string, count: number) => ({
  itemId: name,
  name,
  typeDetail: null,
  rarity: null,
  level: null,
  count
})

// 합성 통계다. 이름 끝 [NLv] 표기만 게임 응답과 같다.
const stats: ItemStats = {
  computedAt: '2026-11-29T00:00:00.000Z',
  sampleSize: 200,
  oathUpgrades: [],
  slots: [
    {
      slotId: 'TITLE',
      items: [
        item('합성 칭호', 40),
        item('합성 칭호 플래티넘[80Lv]', 30),
        item('다른 합성 칭호[80Lv]', 10),
        item('합성 칭호 플래티넘[30Lv]', 20)
      ]
    },
    { slotId: 'CREATURE', items: [item('합성 크리쳐[100Lv]', 4), item('합성 크리쳐', 46)] },
    { slotId: 'RING', items: [item('합성 반지[45Lv]', 9)] }
  ]
}

const series = [
  { slotId: 'TITLE', name: '칭호', color: 'title-color' },
  { slotId: 'CREATURE', name: '크리쳐', color: 'creature-color' },
  { slotId: 'WEAPON_AVATAR', name: '무기 아바타', color: 'avatar-color' }
]

it('고른 부위들의 이름 끝 Lv을 아이템과 상관없이 합쳐 Lv 오름차순으로 두고, 부위마다 그 부위가 저장된 캐릭터 수 대비 비율을 낸다', () => {
  const chart = skillLevelChart(stats, series)

  expect(chart.x.map(({ title, tick }) => [title, tick])).toEqual([
    ['30Lv', '30'],
    ['80Lv', '80'],
    ['100Lv', '100']
  ])
  expect(chart.bars).toEqual([
    { key: 'TITLE', name: '칭호', color: 'title-color', values: [20, 40, 0] },
    { key: 'CREATURE', name: '크리쳐', color: 'creature-color', values: [0, 0, 8] },
    { key: 'WEAPON_AVATAR', name: '무기 아바타', color: 'avatar-color', values: [0, 0, 0] }
  ])
})

it('Lv이 붙은 아이템이 없으면 x축과 값이 비어 있다', () => {
  const chart = skillLevelChart({ ...stats, slots: [] }, series)

  expect(chart.x).toEqual([])
  expect(chart.bars.map(({ values }) => values)).toEqual([[], [], []])
})

it('무기 막대는 이번 시즌 태초 무기만 두고, 접두사만 다르고 종류가 같은 무기를 접두사 없는 무기의 itemId로 합친다', () => {
  const weapon = (
    itemId: string,
    name: string,
    typeDetail: string,
    rarity: string,
    level: number,
    count: number
  ) => ({
    itemId,
    name,
    typeDetail,
    rarity,
    level,
    count
  })

  const weapons = [
    weapon('sick', '검은 질병의 합성 무기', '도', '태초', 115, 40),
    weapon('plain', '합성 무기', '도', '태초', 115, 20),
    weapon('epic', '합성 무기', '도', '에픽', 115, 15),
    weapon('last-season', '지난 시즌 무기', '도', '태초', 110, 10),
    weapon('scythe', '합성 무기', '낫', '태초', 115, 5)
  ]
  const bars = weaponBars(
    {
      computedAt: '2026-11-29T00:00:00.000Z',
      sampleSize: 100,
      oathUpgrades: [],
      slots: [{ slotId: 'WEAPON', items: weapons }]
    },
    { jobId: 'synthetic-job' }
  )

  expect(bars.map(({ itemId, name, value }) => [itemId, name, value])).toEqual([
    ['plain', '합성 무기', 60],
    ['scythe', '합성 무기', 5]
  ])
})
