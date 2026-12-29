// @vitest-environment jsdom
import { MALE_CRUSADER_JOB } from '@dfragon/lib'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type CharacterDetailView, characterDetailViewSchema } from '#entities/character'
import {
  characterDetailFixture,
  characterDetailResponse
} from '#entities/character/api/character-detail.fixture'
import { StatusTab } from './StatusTab'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

async function render(detail: CharacterDetailView): Promise<void> {
  await act(async () => root.render(<StatusTab detail={detail} />))
}

function rows(section: string) {
  return [
    ...container.querySelectorAll(
      `dl[aria-label="${section}"] > div, section[aria-label="${section}"] dl > div`
    )
  ].map((row) => [row.querySelector('dt')?.textContent, row.querySelector('dd')?.textContent])
}

it('물리 퍼센트 딜러는 핵심 능력치와 공격 지표만 남기고 미사용 스탯 50개와 버프를 숨긴다', async () => {
  const detail = characterDetailFixture('dealer')
  await render(detail)

  expect(detail.status.status).toHaveLength(79)
  expect(rows('핵심 능력치')).toEqual([
    ['힘', '5,451'],
    ['물리 공격', '3,318'],
    ['화, 명속성 강화', '306']
  ])
  expect(rows('공격 지표')).toEqual([
    ['공격력 증가', '71,104.5%'],
    ['공격력 증폭', '73%'],
    ['화, 명속성 피해', '142.7%'],
    ['특수 오브젝트 데미지', '12%'],
    ['최종 데미지 증가', '122,134,200%']
  ])
  expect(container.querySelectorAll('dt')).toHaveLength(8)
  expect(container.querySelectorAll('li')).toHaveLength(5)
  expect(container.textContent).not.toContain('적용 중인 버프')
  expect(container.textContent).not.toContain('모험단 버프')
})

it('분석이 없는 구버전 응답은 마을 크리티컬과 쿨타임, 세 속도의 누적 수치를 표시한다', async () => {
  await render(characterDetailFixture('dealer'))

  expect(container.querySelector('input')).toBeNull()
  expect(container.textContent).not.toContain('100 증가하면')
  expect(container.textContent).toContain('평상시 +15.4%p')
  expect(container.textContent).toContain('아포 추가 +52.4%p')
  expect([...container.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '물리 크리티컬89.5%/ 100%',
    '최종 쿨타임 감소율46.1%/ 70%',
    '공격 속도122%/ 200%평상시 137.4%아포 189.8%',
    '캐스팅 속도105.5%/ 300%평상시 120.9%아포 173.3%',
    '이동 속도137%/ 300%평상시 152.4%아포 204.8%'
  ])

  for (const tone of ['bg-chart-base', 'bg-chart-3', 'bg-chart-4']) {
    expect(container.querySelectorAll(`li .${tone}`)).toHaveLength(3)
  }
})

it.each([
  [null, 89.5, 'text-fg-danger', 'bg-chart-8'],
  [99.9, 99.9, 'text-fg-danger', 'bg-chart-8'],
  [100, 100, 'text-chart-label-1', 'bg-chart-1'],
  [105.5, 105.5, 'text-chart-label-1', 'bg-chart-1']
] as const)(
  '던전 물리 크리티컬 %s에서 100%% 기준으로 색을 바꾸고 막대만 제한한다',
  async (physical, shown, text, bar) => {
    const detail = characterDetailFixture('dealer')
    await render({
      ...detail,
      statusAnalysis: { dungeonCrit: { physical, magical: 120 }, efficiency: null }
    })

    const row = container.querySelector('li')
    expect(row?.textContent).toBe(`물리 크리티컬${shown}%/ 100%`)
    expect(row?.querySelector(`.${text}`)?.textContent).toContain(`${shown}%`)
    expect(row?.querySelector<HTMLElement>(`.${bar}`)?.style.width).toBe(`${Math.min(100, shown)}%`)
  }
)

