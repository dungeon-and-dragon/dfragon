import type {
  ProfessionCatalogItem,
  ProfessionCatalogRecipe,
  ProfessionsCatalog
} from '@dfragon/lib/professions'
import type { ProfessionPrice } from '#entities/profession/lib/calculate'
import { catalog, doll, mixture, quote, scroll } from './professions.fixture'

function previewItem(
  key: string,
  name: string,
  neopleItemId: string,
  rarity: string,
  price: number
) {
  const item: ProfessionCatalogItem = {
    key,
    name,
    neopleItemId,
    rarity,
    hasOfficialIcon: true,
    tradeable: true,
    npcGoldPrice: null,
    abelloExchange: null
  }

  return { item, price }
}

const breath = previewItem(
  'breath',
  '생명의 숨결',
  '7f6848416b9145cd706c19558844a967',
  '언커먼',
  260
)
const solvent = previewItem(
  'magic-solvent',
  '마력 용해제',
  'a869b2c835a754af42c5dd617d78ea50',
  '언커먼',
  107
)
const cubes = [
  previewItem('red-cube', '적색 큐브 조각', '2e39c013d4d5dfea0da5e3c4565211ad', '언커먼', 78),
  previewItem('blue-cube', '청색 큐브 조각', '7ff2c8e81421ce101f0990ab358ebde9', '언커먼', 65),
  previewItem('white-cube', '흰색 큐브 조각', '4390b9e236193bc39855cc8964d23faa', '언커먼', 80),
  previewItem('black-cube', '흑색 큐브 조각', 'd9bc96637286b4f5449d21d36e44675d', '언커먼', 71)
]

const alchemy = [
  [
    1,
    previewItem(
      'low-hp-elixir',
      '하급 생명력의 비약',
      '6a3a206fd21a4ebe6bea4b566e3b1541',
      '커먼',
      401
    )
  ],
  [
    1,
    previewItem(
      'low-protein',
      '하급 단백질 오일',
      '8281fa61fb166cac7aad74283053a911',
      '언커먼',
      305
    )
  ],
  [
    2,
    previewItem(
      'mid-hp-elixir',
      '중급 생명력의 비약',
      'd3224fa7a31a721f52c61658c0212d0e',
      '언커먼',
      3400
    )
  ],
  [
    2,
    previewItem(
      'mid-mp-elixir',
      '중급 마나의 비약',
      '800bbe8b8ecdeefd5e9cb29334f84c0a',
      '언커먼',
      550
    )
  ],
  [
    3,
    previewItem(
      'high-hp-elixir',
      '상급 생명력의 비약',
      'b53ed15ed1c70476215d0aad7fad7a5f',
      '언커먼',
      720
    )
  ],
  [
    3,
    previewItem(
      'high-mp-elixir',
      '상급 마나의 비약',
      'c7235f55f9c3cf14d4894d7a5b707b19',
      '언커먼',
      820
    )
  ],
  [
    3,
    previewItem(
      'mid-protein',
      '중급 단백질 오일',
      '06e876c56958aa4835d4b91424c17a29',
      '언커먼',
      2640
    )
  ],
  [
    4,
    previewItem(
      'top-hp-elixir',
      '최상급 생명력의 비약',
      '8f5d96dea1a6a387a4fd0dc8edbc0f91',
      '레어',
      6500
    )
  ],
  [
    4,
    previewItem(
      'top-mp-elixir',
      '최상급 마나의 비약',
      '63a9139103c3d002b0cc9df3fe046d72',
      '레어',
      5800
    )
  ],
  [
    5,
    previewItem(
      'high-protein',
      '상급 단백질 오일',
      '25cf9067d3c17f1c07e307ec600246eb',
      '언커먼',
      9000
    )
  ],
  [
    6,
    previewItem('holy-blessing', '성스러운 축복', '6bfeb20843b075ea94b0d3959cd76564', '레어', 17000)
  ],
  [
    7,
    previewItem('super-armor', '슈퍼 아머 포션', 'e24d8836ada93c6e2a1b0f635e6ae27b', '레어', 2300)
  ],
  [8, previewItem('heaven-hp', '천상의 HP 포션', 'e994d68904092bdee578fc4d6a77d420', '레어', 9100)],
  [8, previewItem('heaven-mp', '천상의 MP 포션', 'eb20beb8e4de0023ee8d1bd4244d8b42', '레어', 6100)],
  [
    9,
    previewItem(
      'heaven-hp-mp',
      '천상의 HP & MP 포션',
      'a25621baec354d303c24dd609e29a9f2',
      '레어',
      11000
    )
  ]
] as const

