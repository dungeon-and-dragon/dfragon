// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { skillRatesFixture } from '#pages/character-simulator/api/skill-rates.fixture'
import type { SkillRateRow } from '#pages/character-simulator/api/useSkillRatesSimulation'
import { SkillRateReceipt } from './SkillRateReceipt'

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

  await act(async () => root.render(<SkillRateReceipt row={row} breakdown={breakdown} />))
  const receipt = container.firstElementChild

  return [...(receipt?.children ?? [])]
    .map((line) => [...line.childNodes].map((node) => node.textContent).join(' '))
    .filter((line) => line !== '')
}

it('배율을 곱한 중간 계수와 줄어든 쿨타임을 차례로 적고, 최종 쿨타임에는 전체 감소율을 적는다', async () => {
  expect(await receiptLines(fixtureRow('세례의 불길'))).toEqual([
    '세례의 불길',
    'Lv 5 (찍은 레벨 3 + 추가 2)',
    '계수',
    '타격 1 40,000% ×1 40,000%',
    '타격 2 10,000% ×6 60,000%',
    '스킬 공격력 Lv 5 100,000%',
    '강화, 장비',
    '스킬 강화 ×1.60 160,000%',
    '합성 융합석 ×1.25 200,000%',
    '패시브',
    '합성 패시브 1 ×1.34 268,000%',
    '최종 계수 268,000%',
    '쿨타임',
    '기본 쿨타임 20.000초',
    '정보창 쿨타임 감소 -25.0% 15.000초',
    '합성 무기 마스터리 -20.0% 12.000초',
    '최종 쿨타임 -40.0% 12.000초',
    '268,000 ÷ 12.000',
    '퍼쿨 22,333'
  ])
})

it('쿨타임이 없는 스킬은 계수까지만 적는다', async () => {
  const lines = await receiptLines(fixtureRow('참수'))

  expect(lines.at(-1)).toBe('최종 계수 412,000%')
})

it('기준 시간으로 나누는 스킬은 그 이름을 적고, 1초보다 짧으면 1초로 나눈 식을 적는다', async () => {
  const cooldown = { baseName: '기준 시간', base: 0.5, steps: [], seconds: 0.5, divisor: 1 }
  const attacks = [{ coefficient: 1_000, hits: 1 }]
  const breakdown = { attacks, multipliers: [], cooldown }
  const row = { ...fixtureRow('세례의 불길'), coefficient: 1_000, perCooldown: 1_000, breakdown }
  const lines = await receiptLines(row)

  expect(lines).toContain('기준 시간 0.500초')
  expect(lines.slice(-2)).toEqual(['1,000 ÷ 1 (최소 쿨타임)', '퍼쿨 1,000'])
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

  expect(lines.slice(-3)).toEqual(['10,000 ÷ 10.000', '+ 8,000 ÷ 5.000', '퍼쿨 2,600'])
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

  expect(lines.slice(-2)).toEqual(['9,000 ÷ 10.000', '퍼쿨 900'])
})
