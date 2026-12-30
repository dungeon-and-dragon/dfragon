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
  const parsed = characterDetailViewSchema.parse(detail)
  await act(async () => root.render(<StatusTab detail={parsed} />))
}

function rows(section: string) {
  return [
    ...container.querySelectorAll(
      `dl[aria-label="${section}"] > div, section[aria-label="${section}"] dl > div`
    )
  ].map((row) => [row.querySelector('dt')?.textContent, row.querySelector('dd')?.textContent])
}

it('물리 퍼센트 딜러는 기본 스텟과 상세 스텟을 표시하고 미사용 스탯 50개와 버프를 숨긴다', async () => {
  const detail = characterDetailFixture('dealer')
  await render(detail)

  expect(detail.status.status).toHaveLength(79)
  expect(rows('핵심 능력치')).toEqual([
    ['힘', '5,451'],
    ['물리 공격', '3,318'],
    ['화, 명속성 강화', '306']
  ])
  expect([...container.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
    '기본 스텟',
    '상세 스텟'
  ])
  expect(rows('상세 스텟')).toEqual([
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

it('분석이 없는 응답은 마을 수치만 표시하고 속도와 효율 예상치를 숨긴다', async () => {
  await render(characterDetailFixture('dealer'))

  expect(container.querySelector('input')).toBeNull()
  expect(container.textContent).not.toContain('100 증가하면')
  expect(container.textContent).not.toContain('마을')
  expect(container.textContent).not.toContain('평상시')
  expect(container.textContent).not.toContain('아포 추가')
  expect([...container.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '물리 크리티컬89.5%/ 100%',
    '최종 쿨타임 감소율46.1%/ 70%',
    '공격 속도122%/ 200%',
    '캐스팅 속도105.5%/ 300%',
    '이동 속도137%/ 300%'
  ])
  expect(container.querySelector('li .bg-chart-3, li .bg-chart-4')).toBeNull()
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

it('딜러의 솔플, 파티 효율과 증가량에 해당하는 속성 강화 상승률을 표시한다', async () => {
  const elementGains = Array<number>(1000).fill(0)
  elementGains[1] = 0.15
  elementGains[10] = 1.494
  elementGains[25] = 3.735
  elementGains[999] = 147.126
  const detail = characterDetailFixture('dealer')
  await render({
    ...detail,
    statusAnalysis: {
      dungeonCrit: null,
      element: { names: ['수'], value: 318 },
      efficiency: {
        role: 'dealer',
        mainStat: '힘',
        dungeonElement: 436,
        elementGains,
        mainStatGain: { solo: 1.56, party: 0.083 },
        attackGain: { solo: 2.93, party: 0.289 }
      }
    }
  })

  const [main, attack, element] = container.querySelectorAll('dl[aria-label="핵심 능력치"] > div')

  expect(main.textContent).toBe('힘5,451힘이 100 증가하면솔플+1.56%파티+0.083%')
  expect(attack.textContent).toBe('물리 공격3,318물리 공격력이 100 증가하면솔플+2.93%파티+0.29%')
  expect(element.querySelector('dd')?.textContent).toBe('436')
  expect(element.textContent).toContain('수속성 강화마을 속성 강화 318')
  const input = container.querySelector<HTMLInputElement>('input[aria-label="속성 강화 증가량"]')
  expect(input?.value).toBe('10')
  expect(element.textContent).toContain('+1.49%')

  for (const [delta, gain] of [
    ['25', '+3.74%'],
    ['', '+0.000%'],
    ['1', '+0.15%'],
    ['999', '+147.13%'],
    ['1000', '—']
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
    const elementDamage = dungeonElement == null ? null : 222.8
    const elementGains = dungeonElement == null ? null : Array<number>(21).fill(2.79)

    detail.statusAnalysis = {
      dungeonCrit: null,
      efficiency: {
        role: 'dealer',
        mainStat: '힘',
        dungeonElement,
        elementDamage,
        elementGains,
        mainStatGain: null,
        attackGain: null
      }
    }
    await render(detail)

    expect(rows('상세 스텟')).toEqual([['암속성 피해', damage]])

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
      efficiency: { role: 'buffer', mainStat: '정신력', buffScoreGain: 1.5, buffScoreDelta: 1534 }
    }
  })

  expect(rows('핵심 능력치').map(([name]) => name)).toEqual(['체력', '정신력'])
  expect(container.textContent).toContain(
    '체력5,767정신력7,692정신력이 100 증가하면버프점수 +1,534'
  )
  expect(container.querySelectorAll('.text-score-buffer')).toHaveLength(1)
  expect(container.querySelector('input')).toBeNull()
  expect(container.textContent).not.toContain('파티')
})

const OBSOLETE_PARTY_LABELS = /마을|던전 예상|평상시|아포 추가/
const UNEXPECTED_SOLO_LABELS = /마을|던전 예상|평상시|버퍼 있음|아포|본인 습득 레벨 기준/
const PARTY_BUFF_LABELS = /평상시|버퍼 있음|아포/

const museCombat = {
  crit: { physical: null, magical: 125.5 },
  cooldown: { value: 15, reduction: 15, recovery: 0, purify: null, corrupt: null },
  speeds: {
    attack: { value: 111, normal: 126.4, awakening: 178.8 },
    casting: { value: 126.3, normal: 141.7, awakening: 194.1 },
    move: { value: 108, normal: 123.4, awakening: 175.8 }
  }
}

const museSolo = {
  crit: { physical: null, magical: 130.5 },
  cooldown: { value: 32, reduction: 32, recovery: 0, purify: null, corrupt: null },
  speeds: {
    attack: { value: 126.4, normal: null, awakening: null },
    casting: { value: 134.7, normal: null, awakening: null },
    move: { value: 123.4, normal: null, awakening: null }
  }
}

it('뮤즈는 파티와 솔플의 전투 항목을 나란히 표시하고 버프점수 증가량이 없으면 생략한다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({
    ...detail,
    statusAnalysis: {
      dungeonCrit: null,
      combat: museCombat,
      solo: museSolo,
      efficiency: { role: 'buffer', mainStat: '정신력', buffScoreGain: 1.5 }
    }
  })

  expect(rows('핵심 능력치')).toEqual([['정신력', '7,692']])
  expect(container.textContent).not.toContain('버프력')
  expect(container.textContent).not.toContain('버프점수')
  expect(container.querySelector('section[aria-label="상세 스텟"]')).toBeNull()
  expect(container.textContent).not.toContain('독립 공격')
  expect(container.textContent).not.toContain('최종 데미지 증가')
  const party = container.querySelector('section[aria-label="기본 스텟"]')
  const solo = container.querySelector('section[aria-label="솔플 기준"]')
  expect([...party!.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '마법 크리티컬125.5%/ 100%',
    '최종 쿨타임 감소율15%/ 70%',
    '공격 속도126.4%178.8%111%/ 200%',
    '캐스팅 속도141.7%194.1%126.3%/ 300%',
    '이동 속도123.4%175.8%108%/ 300%'
  ])
  expect([...solo!.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '마법 크리티컬130.5%/ 100%',
    '최종 쿨타임 감소율32%/ 70%',
    '공격 속도126.4%/ 200%',
    '캐스팅 속도134.7%/ 300%',
    '이동 속도123.4%/ 300%'
  ])
  expect(party?.textContent).not.toMatch(OBSOLETE_PARTY_LABELS)
  expect(solo?.textContent).not.toMatch(UNEXPECTED_SOLO_LABELS)
  expect(solo?.querySelectorAll('li .bg-chart-base')).toHaveLength(3)
  expect(solo?.querySelector('li .bg-chart-3, li .bg-chart-4')).toBeNull()
  expect(container.querySelector('input')).toBeNull()
})

it('솔플 쿨타임이 없으면 속도는 그대로 표시하고 쿨타임은 비운다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({
    ...detail,
    skillStyle: null,
    statusAnalysis: {
      dungeonCrit: null,
      efficiency: null,
      combat: museCombat,
      solo: { ...museSolo, cooldown: null }
    }
  })
  const solo = container.querySelector('section[aria-label="솔플 기준"]')
  expect(solo?.textContent).toContain('공격 속도126.4%')
  expect(solo?.textContent).toContain('최종 쿨타임 감소율—')
  expect(solo?.textContent).not.toMatch(PARTY_BUFF_LABELS)
  expect(solo?.querySelector('button')).toBeNull()
})

