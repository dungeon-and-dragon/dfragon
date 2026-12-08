// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillRatesFixture } from '#pages/character-simulator/api/skill-rates.fixture'
import type { SkillRateRow } from '#pages/character-simulator/api/useSkillRatesSimulation'
import { SkillRateReceipt } from './SkillRateReceipt'

const LINES = 'header, dl > div, section > div, footer > div'
const COOLDOWN_RESULT_LINE = /^(퍼쿨|최종 쿨타임)/
const icon = { sprite: '/sprite.png', x: 0, y: 0 }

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

function fixtureRow(name: string): SkillRateRow {
  const row = skillRatesFixture.rows.find((candidate) => candidate.name === name)

  if (row === undefined) {
    throw new Error(`fixture에 ${name} 행이 없습니다.`)
  }

  return row
}

async function receiptLines(row: SkillRateRow): Promise<string[]> {
  const { breakdown } = row

  if (breakdown == null) {
    throw new Error(`${row.name} 행에 계산 내역이 없습니다.`)
  }

  await act(async () =>
    root.render(<SkillRateReceipt row={row} icon={icon} breakdown={breakdown} />)
  )

  return [...container.querySelectorAll(LINES)].map((line) =>
    [...line.childNodes].map((node) => node.textContent).join(' ')
  )
}

it('배율을 곱한 중간 계수와 줄어든 쿨타임을 차례로 적고, 최종 쿨타임에는 전체 감소율을 적는다', async () => {
  expect(await receiptLines(fixtureRow('세례의 불길'))).toEqual([
    '세례의 불길 Lv 5',
    '퍼쿨 22,333',
    '최종 계수 268,000%',
    '최종 쿨타임 12.0초 (40%)',
    '스킬 레벨 3 + (추가 2)',
    '계수',
    '타격 1 40,000% ×1 40,000%',
    '타격 2 10,000% ×6 60,000%',
    '스킬 공격력 Lv 5 100,000%',
    '스킬 강화 ×1.60 160,000%',
    '합성 융합석 ×1.25 200,000%',
    '합성 패시브 1 ×1.34 268,000%',
    '최종 계수 268,000%',
    '쿨타임',
    '기본 쿨타임 20.000초',
    '정보창 쿨타임 감소 -25.0% 15.000초',
    '합성 무기 마스터리 -20.0% 12.000초',
    '최종 쿨타임 -40.0% 12.000초',
    '268,000 ÷ 12.000'
  ])
})

it('쿨타임이 없는 스킬은 계수까지만 적는다', async () => {
  const lines = await receiptLines(fixtureRow('참수'))

  expect(lines.at(-1)).toBe('최종 계수 412,000%')
  expect(lines.filter((line) => COOLDOWN_RESULT_LINE.test(line))).toEqual([])
})

it('패시브 배율은 받은 순서와 관계없이 스킬과 장비 배율 뒤에 곱한다', async () => {
  const multipliers = [
    { kind: 'passive' as const, name: '합성 패시브', rate: 2 },
    { kind: 'equipment' as const, name: '합성 장비', rate: 1.5 }
  ]
  const breakdown = { attacks: [{ coefficient: 1_000, hits: 1 }], multipliers, cooldown: null }
  const row = { ...fixtureRow('참수'), coefficient: 3_000, breakdown }
  const lines = await receiptLines(row)

  expect(lines.slice(-3)).toEqual([
    '합성 장비 ×1.50 1,500%',
    '합성 패시브 ×2.00 3,000%',
    '최종 계수 3,000%'
  ])
})

it('기준 시간으로 나누는 스킬은 그 이름을 적고, 1초보다 짧으면 1초로 나눈 식을 적는다', async () => {
  const cooldown = { baseName: '기준 시간', base: 0.5, steps: [], seconds: 0.5, divisor: 1 }
  const attacks = [{ coefficient: 1_000, hits: 1 }]
  const breakdown = { attacks, multipliers: [], cooldown }
  const row = { ...fixtureRow('세례의 불길'), coefficient: 1_000, perCooldown: 1_000, breakdown }
  const lines = await receiptLines(row)

  expect(lines).toContain('기준 시간 0.500초')
  expect(lines).toContain('최종 쿨타임 0.5초')
  expect(lines.at(-1)).toBe('1,000 ÷ 1 (최소 쿨타임)')
})

