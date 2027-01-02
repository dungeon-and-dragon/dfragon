import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isValidSwitchingEquipmentTotal } from '@dfragon/lib/buff-switching'
import {
  simulatorArtifactDefaults,
  simulatorCatalogItemSchema,
  simulatorCatalogOf,
  simulatorCatalogSeed
} from '@dfragon/lib/simulator-catalog'

const observed = JSON.parse(
  readFileSync(new URL('../data/avatar-preset-observed.json', import.meta.url), 'utf8')
)

test('초기 카탈로그의 ID와 엠블렘 색, 전직 및 두 플래티넘 적용 위치는 관측값과 맞는다', () => {
  const seed = simulatorCatalogSeed()
  const { emblems, platinum, artifacts } = simulatorCatalogOf(seed)
  assert.equal(seed.length, observed.emblemItems.length)
  assert.equal(new Set(seed.map(({ id }) => id)).size, seed.length)
  assert.ok(seed.every((entry) => simulatorCatalogItemSchema.safeParse(entry).success))
  assert.deepEqual(artifacts, { RED: [], BLUE: [], GREEN: [] })

  const itemIds = new Map(
    observed.emblemItems.map(({ itemName, itemIds }) => [itemName, itemIds[0].itemId])
  )
  for (const {
    jobId,
    jobGrowId,
    role,
    mainStat,
    emblems: worn,
    platinum: registered,
    skinEmblem
  } of observed.jobs) {
    for (const [color, { itemName }] of Object.entries(worn)) {
      assert.ok(emblems[color].some((item) => item.itemId === itemIds.get(itemName)))
    }
    assert.ok(emblems.다색.some((item) => item.itemId === itemIds.get(skinEmblem.itemName)))
    for (const itemName of [registered.JACKET, registered.PANTS]) {
      for (const options of [platinum.normal, platinum.buff]) {
        assert.ok(
          options.some(
            (item) =>
              item.itemId === itemIds.get(itemName) &&
              item.jobId === jobId &&
              item.jobGrowId === jobGrowId &&
              item.role === role &&
              item.mainStat === mainStat
          )
        )
      }
    }
  }
})

test('유니크와 레전더리 스위칭 수량은 정수이며 합계 최대 12개다', () => {
  assert.equal(isValidSwitchingEquipmentTotal(4, 8), true)
  assert.equal(isValidSwitchingEquipmentTotal(12, 0), true)
  for (const [unique, legendary] of [
    [4, 9],
    [-1, 4],
    [0, -1],
    [1.5, 2],
    [2, 0.5]
  ]) {
    assert.equal(isValidSwitchingEquipmentTotal(unique, legendary), false)
  }
})

test('같은 엠블렘의 직업, 역할, 주스탯은 등록한 소켓 색별로 유지된다', () => {
  const dealer = {
    jobId: 'a'.repeat(32),
    jobGrowId: 'b'.repeat(32),
    role: 'dealer',
    mainStat: '힘'
  }
  const buffer = {
    jobId: 'c'.repeat(32),
    jobGrowId: 'd'.repeat(32),
    role: 'buffer',
    mainStat: '정신력'
  }
  const option = {
    id: 'emblem',
    itemId: 'e'.repeat(32),
    itemName: '합성 엠블렘',
    itemRarity: '유니크',
    status: 'ready'
  }
  const entry = simulatorCatalogItemSchema.parse({
    ...option,
    kind: 'emblem',
    enabled: true,
    scopes: [
      { slotColor: '붉은빛', ...dealer },
      { slotColor: '붉은빛', ...buffer },
      { slotColor: '다색', ...buffer }
    ]
  })

  const { emblems } = simulatorCatalogOf([entry])

  assert.deepEqual(emblems.붉은빛, [
    { ...option, ...dealer },
    { ...option, ...buffer }
  ])
  assert.deepEqual(emblems.다색, [{ ...option, ...buffer }])
})

test('기본 아티팩트는 색상과 등급마다 중복 없이 교체 가능한 아이템을 제공한다', () => {
  const { artifacts } = simulatorCatalogOf(simulatorArtifactDefaults())
  for (const [color, rare, unique] of [
    ['RED', '기운찬 적룡의 뿔', '타오르는 황혼의 공명'],
    ['BLUE', '기민한 적룡의 날개', '타오르는 영원의 달빛'],
    ['GREEN', '차오르는 수호자의 망토', '빛을 머금은 이슬']
  ]) {
    const items = artifacts[color]
    assert.ok(items.some((item) => item.itemRarity === '레어' && item.itemName === rare))
    assert.ok(items.some((item) => item.itemRarity === '유니크' && item.itemName === unique))
    assert.ok(items.every((item) => item.itemId && item.status === 'ready'))
    assert.equal(new Set(items.map((item) => item.itemName)).size, items.length)
  }
})
