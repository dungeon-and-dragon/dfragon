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
  expect(container.textContent).not.toContain('+100')
  expect(container.textContent).toContain('평상시 +14.2%p')
  expect(container.textContent).toContain('아포 추가 +23.4%p')
  expect([...container.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '물리 크리티컬89.5%/ 100%',
    '최종 쿨타임 감소율46.1%/ 70%',
    '공격 속도122%/ 200%평상시 136.2%아포 159.6%',
    '캐스팅 속도105.5%/ 300%평상시 119.7%아포 143.1%',
    '이동 속도137%/ 300%평상시 151.2%아포 174.6%'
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

  expect(main.textContent).toBe('힘5,451+100솔플+1.56%파티+0.083%')
  expect(attack.textContent).toBe('물리 공격3,318+100솔플+2.93%파티+0.29%')
  expect(element.textContent).toContain('던전 436')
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
  }
)

it('남 크루세이더는 체력과 정신력 중 분석 대상에만 버프점수 증가율을 표시한다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({
    ...detail,
    character: { ...detail.character, ...MALE_CRUSADER_JOB },
    statusAnalysis: {
      dungeonCrit: null,
      efficiency: { role: 'buffer', mainStat: '정신력', buffScoreGain: 0.94 }
    }
  })

  expect(rows('핵심 능력치').map(([name]) => name)).toEqual([
    '체력',
    '정신력',
    '버프력',
    '버프력 증폭'
  ])
  expect(container.textContent).toContain('체력5,767정신력7,692+100 버프점수+0.94%')
  expect(container.querySelectorAll('.text-score-buffer')).toHaveLength(1)
  expect(container.querySelector('input')).toBeNull()
  expect(container.textContent).not.toContain('파티')
})

it('뮤즈는 정신력, 버프력과 증폭을 위에 두고 모든 속성과 독립 공격을 솔플 지표에 표시한다', async () => {
  await render(characterDetailFixture('buffer'))

  expect(rows('핵심 능력치')).toEqual([
    ['정신력', '7,692'],
    ['버프력', '273,839'],
    ['버프력 증폭', '5%']
  ])
  expect(rows('솔플 공격 지표').slice(0, 3)).toEqual([
    ['독립 공격', '2,860'],
    ['모든 속성 강화', '59'],
    ['모든 속성 피해', '31.55%']
  ])
  expect(container.querySelector('li')?.textContent).toBe('마법 크리티컬125.5%/ 100%')
  expect(container.querySelector('input')).toBeNull()
})

it('속도 막대는 상한에서 잘라도 평상시와 아포 수치는 누적값을 유지한다', async () => {
  const detail = characterDetailFixture('dealer')
  detail.status.status = [{ name: '공격 속도', value: 190 }]
  await render(detail)

  const widths = [...container.querySelectorAll<HTMLElement>('li [aria-hidden="true"] > span')].map(
    (segment) => segment.style.width
  )

  expect(widths).toEqual(['95%', '5%', '0%'])
  expect(container.textContent).toContain('평상시 204.2%아포 227.6%')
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
