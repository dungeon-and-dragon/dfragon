import type {
  DungeonLifeCatalog,
  DungeonLifeMaterial,
  DungeonLifePack,
  DungeonLifeRecipe
} from '#pages/dungeon-life/catalog'

const sampleGem =
  'data:image/webp;base64,UklGRoAAAABXRUJQVlA4THQAAAAvF8AFEB+gkG0EaP5C91GcnUK2EaD5G53BCyUQIPzfGBKhYP4DsF/OJbiKZKuOuop/BOEj74hA11GBHnQk2ZUQ0X+Fadsw2e0p/mOBUaE3uCdsKYwllb6kcS+ZbEtSxrIk9Rmvd1/SGEsqthTcE3qDUUHxgw=='
const sampleCloak =
  'data:image/webp;base64,UklGRp4AAABXRUJQVlA4TJIAAAAvP8APECdAkG0zjvGO7EqXUdC2DVMqhVnCbyNBkG0zh8FM9Gznmf8A2O99STJgFUlSKzgFrIMrkLAOqPNvihxe+Izo/wS4nzUAWAMAfkUosAJV/2FCxa0s/JIAwC1UMyOZDor1ednMSFJupdZIt8otyp3UOtKdcg/lRmpd6Ua5j3IftYF0nzxCGYrD2+lYHPmxAQ=='

function material(
  name: string,
  details: Pick<DungeonLifeMaterial, 'rarity' | 'group' | 'src' | 'desc'>
): DungeonLifeMaterial {
  return { name, price: [], limit: '', ...details }
}

function recipe(
  details: Pick<DungeonLifeRecipe, 'name' | 'tab' | 'rarity' | 'group' | 'parts'> &
    Partial<DungeonLifeRecipe>
): DungeonLifeRecipe {
  const name = `${details.name} 제작서`
  const desc = `${details.name}의 제작법을 배웁니다.`

  return {
    book: {
      name,
      rarity: 'uncommon',
      price: [20, '씰'],
      limit: '1개',
      level: 2,
      src: [],
      desc
    },
    seller: '데이',
    npc: '',
    effect: null,
    ...details
  }
}

const items: DungeonLifeMaterial[] = [
  {
    name: '달 조각',
    rarity: 'rare',
    pic: 'sample-gem',
    price: [8, '씰'],
    limit: '매일 5개',
    src: ['채집', '비비 상점'],
    desc: '달빛이 밴 작은 조각입니다.',
    group: '기본 재료'
  },
  material('빛나는 실', {
    rarity: 'uncommon',
    group: '제작 재료',
    src: ['제작'],
    desc: '달 조각으로 만든 실입니다.'
  }),
  material('달콩', {
    rarity: 'uncommon',
    group: '작물',
    src: ['재배'],
    desc: '둥글고 부드러운 콩입니다.'
  }),
  material('별콩', {
    rarity: 'rare',
    group: '작물',
    src: ['재배'],
    desc: '별처럼 반짝이는 콩입니다.'
  }),
  material('달콩 씨앗', {
    rarity: 'common',
    group: '씨앗',
    src: ['달콩 씨앗 봉투'],
    desc: '텃밭에서 달콩을 기릅니다.'
  }),
  material('별콩 씨앗', {
    rarity: 'common',
    group: '씨앗',
    src: ['별콩 씨앗 봉투'],
    desc: '텃밭에서 별콩을 기릅니다.'
  })
]

const recipes: DungeonLifeRecipe[] = [
  recipe({
    name: '빛나는 실',
    desc: '달 조각으로 만든 실입니다.',
    tab: 0,
    group: '제작 재료',
    rarity: 'uncommon',
    parts: { '달 조각': 2 }
  }),
  recipe({
    name: '달빛 수프',
    desc: '한 숟갈 먹으면 속이 따뜻해집니다.',
    tab: 1,
    group: '요리',
    rarity: 'unique',
    seller: '전장의 주방장',
    parts: { 달콩: 2, 별콩: 1 },
    effect: {
      values: [['HP 회복', '25%', '5초']],
      text: '5초 동안 HP를 회복합니다.',
      cooldown: '12초',
      shared: '회복 아이템'
    }
  }),
  recipe({
    name: '별가루 폭탄',
    tab: 2,
    group: '폭탄',
    rarity: 'rare',
    parts: { '달 조각': 1 },
    effect: { values: [], text: '주변 적에게 피해를 줍니다.', cooldown: '20초' }
  }),
  recipe({
    name: '나뭇잎 의자',
    desc: '마을에 나뭇잎 의자를 설치합니다.',
    tab: 3,
    group: '오브젝트',
    rarity: 'common',
    parts: { '빛나는 실': 2 }
  }),
  recipe({
    name: '별빛 망토',
    tab: 4,
    group: '에이',
    rarity: 'epic',
    seller: '셀린',
    npc: '에이',
    anim: 0,
    parts: { '빛나는 실': 4, '달 조각': 1 },
    book: {
      name: '별빛 망토 제작서',
      rarity: 'rare',
      price: [3, '달 조각'],
      limit: '1개',
      level: 3,
      src: [],
      desc: '별빛 망토의 제작법을 배웁니다.'
    }
  })
]

const packs = ['달콩', '별콩'].map((name): DungeonLifePack => {
  const packName = `${name} 씨앗 봉투`
  const desc = `${name} 씨앗 3개가 들어 있습니다.`
  const seed = `${name} 씨앗`

  return {
    name: packName,
    rarity: 'common',
    price: [12, '씰'],
    limit: '',
    src: [],
    desc,
    group: '씨앗 봉투',
    seller: '굿맨',
    seed
  }
})

export const dungeonLifeFixture: DungeonLifeCatalog = {
  items,
  recipes,
  packs,
  crops: [
    {
      name: '달콩',
      packName: '달콩 씨앗 봉투',
      packPrice: 12,
      count: 3,
      seconds: 500,
      points: 2,
      sale: 14
    },
    {
      name: '별콩',
      packName: '별콩 씨앗 봉투',
      packPrice: 12,
      count: 3,
      seconds: 300,
      points: 2,
      sale: 14
    }
  ],
  pics: { 'sample-gem': sampleGem },
  costumes: [sampleCloak]
}

const visitorCrops = dungeonLifeFixture.crops.map((crop) =>
  crop.name === '달콩' ? { ...crop, visitor: { npc: '달 마을 손님', seals: 43 } } : crop
)

export const dungeonLifeVisitorFixture: DungeonLifeCatalog = {
  ...dungeonLifeFixture,
  crops: visitorCrops
}
