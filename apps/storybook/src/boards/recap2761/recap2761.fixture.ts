export type RecapCharacterFixture = {
  serverId: string
  characterId: string
  characterName: string
  fame: number | null
}

export type RecapContentFixture = {
  name:
    | '베누스'
    | '만들어진 신 나벨'
    | '이내 황혼전'
    | '디레지에 레이드'
    | '아포칼립스'
    | '무너진 성자 미카엘라'
  kind: 'legion' | 'raid'
  total: number
  hard: number
  firstClearedAt: string | null
  mostPlayedCharacter: (RecapCharacterFixture & { count: number }) | null
}

export type RecapSeasonStatusFixture = {
  id: number
  complete: boolean
  backfill: {
    done: number
    total: number
    running: boolean
  }
}

export type AdventureRecapFixture = {
  adventureName: string
  characterCount: number
  representativeCharacter: RecapCharacterFixture | null
  firstPrimevalWeapon: {
    itemName: string
    character: RecapCharacterFixture
    acquiredAt: string
  } | null
  equipment: {
    primeval: number
    epic: number
  }
  contents: RecapContentFixture[]
  oaths: {
    primeval: number
    epic: number
  }
  seasons: RecapSeasonStatusFixture[]
}

export const RECAP_ASSETS = {
  entryDawn: './boards/recap2761/entry-dawn.webp',
  brightSky: './boards/recap2761/bright-sky.webp',
  scene2Bg: './boards/recap2761/scene2-bg.webp',
  scene2Fg: './boards/recap2761/scene2-fg.webp',
  scene2Vishma: './boards/recap2761/scene2-vishma.png',
  scene2VishmaFade: './boards/recap2761/scene2-vishma-fade.png',
  scene2Senir: './boards/recap2761/scene2-senir.png',
  scene2SenirBack: './boards/recap2761/scene2-senir-back.png',
  scene2SenirKneel: './boards/recap2761/scene2-senir-kneel.png',
  primevalWeapon: './boards/recap2761/primeval-weapon.png',
  scene7Stars: './boards/recap2761/scene7-stars.webp',
  scene7Sky: './boards/recap2761/scene7-sky.webp',
  scene7Moon: './boards/recap2761/scene7-moon.png',
  scene7Seria: './boards/recap2761/scene7-seria.png'
} as const

export const SEASON_LABELS: Record<number, string> = {
  10: '중천',
  11: '천해천'
}

const characterOne: RecapCharacterFixture = {
  serverId: 'cain',
  characterId: 'character-1',
  characterName: '캐릭터1',
  fame: 138420
}

const characterTwo: RecapCharacterFixture = {
  serverId: 'cain',
  characterId: 'character-2',
  characterName: '캐릭터2',
  fame: 135180
}

const characterThree: RecapCharacterFixture = {
  serverId: 'diregie',
  characterId: 'character-3',
  characterName: '캐릭터3',
  fame: 131940
}

export const recapFixture: AdventureRecapFixture = {
  adventureName: '모험단1',
  characterCount: 8,
  representativeCharacter: characterOne,
  firstPrimevalWeapon: {
    itemName: '태초의 별 - 소검',
    character: characterOne,
    acquiredAt: '2025-03-14T14:22:00+09:00'
  },
  equipment: {
    primeval: 14,
    epic: 318
  },
  contents: [
    {
      name: '베누스',
      kind: 'legion',
      total: 48,
      hard: 0,
      firstClearedAt: '2025-02-06T20:15:00+09:00',
      mostPlayedCharacter: { ...characterOne, count: 16 }
    },
    {
      name: '만들어진 신 나벨',
      kind: 'raid',
      total: 36,
      hard: 18,
      firstClearedAt: '2025-04-17T22:40:00+09:00',
      mostPlayedCharacter: { ...characterOne, count: 12 }
    },
    {
      name: '이내 황혼전',
      kind: 'raid',
      total: 29,
      hard: 0,
      firstClearedAt: '2025-08-21T21:10:00+09:00',
      mostPlayedCharacter: { ...characterTwo, count: 11 }
    },
    {
      name: '디레지에 레이드',
      kind: 'raid',
      total: 24,
      hard: 12,
      firstClearedAt: '2025-11-06T23:05:00+09:00',
      mostPlayedCharacter: { ...characterOne, count: 9 }
    },
    {
      name: '아포칼립스',
      kind: 'legion',
      total: 22,
      hard: 0,
      firstClearedAt: '2026-06-11T19:30:00+09:00',
      mostPlayedCharacter: { ...characterThree, count: 8 }
    },
    {
      name: '무너진 성자 미카엘라',
      kind: 'raid',
      total: 16,
      hard: 8,
      firstClearedAt: '2026-09-17T22:18:00+09:00',
      mostPlayedCharacter: { ...characterOne, count: 7 }
    }
  ],
  oaths: {
    primeval: 3,
    epic: 64
  },
  seasons: [
    {
      id: 10,
      complete: true,
      backfill: { done: 24, total: 24, running: false }
    },
    {
      id: 11,
      complete: true,
      backfill: { done: 12, total: 12, running: false }
    }
  ]
}

export const recapBackfillFixture: AdventureRecapFixture = {
  ...recapFixture,
  seasons: [
    {
      id: 10,
      complete: false,
      backfill: { done: 18, total: 24, running: true }
    },
    {
      id: 11,
      complete: false,
      backfill: { done: 9, total: 12, running: true }
    }
  ]
}

export const recapFailureFixture: AdventureRecapFixture = {
  ...recapFixture,
  seasons: [
    {
      id: 10,
      complete: false,
      backfill: { done: 14, total: 24, running: false }
    },
    {
      id: 11,
      complete: true,
      backfill: { done: 12, total: 12, running: false }
    }
  ]
}

export function formatRecapDate(iso: string): string {
  const [datePart = ''] = iso.split('T')

  return datePart.replaceAll('-', '.')
}