it('딜러의 +100 솔플, 파티 효율을 표시하고 입력마다 던전 속성 강화 기준으로 상승률을 갱신한다', async () => {
  const detail = characterDetailFixture('dealer')
  await render({
    ...detail,
    statusAnalysis: {
      dungeonCrit: null,
      efficiency: {
        role: 'dealer',
        mainStat: '힘',
        dungeonElement: 436,
        mainStatGain: { solo: 1.56, party: 0.083 },
        attackGain: { solo: 2.93, party: 0.289 }
      }
    }
  })

  const [main, attack, element] = container.querySelectorAll('dl[aria-label="핵심 능력치"] > div')

  expect(main.textContent).toBe('힘5,451힘이 100 증가하면솔플+1.56%파티+0.083%')
  expect(attack.textContent).toBe('물리 공격3,318물리 공격력이 100 증가하면솔플+2.93%파티+0.29%')
  expect(element.querySelector('dd')?.textContent).toBe('436')
  expect(element.textContent).toContain('마을 속성 강화 306')
  const input = container.querySelector<HTMLInputElement>('input[aria-label="속성 강화 증가량"]')
  expect(input?.value).toBe('10')
  expect(element.textContent).toContain('+1.49%')

  for (const [delta, gain] of [
    ['25', '+3.74%'],
    ['', '+0.000%'],
    ['1', '+0.15%']
  ]) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, delta)
      input?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(element.textContent).toContain(gain)
  }
})

it.each([
  [484, '던전 222.80%'],
  [null, '164.3%']
] as const)(
  '딜러의 던전 속성 강화가 %s일 때 가장 높은 속성의 피해를 표시한다',
  async (dungeonElement, damage) => {
    const detail = characterDetailFixture('dealer')
    detail.status.status = [
      { name: '화속성 강화', value: 344 },
      { name: '수속성 강화', value: 344 },
      { name: '명속성 강화', value: 344 },
      { name: '암속성 강화', value: 354 },
      { name: '암속성 피해', value: 164.3 }
    ]
    detail.statusAnalysis = {
      dungeonCrit: null,
      efficiency: {
        role: 'dealer',
        mainStat: '힘',
        dungeonElement,
        mainStatGain: null,
        attackGain: null
      }
    }
    await render(detail)

    expect(rows('공격 지표')).toEqual([['암속성 피해', damage]])

    const input = container.querySelector<HTMLInputElement>('input[aria-label="속성 강화 증가량"]')

    if (dungeonElement == null) {
      expect(rows('핵심 능력치')).toEqual([['암속성 강화', '354']])
      expect(input).toBeNull()

      return
    }

    expect(rows('핵심 능력치')).toEqual([['암속성 강화', '484']])
    expect(container.textContent).toContain('마을 속성 강화 354')

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '20')
      input?.dispatchEvent(new Event('input', { bubbles: true }))
    })

    expect(container.textContent).toContain('+2.79%')
  }
)

it('남 크루세이더는 체력과 정신력 중 분석 대상에만 버프점수 증가량을 표시한다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({
    ...detail,
    character: { ...detail.character, ...MALE_CRUSADER_JOB },
    card: {
      role: 'buffer',
      score: {
        calculator: 'buff',
        value: 102500,
        skipped: null,
        approximate: null,
        versions: { package: 'test', rulesRev: 'test', bundleId: 'test' }
      }
    },
    statusAnalysis: {
      dungeonCrit: null,
      efficiency: { role: 'buffer', mainStat: '정신력', buffScoreGain: 1.4965853658536585 }
    }
  })

  expect(rows('핵심 능력치').map(([name]) => name)).toEqual(['체력', '정신력'])
  expect(container.textContent).toContain(
    '체력5,767정신력7,692정신력 100이 증가하면버프점수 +1,534'
  )
  expect(container.querySelectorAll('.text-score-buffer')).toHaveLength(1)
  expect(container.querySelector('input')).toBeNull()
  expect(container.textContent).not.toContain('파티')
})