it('시전과 무관하게 반복되는 공격은 자기 주기로, 나머지는 줄어든 쿨타임으로 나눈 식을 따로 적는다', async () => {
  const steps = [{ name: '정보창 쿨타임 감소', change: -0.5, seconds: 5 }]
  const cooldown = { baseName: '기본 쿨타임', base: 10, steps, seconds: 5, divisor: 5 }
  const attacks = [
    { coefficient: 1_000, hits: 2, repeatSeconds: 10 },
    { coefficient: 3_000, hits: 1, repeatSeconds: 10 },
    { coefficient: 4_000, hits: 1 }
  ]
  const multipliers = [{ kind: 'skill' as const, name: '스킬 강화', rate: 2 }]
  const breakdown = { attacks, multipliers, cooldown }
  const row = { ...fixtureRow('세례의 불길'), coefficient: 18_000, perCooldown: 2_600, breakdown }
  const lines = await receiptLines(row)

  expect(lines.slice(-2)).toEqual(['10,000 ÷ 10.000', '+ 8,000 ÷ 5.000'])
})

it('반복되는 공격의 주기가 줄어든 쿨타임과 같으면 식을 한 줄로 적는다', async () => {
  const cooldown = { baseName: '기본 쿨타임', base: 10, steps: [], seconds: 10, divisor: 10 }
  const attacks = [
    { coefficient: 5_000, hits: 1, repeatSeconds: 10 },
    { coefficient: 4_000, hits: 1 }
  ]
  const breakdown = { attacks, multipliers: [], cooldown }
  const row = { ...fixtureRow('세례의 불길'), coefficient: 9_000, perCooldown: 900, breakdown }
  const lines = await receiptLines(row)

  expect(lines.slice(-2)).toEqual(['최종 쿨타임 10.000초', '9,000 ÷ 10.000'])
})

it('쿨타임이 늘어난 스킬은 늘어난 비율에 +를 붙인다', async () => {
  const steps = [{ name: '합성 장비', change: 0.1, seconds: 11 }]
  const cooldown = { baseName: '기본 쿨타임', base: 10, steps, seconds: 11, divisor: 11 }
  const breakdown = { attacks: [{ coefficient: 1_100, hits: 1 }], multipliers: [], cooldown }
  const row = { ...fixtureRow('세례의 불길'), coefficient: 1_100, perCooldown: 100, breakdown }

  expect(await receiptLines(row)).toContain('최종 쿨타임 11.0초 (+10%)')
})

it('쿨타임 변화가 반올림해 0%이면 +를 붙이지 않는다', async () => {
  const steps = [{ name: '합성 장비', change: 0.001, seconds: 10.01 }]
  const cooldown = { baseName: '기본 쿨타임', base: 10, steps, seconds: 10.01, divisor: 10.01 }
  const breakdown = { attacks: [{ coefficient: 1_001, hits: 1 }], multipliers: [], cooldown }
  const row = { ...fixtureRow('세례의 불길'), coefficient: 1_001, perCooldown: 100, breakdown }

  expect(await receiptLines(row)).toContain('최종 쿨타임 10.0초 (0%)')
})

it('줄어든 비율의 0.5%는 올려 적는다', async () => {
  const steps = [{ name: '합성 장비', change: -0.125, seconds: 17.5 }]
  const cooldown = { baseName: '기본 쿨타임', base: 20, steps, seconds: 17.5, divisor: 17.5 }
  const breakdown = { attacks: [{ coefficient: 1_750, hits: 1 }], multipliers: [], cooldown }
  const row = { ...fixtureRow('세례의 불길'), coefficient: 1_750, perCooldown: 100, breakdown }

  expect(await receiptLines(row)).toContain('최종 쿨타임 17.5초 (13%)')
})