const craftedDoll = previewItem(
  'nezard',
  '떠돌이 용병 네자드',
  '91857429605c7ada6252ab6b8f6486f5',
  '레어',
  4900
)

const previews = [breath, solvent, ...cubes, ...alchemy.map(([, preview]) => preview), craftedDoll]
const alchemyRecipes: ProfessionCatalogRecipe[] = alchemy.map(([requiredLevel, { item }]) => ({
  ...mixture,
  recipeKey: item.key,
  name: item.name,
  requiredLevel,
  output: { itemKey: item.key, quantity: 1 },
  materials: [
    { itemKey: breath.item.key, quantity: 10 },
    { itemKey: solvent.item.key, quantity: 3 }
  ]
}))
const conversions: ProfessionCatalogRecipe[] = cubes.flatMap(({ item: output }) =>
  cubes
    .filter(({ item }) => item.key !== output.key)
    .map(({ item: source }) => {
      const recipeKey = source.key + '-to-' + output.key
      const name = output.name + ' 변환'

      return {
        ...mixture,
        recipeKey,
        name,
        category: 'conversion',
        requiredLevel: 9,
        output: { itemKey: output.key, quantity: 10 },
        materials: [
          { itemKey: source.key, quantity: 10 },
          { itemKey: solvent.item.key, quantity: 1 }
        ]
      }
    })
)

const sampleDoll: ProfessionCatalogRecipe = {
  ...doll,
  recipeKey: craftedDoll.item.key,
  name: craftedDoll.item.name,
  requiredLevel: 3,
  output: { itemKey: craftedDoll.item.key, quantity: 1 },
  materials: [{ itemKey: 'low-protein', quantity: 2 }]
}

const colorlessCube = previewItem(
  'cube',
  '무색 큐브 조각',
  '785e56a0ed4e3efd573da1f56a45217d',
  '언커먼',
  10
).item
const flowerId = 'b'.repeat(32)
const dustId = 'c'.repeat(32)

export const professionsPreviewCatalog: ProfessionsCatalog = {
  ...catalog,
  items: {
    ...catalog.items,
    cube: colorlessCube,
    flower: { ...catalog.items.flower, neopleItemId: flowerId },
    dust: { ...catalog.items.dust, neopleItemId: dustId },
    ...Object.fromEntries(previews.map(({ item }) => [item.key, item]))
  },
  recipes: [...alchemyRecipes, ...conversions, sampleDoll, scroll]
}

export const professionsPreviewKeys = professionsPreviewCatalog.recipes.map(
  (recipe) => recipe.recipeKey
)

export const professionsPreviewPopularKeys = [
  'holy-blessing',
  'super-armor',
  'nezard',
  'heaven-hp-mp',
  'high-protein',
  'scroll',
  'mid-protein',
  'heaven-mp',
  'top-hp-elixir'
]

const cube = quote(10)
const flower = quote(50)
const dust = quote(20)
const previewQuotes = Object.fromEntries(
  previews.map(({ item, price }) => [item.key, quote(price)])
)

export const professionsPreviewPrices: Record<string, ProfessionPrice> = {
  cube,
  flower,
  dust,
  ...previewQuotes
}