it('딜러의 속도는 분석값을 사용하고 조건 선택이나 범례를 표시하지 않는다', async () => {
  const detail = characterDetailViewSchema.parse({
    ...characterDetailResponse('dealer'),
    status: { status: [{ name: '공격 속도', value: 125.5 }] },
    statusAnalysis: {
      combat: {
        crit: null,
        cooldown: null,
        speeds: {
          attack: { value: 145.5, normal: 160.9, awakening: 213.3 },
          casting: { value: 146.5, normal: 161.9, awakening: 214.3 },
          move: { value: 135, normal: 150.4, awakening: 202.8 }
        }
      }
    }
  })
  await render(detail)

  for (const tone of ['bg-chart-base', 'bg-chart-3', 'bg-chart-4']) {
    expect(container.querySelectorAll(`li .${tone}`)).toHaveLength(3)
  }

  expect(container.textContent).not.toContain('PC방')
  expect(container.textContent).not.toContain('해방의 계약')
  expect(container.querySelector('[role="checkbox"]')).toBeNull()
  expect(container.querySelectorAll('button[aria-label^="버퍼 있음 "]')).toHaveLength(3)
  expect(container.querySelectorAll('button[aria-label^="아포 "]')).toHaveLength(3)
  expect(container.textContent).not.toContain('퀵슬롯')
  expect(container.textContent).not.toContain('던전 예상')
  expect([...container.querySelectorAll('li')].map((row) => row.textContent)).toEqual([
    '공격 속도160.9%213.3%145.5%/ 200%',
    '캐스팅 속도161.9%214.3%146.5%/ 300%',
    '이동 속도150.4%202.8%135%/ 300%'
  ])
  expect(container.querySelector<HTMLElement>('li .bg-chart-base')?.style.width).toBe('72.75%')
})