it('뮤즈는 파티와 솔플의 전투 항목을 나란히 표시하고 기준 점수가 없으면 버프점수 증가량을 생략한다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({
    ...detail,
    statusAnalysis: {
      dungeonCrit: null,
      efficiency: { role: 'buffer', mainStat: '정신력', buffScoreGain: 1.5 }
    }
  })

  expect(rows('핵심 능력치')).toEqual([['정신력', '7,692']])
  expect(container.textContent).not.toContain('버프력')
  expect(container.textContent).not.toContain('버프점수')
  expect(container.querySelector('section[aria-label="공격 지표"]')).toBeNull()
  expect(container.textContent).not.toContain('독립 공격')
  expect(container.textContent).not.toContain('최종 데미지 증가')
  const party = container.querySelector('section[aria-label="전투, 속도"]')
  const solo = container.querySelector('section[aria-label="솔플 공격 지표"]')
  expect([...party!.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '마법 크리티컬125.5%/ 100%',
    '최종 쿨타임 감소율15%/ 70%',
    '공격 속도111%/ 200%평상시 126.4%아포 178.8%',
    '캐스팅 속도126.3%/ 300%평상시 141.7%아포 194.1%',
    '이동 속도108%/ 300%평상시 123.4%아포 175.8%'
  ])
  expect([...solo!.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '마법 크리티컬130.5%/ 100%',
    '최종 쿨타임 감소율32%/ 70%',
    '공격 속도111%/ 200%평상시 125.2%아포 147.3%',
    '캐스팅 속도119.3%/ 300%평상시 133.5%아포 155.6%',
    '이동 속도108%/ 300%평상시 122.2%아포 144.3%'
  ])
  expect(solo?.textContent).toContain('평상시 +14.2%p')
  expect(solo?.textContent).toContain('아포 추가 +22.1%p')
  expect(solo?.textContent).not.toContain('+52.4%p')
  expect(container.querySelector('input')).toBeNull()
})

it('버퍼 스킬을 읽지 못하면 솔플에 파티 속도나 쿨타임을 대신 쓰지 않는다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({ ...detail, skillStyle: null })
  const solo = container.querySelector('section[aria-label="솔플 공격 지표"]')
  expect(solo?.textContent).toContain('공격 속도111%')
  expect(solo?.textContent).toContain('최종 쿨타임 감소율—')
  expect(solo?.textContent).not.toContain('15.4%p')
  expect(solo?.textContent).not.toContain('52.4%p')
})

const balmungExplain = [
  '[용을 베는 자]',
  '스킬 퀵슬롯의 빈 슬롯이 3개 이상일 때 검은 용의 힘 발동',
  '- 슈퍼아머 적용',
  '- 물리/마법 피해 감소 +10%',
  '- 모든 속도 +20%'
].join('\n')

function balmungDetail(itemExplainDetail = balmungExplain, itemExplain = '') {
  return characterDetailViewSchema.parse({
    ...characterDetailResponse('dealer'),
    equipment: {
      equipment: [
        {
          slotId: 'WEAPON',
          itemId: 'weapon',
          itemName: '검은 질병의 멸룡검 발뭉',
          itemTypeDetail: '광검',
          itemDetail: { data: { itemExplainDetail, itemExplain } }
        }
      ]
    },
    skillStyle: {
      style: { passive: [{ skillId: 'bb34e8854a93fd250347a1c64119f7ab', level: 10 }] }
    },
    status: {
      status: [
        { name: '공격 속도', value: 125.5 },
        { name: '캐스팅 속도', value: 126.5 },
        { name: '이동 속도', value: 115 }
      ]
    }
  })
}

