interface OathSetOptions {
  readonly equipmentSetId: string
  readonly options: readonly [string, string, string]
}

// 서약 세트와 짝이 되는 장비 세트, 게임에 나오는 순서의 선택지다. 두 세트가 같으면 셋 가운데 고르고, 다르면 가운데 선택지만 쓴다.
// 2026-12-08 운영 DB에서 두 세트가 다른 캐릭터는 거의 모두 가운데 선택지였고, 같은 캐릭터는 셋을 모두 썼다.
const OATH_SET_OPTIONS: ReadonlyMap<number, OathSetOptions> = new Map([
  [
    16201,
    {
      equipmentSetId: '3af7c961e7d8cd8b5b42c5f82af2a0ad',
      options: ['그림자 : 배후 습격', '그림자 : 죽음의 형상', '그림자 : 그림자 동화']
    }
  ],
  [
    16202,
    {
      equipmentSetId: '4ee7bd5912cda6e2a24c1f36d5202b46',
      options: ['페어리 : 노블 엠프레스', '페어리 : 로열가드', '페어리 : 페어리 랜드']
    }
  ],
  [
    16203,
    {
      equipmentSetId: '7f788a703a87d783079b41d0fe6448c9',
      options: ['황금 : 끝나지 않는 꿈', '황금 : 황금의 세계', '황금 : 숭배하라, 세상의 왕을']
    }
  ],
  [
    16204,
    {
      equipmentSetId: 'b92ca7784123b5fea9cea40144925194',
      options: ['용투 : 용제 강림', '용투 : 세계를 태우는 불꽃', '용투 : 싸워야만 하는 운명']
    }
  ],
  [
    16205,
    {
      equipmentSetId: '11f7d203a05ea6f13300c0facb39f11e',
      options: ['정화 : 심연의 타락', '정화 : 찬란한 정화', '정화 : 혼돈']
    }
  ],
  [
    16206,
    {
      equipmentSetId: '7c9c8335b72c2907df20786f8f5b27f0',
      options: ['행운 : 찬란한 운명', '행운 : 일궈낸 운명', '행운 : 혼돈의 운명']
    }
  ],
  [
    16207,
    {
      equipmentSetId: '2877466bc2fc8bedf7799d88167c9fe3',
      options: ['한계 : 압도적인 힘', '한계 : 무한동력', '한계 : 오버로드']
    }
  ],
  [
    16208,
    {
      equipmentSetId: '4e65968c4d30898e6879434dc641b6e4',
      options: ['자연 : 자연의 벗', '자연 : 기상 이변', '자연 : 아마겟돈']
    }
  ],
  [
    16209,
    {
      equipmentSetId: '854dc8c01b1bc231e132dae5df3c52bc',
      options: ['발키리 : 종말의 날', '발키리 : 천벌의 날개', '발키리 : 심판의 창']
    }
  ],
  [
    16210,
    {
      equipmentSetId: '93e7825053bdec4e0f4c12837cf4f57e',
      options: ['여우 : 환상', '여우 : 초월', '여우 : 집중']
    }
  ],
  [
    16211,
    {
      equipmentSetId: 'e23286107ba4328af86c83aabc347e9e',
      options: ['무리 : 고독한 사냥꾼', '무리 : 길잡이의 조력자', '무리 : 길잡이의 계승자']
    }
  ],
  [
    16212,
    {
      equipmentSetId: '8e9cb65cb6285d7e2f084f440aa18870',
      options: ['마력 : 매지컬 프리즘', '마력 : 미스틱 웨폰', '마력 : 매직 컨트롤']
    }
  ]
])

const optionNames = new Set([...OATH_SET_OPTIONS.values()].flatMap(({ options }) => options))

export function matchingOathSetId(equipmentSetId: string | null): number | null {
  for (const [id, set] of OATH_SET_OPTIONS) {
    if (set.equipmentSetId === equipmentSetId) {
      return id
    }
  }

  return null
}

export function isOathSetOption(name: string): boolean {
  return optionNames.has(name)
}

export function selectableOathSetOptions(
  oathSetId: number,
  equipmentSetId: string | null
): readonly string[] {
  const oathSet = OATH_SET_OPTIONS.get(oathSetId)

  if (oathSet === undefined) {
    return []
  }

  if (oathSet.equipmentSetId === equipmentSetId) {
    return oathSet.options
  }

  return [oathSet.options[1]]
}

export function oathSetOptionOf(
  oathSetId: number,
  equipmentSetId: string | null,
  preferred: readonly unknown[]
): string | null {
  const selectable = selectableOathSetOptions(oathSetId, equipmentSetId)

  for (const name of preferred) {
    if (typeof name === 'string' && selectable.includes(name)) {
      return name
    }
  }

  const oathSet = OATH_SET_OPTIONS.get(oathSetId)

  if (oathSet === undefined) {
    return null
  }

  return oathSet.options[1]
}
