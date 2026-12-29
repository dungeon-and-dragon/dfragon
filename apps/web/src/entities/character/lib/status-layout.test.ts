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
    efficiency: {
      role: 'dealer',
      mainStat: '힘',
      dungeonElement: 484,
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

const PURIFY_SET_EXPLAIN = [
  '[칠흑의 정화] [장비 발동 옵션]',
  '정화와 타락의 힘을 선택하여 사용합니다.',
  '',
  '[정화]',
  '- 최종 데미지 17.5% 증가',
  '- 스킬 쿨타임 30% 감소(각성기 제외)',
  '',
  '[타락]',
  '- 스킬 쿨타임 55% 감소(각성기 제외)',
  '- 특수 오브젝트 데미지 +17.5%'
].join('\n')

it.each([
  {
    caseName: '회복속도 0%에서 정화와 타락 적용',
    reduction: 30.7,
    recovery: 0,
    finalRate: 30.7,
    explainDetail: '  ',
    expectedModes: [
      { label: '정화', value: 51.5 },
      { label: '타락', value: 68.8 }
    ]
  },
  {
    caseName: '정화 49.95%를 소수 첫째 자리에서 50%로 반올림',
    reduction: 28.5,
    recovery: 0,
    finalRate: 28.5,
    expectedModes: [
      { label: '정화', value: 50 },
      { label: '타락', value: 67.8 }
    ]
  },
  {
    caseName: '회복속도 20%를 함께 반영',
    reduction: 15,
    recovery: 20,
    finalRate: 29.2,
    expectedModes: [
      { label: '정화', value: 50.4 },
      { label: '타락', value: 68.1 }
    ]
  },
  {
    caseName: '반올림된 최종값 대신 감소율과 회복속도로 타락을 계산',
    reduction: 14,
    recovery: 20,
    finalRate: 28.3,
    expectedModes: [
      { label: '정화', value: 49.8 },
      { label: '타락', value: 67.8 }
    ]
  },
  {
    caseName: '쿨타임 감소 누락 시 회복속도가 반영된 최종값 사용',
    reduction: null,
    recovery: 20,
    finalRate: 29.2,
    expectedModes: [
      { label: '정화', value: 50.4 },
      { label: '타락', value: 68.1 }
    ]
  },
  {
    caseName: '회복속도 누락 시 최종값 사용',
    reduction: 15,
    recovery: null,
    finalRate: 29.2,
    expectedModes: [
      { label: '정화', value: 50.4 },
      { label: '타락', value: 68.1 }
    ]
  },
  {
    caseName: '70% 상한 초과 시 70%로 제한',
    reduction: 35,
    recovery: 0,
    finalRate: 35,
    expectedModes: [
      { label: '정화', value: 54.5 },
      { label: '타락', value: 70 }
    ]
  }
])(
  '칠흑의 정화 세트를 착용하면 정화와 타락 최종 쿨타임 감소율을 계산한다: $caseName',
  ({ reduction, recovery, finalRate, explainDetail, expectedModes }) => {
    const detail = characterDetailFixture('dealer')
    detail.status.status = [
      { name: '쿨타임 감소', value: reduction },
      { name: '쿨타임 회복속도', value: recovery },
      { name: '최종 쿨타임 감소율', value: finalRate }
    ]
    detail.equipment.setItemInfo = [
      {
        setItemId: '11f7d203a05ea6f13300c0facb39f11e',
        setItemName: '칠흑의 정화 : 균형 세트',
        setItemRarityName: '태초',
        active: {
          setPoint: { current: 2695, min: 2550, max: 2550 },
          status: [],
          explainDetail,
          explain: PURIFY_SET_EXPLAIN
        }
      }
    ]

    expect(toStatusLayout(detail).cooldown?.modes).toEqual(expectedModes)
  }
)