it('발뭉 속도는 버튼 없이 항상 적용하고 PC방 버닝과 해방의 계약은 제외한다', async () => {
  const detail = balmungDetail()
  await render(detail)

  expect(container.textContent).not.toContain('PC방')
  expect(container.textContent).not.toContain('해방의 계약')
  expect(container.querySelector('button, [role="checkbox"]')).toBeNull()
  expect(container.textContent).not.toContain('퀵슬롯')
  expect(container.textContent).toContain('던전 예상')
  expect([...container.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '공격 속도145.5%/ 200%평상시 160.9%아포 213.3%',
    '캐스팅 속도146.5%/ 300%평상시 161.9%아포 214.3%',
    '이동 속도135%/ 300%평상시 150.4%아포 202.8%'
  ])
  expect(container.querySelector<HTMLElement>('li .bg-chart-base')?.style.width).toBe('72.75%')
})

it.each([
  [6, 10, '135.5%'],
  [4, 15, '140.5%'],
  [3, 20, '145.5%'],
  [2, 7.5, '133%']
] as const)(
  '동일한 장비라도 설명의 빈 퀵슬롯 %i개 조건과 속도 증가량을 읽는다',
  async (slots, amount, speed) => {
    const explain = `스킬 퀵슬롯의 빈 슬롯이 ${slots}개 이상일 때 검은 용의 힘 발동\r\n- 모든 속도 +${amount}%`
    await render(balmungDetail(' ', explain))
    expect(container.textContent).toContain(`공격 속도${speed}`)
  }
)

it.each([
  '',
  '모든 속도 +10%',
  '스킬 퀵슬롯의 빈 슬롯이 3개 이상일 때 검은 용의 힘 발동\n[다른 옵션]\n모든 속도 +20%'
])(
  '발뭉의 퀵슬롯 조건에 연결되는 속도 옵션이 없으면 마을 속도를 유지한다 (%s)',
  async (explain) => {
    const detail = balmungDetail(explain)
    detail.equipment.equipment[0].itemId = '4f7c8199cd7a85492e985ebb5daa2da8'
    await render(detail)
    expect(container.querySelector('[aria-label="던전 속도 조건"]')).toBeNull()
    expect(container.textContent).toContain('공격 속도125.5%')
  }
)

it('마을 속도에 포함된 서약 선택지와 서약 합계를 다시 더하지 않는다', async () => {
  const detail = balmungDetail()
  const status = ['공격속도', '캐스트속도', '이동속도'].map((key) => ({ key, value: '4%' }))
  const options = ['이어진 걸음', '영원의 궤적', '만물의 흐름'].map((optionName) => ({
    optionName,
    status
  }))

  const total = status.map(({ key }) => ({ key, value: '12%' }))

  await render(
    characterDetailViewSchema.parse({
      ...detail,
      oath: { info: { oathUpgrade: { status: total, options } } }
    })
  )

  expect(container.textContent).toContain('공격 속도145.5%')
  expect(container.textContent).toContain('캐스팅 속도146.5%')
  expect(container.textContent).toContain('이동 속도135%')
})

it('착용 장비별 던전 속도만 합산하고 기본 속도와 중복 설명은 더하지 않는다', async () => {
  const detail = balmungDetail()
  const [weapon] = detail.equipment.equipment
  const explain = '[가속] [장비 발동 옵션]\n모든 속도 +5%\n\n[다른 옵션]\n모든 속도 +30%'

  await render(
    characterDetailViewSchema.parse({
      ...detail,
      equipment: {
        equipment: [
          {
            ...weapon,
            itemDetail: { data: { itemExplainDetail: balmungExplain, itemExplain: balmungExplain } }
          },
          {
            slotId: 'SHOES',
            itemId: 'shoes',
            itemName: '신발',
            itemDetail: { data: { itemExplainDetail: explain, itemExplain: explain } }
          },
          {
            slotId: 'RING',
            itemId: 'ring',
            itemName: '반지',
            itemDetail: { data: { itemExplain: '공격속도 +10%\n던전 입장 시 이동 속도 +2.5%' } }
          }
        ]
      }
    })
  )

  expect(container.textContent).toContain('공격 속도150.5%')
  expect(container.textContent).toContain('캐스팅 속도151.5%')
  expect(container.textContent).toContain('이동 속도142.5%')

  expect(container.querySelector('button')).toBeNull()
})

