import { MALE_CRUSADER_JOB } from '@dfragon/lib'
import { expect, it } from 'vitest'
import { characterDetailFixture } from '#entities/character/api/character-detail.fixture'
import { characterDetailViewSchema } from '#entities/character/model/character-detail-view'
import { toStatusLayout } from './status-layout'

function enchant(
  slotId: string,
  amount: number,
  passive = 0,
  extra: Record<string, number | string> = {}
) {
  const status = Object.entries({
    힘: amount,
    지능: amount,
    체력: amount,
    정신력: amount,
    ...extra
  }).map(([name, value]) => ({ name, value }))

  const reinforceSkill = passive
    ? [
        { skills: [{ name: '센세이션', value: passive }] },
        { skills: [{ name: '수호의 은총', value: passive }] }
      ]
    : []

  return { slotId, itemId: slotId, enchant: { status, reinforceSkill } }
}

const crit = { '물리 크리티컬 히트': '7%', '마법 크리티컬 히트': '7.0%' }
const endgame = [
  enchant('WEAPON', 110, 0, { 캐스트속도: '7%' }),
  enchant('SHOULDER', 120, 3),
  enchant('WAIST', 120, 3, crit),
  enchant('SHOES', 170),
  enchant('SUPPORT', 200)
]

function withEnchants(items: unknown[]) {
  const detail = characterDetailFixture('buffer')

  return characterDetailViewSchema.parse({
    ...detail,
    equipment: { equipment: items },
    statusAnalysis: { dungeonCrit: { physical: 91, magical: 93 }, efficiency: null }
  })
}

it('버퍼의 다섯 부위 마법부여를 교체해 솔플 던전 크리티컬과 캐스팅만 보정한다', () => {
  const detail = withEnchants(endgame)
  const layout = toStatusLayout(detail)
  expect(layout.crits[0].value).toBe(93)
  expect(layout.speeds.map((item) => item.value)).toEqual([111, 126.3, 108])
  expect(layout.solo?.crits[0]).toMatchObject({ label: '마법 크리티컬', value: 100 })
  expect(layout.solo?.speeds.map((item) => item.value)).toEqual([111, 119.3, 108])
  expect(layout.solo?.hasSpeedBonus).toBe(true)
  expect(layout.hasSpeedBonus).toBe(false)

  detail.character.jobId = '944b9aab492c15a8474f96947ceeb9e4'
  detail.character.jobGrowId = '92da05ec93fb43406e193ffb9a2a629b'
  expect(toStatusLayout(detail).solo?.crits[0]).toMatchObject({ label: '물리 크리티컬', value: 98 })
})

it.each([
  ['어깨 중간 단계', enchant('SHOULDER', 105, 3), 5],
  ['벨트 일반 크리티컬 교체', enchant('WAIST', 120, 3, crit), -4],
  ['벨트 스킬 없는 단계', enchant('WAIST', 95, 0, crit), -2],
  ['벨트의 각성 패시브', enchant('WAIST', 100, 2, crit), 0],
  ['신발 이동속도 유지', enchant('SHOES', 100, 0, { 이동속도: '12%' }), 7],
  ['같은 신발 옵션에 다른 결과', enchant('SHOES', 100, 1), 0],
  ['같은 어깨 옵션에 다른 결과', enchant('SHOULDER', 90), 0],
  ['같은 보조장비 옵션에 다른 결과', enchant('SUPPORT', 55), 0],
  ['보조장비 패시브 3', enchant('SUPPORT', 100, 3), 3],
  ['보조장비 패시브 없음', enchant('SUPPORT', 100), 0],
  ['같은 수치의 다른 부위', enchant('EARRING', 200), 0],
  ['무관한 옵션 추가', enchant('SHOULDER', 120, 3, { 공격속도: '2%' }), 0]
] as const)('%s 조건은 다른 부위의 보정에 영향을 주지 않는다', (_, item, change) => {
  const detail = withEnchants([item, enchant('WEAPON', 105, 0, { 캐스트속도: '6.0%' })])
  const layout = toStatusLayout(detail)
  expect(layout.solo?.crits[0].value).toBe(93 + change)
  expect(layout.solo?.speeds.map((row) => row.value)).toEqual([111, 120.3, 108])
})

it('캐스팅 속도는 장비의 던전 효과와 솔플 마법부여 차이만 한 번씩 합산한다', () => {
  const enchanted = enchant('WEAPON', 100, 0, { 캐스트속도: '5%' })
  const weapon = {
    ...enchanted,
    itemDetail: { data: { itemExplainDetail: '던전 입장 시 모든 속도 +20%' } }
  }

  const detail = withEnchants([weapon, enchant('WEAPON', 110, 0, { 캐스트속도: '7%' })])
  const layout = toStatusLayout(detail)
  expect(layout.speeds.map((row) => row.value)).toEqual([131, 146.3, 128])
  expect(layout.solo?.speeds.map((row) => row.value)).toEqual([131, 141.3, 128])
})

it('마법 크리티컬 전용 마법부여는 물리 크리티컬을 바꾸지 않는다', () => {
  const item = {
    slotId: 'SHOULDER',
    itemId: 'shoulder',
    enchant: { status: [{ name: '지능', value: 100 }] }
  }

  const detail = withEnchants([item])
  expect(toStatusLayout(detail).solo?.crits[0].value).toBe(100)
  detail.character.jobId = '944b9aab492c15a8474f96947ceeb9e4'
  detail.character.jobGrowId = '92da05ec93fb43406e193ffb9a2a629b'
  expect(toStatusLayout(detail).solo?.crits[0].value).toBe(91)
})

it('배틀 크루는 장착 장비에 버퍼용 마법부여가 있어도 솔플 보정을 받지 않는다', () => {
  const detail = withEnchants(endgame)
  Object.assign(detail.character, MALE_CRUSADER_JOB)
  detail.card = { role: 'dealer', score: null }
  const layout = toStatusLayout(detail)
  expect(layout.solo).toBeNull()
  expect(layout.crits[0].value).toBe(93)
  expect(layout.speeds[1].value).toBe(126.3)
})
