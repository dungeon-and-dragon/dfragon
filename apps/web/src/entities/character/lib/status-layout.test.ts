import { MALE_CRUSADER_JOB } from '@dfragon/lib'
import { expect, it } from 'vitest'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { toStatusLayout } from './status-layout'

it.each([
  {
    job: '블레이드',
    jobId: '1645c45aabb008c98406b3a16447040d',
    jobGrowId: '92da05ec93fb43406e193ffb9a2a629b',
    main: '힘',
    attack: '독립 공격',
    crits: ['물리 크리티컬']
  },
  {
    job: '배틀메이지',
    jobId: '3909d0b188e9c95311399f776e331da5',
    jobGrowId: '6d459bc74ba73ee4fe5cdc4655400193',
    main: '힘 / 지능',
    attack: '물리 / 마법 공격',
    crits: ['물리 크리티컬', '마법 크리티컬']
  },
  {
    job: '스핏파이어(여)',
    jobId: '944b9aab492c15a8474f96947ceeb9e4',
    jobGrowId: 'c9b492038ee3ca8d27d7004cf58d59f3',
    main: '힘 / 지능',
    attack: '독립 공격',
    crits: ['물리 크리티컬', '마법 크리티컬']
  },
  {
    job: '크루세이더(남, 딜러)',
    ...MALE_CRUSADER_JOB,
    main: '지능',
    attack: '독립 공격',
    crits: ['마법 크리티컬']
  }
])(
  '$job 전직과 역할에 맞는 주 스탯, 공격, 크리티컬만 남긴다',
  ({ jobId, jobGrowId, main, attack, crits }) => {
    const detail = characterDetailFixture('dealer')
    const layout = toStatusLayout({
      ...detail,
      character: { ...detail.character, jobId, jobGrowId }
    })

    expect(layout.hero.map((row) => row.label)).toEqual([main, attack, '화, 명속성 강화'])
    expect(layout.crits.map((row) => row.label)).toEqual(crits)
    expect(layout.solo).toBeNull()
  }
)

it('미전직은 기본 스탯 4개와 세 공격, 두 크리티컬을 모두 남긴다', () => {
  const detail = characterDetailFixture('dealer')
  detail.character.jobGrowId = '00000000000000000000000000000000'
  const layout = toStatusLayout(detail)

  expect(layout.hero.map((row) => row.label)).toEqual(['힘', '지능', '체력', '정신력'])
  expect(layout.details.map((row) => row.label)).toEqual([
    '물리 공격',
    '마법 공격',
    '독립 공격',
    '화, 명속성 강화',
    '공격력 증가',
    '공격력 증폭',
    '화, 명속성 피해',
    '특수 오브젝트 데미지',
    '최종 데미지 증가'
  ])
  expect(layout.crits.map((row) => row.label)).toEqual(['물리 크리티컬', '마법 크리티컬'])
})

it('속성 피해도 강화가 가장 높은 속성만 표시하고 누락된 수치와 숫자가 아닌 값은 생략한다', () => {
  const detail = characterDetailFixture('dealer')
  detail.status.status = [
    { name: '화속성 강화', value: null },
    { name: '수속성 강화', value: '350' },
    { name: '수속성 피해', value: 142.75 },
    { name: '명속성 강화', value: 330 },
    { name: '명속성 피해', value: 150 },
    { name: '힘', value: '-' },
    { name: '캐스팅 속도', value: '' },
    { name: '물리 크리티컬', value: 0 }
  ]

  const layout = toStatusLayout(detail)

  expect(layout.hero).toEqual([{ label: '수속성 강화', value: '350' }])
  expect(layout.details).toEqual([{ label: '수속성 피해', value: '142.75%' }])
  expect(layout.crits).toEqual([{ label: '물리 크리티컬', value: 0, cap: 100 }])
  expect(layout.speeds).toEqual([])
  expect(layout.cooldown).toBeNull()
})

it('최고 속성 강화가 같은 속성은 던전 피해를 한 줄에 표시한다', () => {
  const detail = characterDetailFixture('dealer')
  detail.statusAnalysis = {
    dungeonCrit: null,
    element: { names: ['화', '명'], value: 306 },
    efficiency: {
      role: 'dealer',
      mainStat: '힘',
      dungeonElement: 484,
      elementDamage: 222.8,
      mainStatGain: null,
      attackGain: null
    }
  }

  const layout = toStatusLayout(detail)

  expect(layout.details).toContainEqual({
    label: '화, 명속성 피해',
    value: '222.80%',
    dungeon: true
  })
})

it.each([
  [70, 0, undefined],
  [66, 0, '쿨타임 감소 66%, 회복속도 0%'],
  [70, 15, '쿨타임 감소 70%, 회복속도 15%'],
  [66, 15, '쿨타임 감소 66%, 회복속도 15%']
] as const)(
  '최종 70%%에서 쿨타임 감소 %i%%, 회복속도 %i%%에 따라 세부값을 표시한다',
  (reduction, recovery, expected) => {
    const detail = characterDetailFixture('dealer')
    detail.status.status = [
      { name: '쿨타임 감소', value: reduction },
      { name: '쿨타임 회복속도', value: recovery },
      { name: '최종 쿨타임 감소율', value: 70 }
    ]

    expect(toStatusLayout(detail).cooldown).toEqual({
      label: '최종 쿨타임 감소율',
      value: 70,
      cap: 70,
      detail: expected
    })
  }
)

it.each(['active', 'passive'] as const)(
  '역할 정보가 없어도 %s에 용기의 은총이 있으면 배틀 크루에 솔플 지표를 표시하지 않는다',
  (kind) => {
    const detail = characterDetailFixture('buffer')
    Object.assign(detail.character, MALE_CRUSADER_JOB)
    detail.card = null
    detail.statusAnalysis = null
    detail.skillStyle!.style![kind] = [
      { name: '용기의 은총', level: 15, skillId: null, requiredLevel: 15 }
    ]

    const layout = toStatusLayout(detail)
    expect(layout.solo).toBeNull()
    expect(layout.hero[0].label).toBe('지능')
  }
)

it('구형 분석에서도 던전 속성 강화와 효율을 남기고 없는 던전 피해는 계산하지 않는다', () => {
  const detail = characterDetailFixture('dealer')
  detail.statusAnalysis = {
    dungeonCrit: { physical: 124, magical: null },
    efficiency: {
      role: 'dealer',
      mainStat: '힘',
      dungeonElement: 436,
      mainStatGain: { solo: 1.56, party: 0.083 },
      attackGain: null
    }
  }

  const layout = toStatusLayout(detail)

  expect(layout.hero[0].gain).toEqual({ solo: 1.56, party: 0.083 })
  expect(layout.hero[2]).toMatchObject({ label: '화, 명속성 강화', dungeonElement: 436 })
  expect(layout.hero[2].elementGains).toBeUndefined()
  expect(layout.details).toContainEqual({ label: '화, 명속성 피해', value: '142.7%' })
  expect(layout.crits[0].value).toBe(124)
})