it('속도 막대는 상한에서 잘라도 평상시와 아포 수치는 누적값을 유지한다', async () => {
  const detail = characterDetailFixture('dealer')
  detail.status.status = [{ name: '공격 속도', value: 190 }]
  await render(detail)

  const widths = [...container.querySelectorAll<HTMLElement>('li [aria-hidden="true"] > span')].map(
    (segment) => segment.style.width
  )

  expect(widths).toEqual(['95%', '5%', '0%'])
  expect(container.textContent).toContain('평상시 205.4%아포 257.8%')
})

it('컨버전은 물리와 마법 수치를 같은 순서로 묶고 크리티컬은 각각 던전 값을 확인한다', async () => {
  const detail = characterDetailFixture('dealer')
  detail.character.jobId = '3909d0b188e9c95311399f776e331da5'
  detail.character.jobGrowId = '6d459bc74ba73ee4fe5cdc4655400193'
  detail.statusAnalysis = { dungeonCrit: { physical: null, magical: 102.5 }, efficiency: null }
  await render(detail)

  expect(rows('핵심 능력치').slice(0, 2)).toEqual([
    ['힘 / 지능', '5,451 / 4,505'],
    ['물리 / 마법 공격', '3,318 / 2,698']
  ])
  expect(container.textContent).toContain('물리 크리티컬89.5%/ 100%마법 크리티컬102.5%/ 100%')
})

it('칠흑의 정화 세트를 착용하면 최종 쿨타임 감소율 아래에 정화와 타락 수치를 함께 표시한다', async () => {
  const body = characterDetailResponse('dealer')
  const status = [
    { name: '쿨타임 감소', value: 30.7 },
    { name: '쿨타임 회복속도', value: 0 },
    { name: '최종 쿨타임 감소율', value: 30.7 }
  ]
  const setItemInfo = [
    {
      setItemId: '11f7d203a05ea6f13300c0facb39f11e',
      setItemName: '칠흑의 정화 : 균형 세트',
      setItemRarityName: '태초',
      active: {
        setPoint: { current: 2695, min: 2550, max: 2550 },
        status: [],
        explainDetail:
          '[정화]\n- 스킬 쿨타임 30% 감소(각성기 제외)\n\n[타락]\n- 스킬 쿨타임 55% 감소(각성기 제외)'
      }
    }
  ]

  await render(
    characterDetailViewSchema.parse({
      ...body,
      status: { status },
      equipment: { ...body.equipment, setItemInfo }
    })
  )

  const cooldownRow = container.querySelector('li')
  expect(cooldownRow?.textContent).toBe(
    '최종 쿨타임 감소율30.7%/ 70%각성기 제외정화 51.5%타락 68.8%'
  )
  expect(cooldownRow?.querySelector('.bg-chart-base')).not.toBeNull()
  expect(cooldownRow?.querySelector('.bg-chart-1')).not.toBeNull()
  expect(cooldownRow?.querySelector('.bg-chart-4')).not.toBeNull()
})

it('버퍼는 70%를 넘는 파티와 솔플 쿨타임 감소율도 표시하고 막대만 제한한다', async () => {
  const detail = characterDetailFixture('buffer')
  detail.status.status = [
    { name: '쿨타임 감소', value: 62 },
    { name: '쿨타임 회복속도', value: 100 },
    { name: '최종 쿨타임 감소율', value: 70 }
  ]
  await render(detail)
  for (const [title, expected] of [
    ['속도, 쿨타임', '81%/ 70%'],
    ['솔플 공격 지표', '84.8%/ 70%']
  ]) {
    const rows = container.querySelectorAll(`section[aria-label="${title}"] li`)
    const row = [...rows].find((item) => item.textContent?.startsWith('최종 쿨타임 감소율'))
    expect(row?.textContent).toContain(expected)
    expect(row?.querySelector<HTMLElement>('[aria-hidden="true"] > span')?.style.width).toBe('100%')
  }
})
