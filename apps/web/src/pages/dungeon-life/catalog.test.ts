import { expect, it } from 'vitest'
import { parseDungeonLifeCatalog } from './catalog'
import { dungeonLifeFixture } from './api/catalog.fixture'

it('재료, 제작서, 씨앗 봉투가 연결된 카탈로그를 읽는다', () => {
  expect(parseDungeonLifeCatalog(dungeonLifeFixture)).toEqual(dungeonLifeFixture)
})

it('아이템 그림과 착용 이미지가 없어도 이름과 재료 수량을 읽는다', () => {
  const parsed = parseDungeonLifeCatalog({
    ...dungeonLifeFixture,
    pics: undefined,
    costumes: undefined
  })

  expect(parsed.pics).toEqual({})
  expect(parsed.costumes).toEqual([])
  expect(parsed.items).toContainEqual(
    expect.objectContaining({ name: '달 조각', pic: 'sample-gem' })
  )
  expect(parsed.recipes).toContainEqual(
    expect.objectContaining({ name: '별빛 망토', parts: { '빛나는 실': 4, '달 조각': 1 } })
  )
})

it('등록되지 않은 제작 재료를 참조하면 카탈로그를 거부한다', () => {
  const recipes = dungeonLifeFixture.recipes.map((recipe) => ({
    ...recipe,
    parts: { '없는 재료': 2 }
  }))
  expect(() => parseDungeonLifeCatalog({ ...dungeonLifeFixture, recipes })).toThrow('제작법의 재료')
})

it.each([
  { seller: '' },
  { parts: {} },
  { parts: { '달 조각': 0 } },
  { book: { ...dungeonLifeFixture.recipes[0]?.book, price: [] } }
])('판매처, 구매 가격, 제작 재료가 빠진 제작서를 거부한다 (%j)', (invalid) => {
  const recipes = dungeonLifeFixture.recipes.map((recipe, index) =>
    index === 0 ? { ...recipe, ...invalid } : recipe
  )

  expect(() => parseDungeonLifeCatalog({ ...dungeonLifeFixture, recipes })).toThrow()
})

it.each([
  { points: 0 },
  { count: 0 },
  { count: 2 },
  { seconds: Infinity },
  { packName: '없는 씨앗 봉투' }
])('작물 가격이나 효율 계산에 쓸 수 없는 데이터를 거부한다 (%j)', (invalid) => {
  const crops = dungeonLifeFixture.crops.map((crop) => ({ ...crop, ...invalid }))
  expect(() => parseDungeonLifeCatalog({ ...dungeonLifeFixture, crops })).toThrow()
})

it.each([-1, 1.2])('씨앗 봉투와 작물에 같은 잘못된 가격 %s가 있어도 거부한다', (packPrice) => {
  const crops = dungeonLifeFixture.crops.map((crop) => ({ ...crop, packPrice }))
  const packs = dungeonLifeFixture.packs.map((pack) => ({ ...pack, price: [packPrice, '씰'] }))

  expect(() => parseDungeonLifeCatalog({ ...dungeonLifeFixture, crops, packs })).toThrow()
})

it('씨앗 봉투의 판매가와 작물에 쓰인 가격이 다르면 거부한다', () => {
  const crops = dungeonLifeFixture.crops.map((crop) => ({ ...crop, packPrice: 30 }))

  expect(() => parseDungeonLifeCatalog({ ...dungeonLifeFixture, crops })).toThrow('씨앗 봉투')
})

it.each([
  'https://example.com/sample.webp',
  'data:image/svg+xml;base64,PHN2Zz4=',
  'data:image/webp;base64,AAAAAAAAAAAAAAAA'
])('그림이 WebP 데이터가 아니면 거부한다 (%s)', (url) => {
  expect(() => parseDungeonLifeCatalog({ ...dungeonLifeFixture, pics: { icon: url } })).toThrow()
  expect(() => parseDungeonLifeCatalog({ ...dungeonLifeFixture, costumes: [url] })).toThrow()
})