it('파티 속도는 퍼센트만 표시하고 누르거나 마우스를 올리면 조건을 보여준다', async () => {
  const detail = characterDetailFixture('buffer')
  await render({
    ...detail,
    statusAnalysis: { dungeonCrit: null, combat: museCombat, solo: museSolo, efficiency: null }
  })

  const party = container.querySelector('section[aria-label="기본 스텟"]')
  const attack = party!.querySelectorAll('li')[2]
  expect(attack.textContent).toBe('공격 속도126.4%178.8%111%/ 200%')
  for (const label of ['버퍼 있음', '아포']) {
    const trigger = attack.querySelector<HTMLButtonElement>(`button[aria-label^="${label} "]`)
    await act(async () => trigger!.click())
    expect(document.querySelector('[role="dialog"]')?.textContent).toBe(label)
    await act(async () => trigger!.click())
  }

  const normal = attack.querySelector<HTMLButtonElement>('button[aria-label="버퍼 있음 126.4%"]')!
  await act(async () => {
    normal.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
    normal.dispatchEvent(new MouseEvent('mouseenter'))
  })
  expect(document.querySelector('[role="dialog"]')?.textContent).toBe('버퍼 있음')
})

it('속도 막대는 상한에서 잘라도 버퍼 있음과 아포 수치는 누적값을 유지한다', async () => {
  const detail = characterDetailFixture('dealer')
  detail.status.status = []
  detail.statusAnalysis = {
    dungeonCrit: null,
    efficiency: null,
    combat: {
      crit: null,
      cooldown: null,
      speeds: { attack: { value: 190, normal: 205.4, awakening: 257.8 }, casting: null, move: null }
    }
  }
  await render(detail)

  const widths = [...container.querySelectorAll<HTMLElement>('li [aria-hidden="true"] > span')].map(
    (segment) => segment.style.width
  )

  expect(widths).toEqual(['95%', '5%', '0%'])
  expect(container.textContent).toContain('205.4%257.8%')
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
  await render(
    characterDetailViewSchema.parse({
      ...characterDetailResponse('dealer'),
      status: { status: [] },
      statusAnalysis: {
        combat: {
          cooldown: { value: 30.7, reduction: 30.7, recovery: 0, purify: 51.5, corrupt: 68.8 },
          speeds: { attack: null, casting: null, move: null }
        }
      }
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
  const cooldown = { value: 81, reduction: 62, recovery: 100, purify: null, corrupt: null }
  const combat = { crit: null, cooldown, speeds: { attack: null, casting: null, move: null } }
  detail.statusAnalysis = {
    dungeonCrit: null,
    efficiency: null,
    combat,
    solo: { ...combat, cooldown: { ...cooldown, value: 84.8, reduction: 69.6 } }
  }
  await render(detail)
  for (const [title, expected] of [
    ['속도, 쿨타임', '81%/ 70%'],
    ['솔플 기준', '84.8%/ 70%']
  ]) {
    const rows = container.querySelectorAll(`section[aria-label="${title}"] li`)
    const row = [...rows].find((item) => item.textContent?.startsWith('최종 쿨타임 감소율'))
    expect(row?.textContent).toContain(expected)
    expect(row?.querySelector<HTMLElement>('[aria-hidden="true"] > span')?.style.width).toBe('100%')
  }
})
