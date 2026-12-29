import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MALE_CRUSADER_JOB } from '@dfragon/lib'
import type { CharacterPayloads } from '../src/domain/character-detail/index.js'
import {
  increasedBuffInput,
  statusAnalysis,
  type ScoreEngineInput,
  type ScoreEngineResult,
  toScoreEngineInput
} from '../src/domain/score/index.js'
import { createScoreEngine } from '../src/infrastructure/score/engine.js'
import { REAL_SCORE_LIBRARY_PATH } from './score-fixtures.js'

const dealer: ScoreEngineResult = {
  calculator: 'equipment',
  score: 278838,
  skipped: null,
  approximate_score: null,
  approximate_source: null,
  warning: null,
  versions: { package: '0.22.0', rules_rev: 'rev24', bundle_id: 'phase32-rev24' },
  display: { role: 'dealer', switchingLevel: 6, buff30: null, buff50: null, mainStat: '힘' },
  dealerStats: { mainStat: 5054, partyAttack: 34008, dungeonElement: 436 }
}

function inquisitorInput() {
  const url = new URL('../../test/fixtures/character-card-dealer.json', import.meta.url)
  const { sections } = JSON.parse(readFileSync(url, 'utf8')) as { sections: CharacterPayloads }

  return toScoreEngineInput(sections, new Map())
}

test('이단심판관은 마을 89.5%에 광적인 믿음 Lv16의 확률만 한 번 더하고 100%를 넘겨 표시한다', () => {
  const input = inquisitorInput()
  const analysis = statusAnalysis(input, dealer, null)
  assert.deepEqual(analysis?.dungeonCrit, { physical: 105.5, magical: 67.5 })

  const avatar = { ...input, buff_equip_equipment: {}, buff_equip_creature: {} }
  const creature = { ...input, buff_equip_equipment: {}, buff_equip_avatar: {} }

  for (const source of [avatar, creature]) {
    assert.deepEqual(statusAnalysis(source, dealer, null)?.dungeonCrit, {
      physical: 105.5,
      magical: 67.5
    })
  }

  const unregistered = { ...avatar, buff_equip_avatar: {} }
  assert.deepEqual(statusAnalysis(unregistered, dealer, null)?.dungeonCrit, {
    physical: 99.5,
    magical: 67.5
  })
})

test('버프 강화에 증가량이 빠지면 스킬 트리보다 등록 레벨을 우선한다', () => {
  const input = inquisitorInput()
  const skillInfo = { name: '광적인 믿음', option: { level: 16, desc: '', values: [] } }
  const buff = { skill: { buff: { skillInfo } } }
  const incomplete = {
    ...input,
    buff_equip_equipment: buff,
    buff_equip_avatar: {},
    buff_equip_creature: {}
  }

  const analysis = statusAnalysis(incomplete, dealer, null)

  assert.deepEqual(analysis?.dungeonCrit, { physical: 105.5, magical: 67.5 })
})

test('스킬 트리와 버프 강화의 서로 다른 크리티컬 증가 효과를 채널별로 더한다', () => {
  const input = {
    ...inquisitorInput(),
    buff_equip_avatar: {},
    buff_equip_creature: {},
    skill_style: { skill: { style: { active: [{ name: '살의의 파동', level: 10 }] } } },
    buff_equip_equipment: {
      skill: {
        buff: {
          skillInfo: {
            name: '테스트 버프',
            option: {
              desc: '마법 크리티컬 확률 증가량 : {value2}%\n크리티컬 공격력 증가율 : {value1}%',
              values: ['50', '8.2']
            }
          }
        }
      }
    }
  }

  assert.deepEqual(statusAnalysis(input, dealer, null)?.dungeonCrit, {
    physical: 104.5,
    magical: 90.7
  })
})

for (const [name, level, physical, magical] of [
  ['살의의 파동', 1, 100, 78],
  ['데스 바이 리볼버', 1, 99.5, 67.5],
  ['데스 바이 리볼버', 20, 99.5, 67.5],
  ['코어 프렉시스', 11, 89.5, 83],
  ['여행자의 직감', 10, 109.5, 87.5],
  ['큐브 오브 마테리얼리즘', 9, 99, 67.5],
  ['암살자의 마음가짐', 10, 109.4, 87.4],
  ['윌 드라이버', 11, 111, 67.5],
  ['류심 강', 10, 103.5, 67.5],
  ['체이서', 10, 145.2, 123.2],
  ['헤드샷', 10, 89.5, 67.5]
] as const) {
  test(`버프 강화가 없을 때 ${name} Lv${level}의 던전 크리티컬을 계산한다`, () => {
    const input = {
      ...inquisitorInput(),
      buff_equip_equipment: {},
      buff_equip_avatar: {},
      buff_equip_creature: {},
      skill_style: { skill: { style: { active: [{ name, level }] } } }
    }

    assert.deepEqual(statusAnalysis(input, dealer, null)?.dungeonCrit, { physical, magical })
  })
}

test('이단심판관의 던전 최고 속강과 지역 보정, 파티 버프를 반영한 주 스탯, 물리 공격 효율을 계산한다', () => {
  const efficiency = statusAnalysis(inquisitorInput(), dealer, null)?.efficiency
  assert.ok(efficiency?.role === 'dealer')
  assert.equal(efficiency.dungeonElement, 436)
  assert.equal(efficiency.mainStatGain.solo.toFixed(6), '1.661487')
  assert.equal(efficiency.mainStatGain.party.toFixed(6), '0.083129')
  assert.equal(efficiency.attackGain.solo.toFixed(6), '3.580380')
  assert.equal(efficiency.attackGain.party.toFixed(6), '0.294048')
})

test('실제 엔진의 이단심판관 점수에서 효율 계산에 쓰는 중간값을 읽는다', {
  skip: REAL_SCORE_LIBRARY_PATH === null && '점수 엔진 라이브러리가 없음'
}, async (t) => {
  const engine = createScoreEngine({ path: REAL_SCORE_LIBRARY_PATH, report: assert.fail })
  t.after(() => engine.close())
  const result = await engine.calculate(inquisitorInput(), 'equipment', AbortSignal.timeout(30000))
  assert.deepEqual(result?.dealerStats, dealer.dealerStats)
})

function crusaderInput(vitality: number, spirit: number): ScoreEngineInput {
  const characterId = 'a'.repeat(32)

  return {
    status: {
      ...MALE_CRUSADER_JOB,
      jobName: '프리스트(남)',
      jobGrowName: '眞 크루세이더',
      serverId: 'test',
      characterId,
      characterName: '테스트',
      level: 115,
      status: [
        { name: '힘', value: 5000 },
        { name: '지능', value: 5000 },
        { name: '체력', value: vitality },
        { name: '정신력', value: spirit },
        { name: '버프력', value: 300000 },
        { name: '버프력 증폭', value: 15 }
      ]
    },
    equipment: { equipment: [] },
    avatar: { avatar: [] },
    creature: { creature: null },
    oath: {},
    mist_assimilation: {},
    items: {},
    skill_style: {
      skill: {
        style: {
          active: [
            { name: '영광의 축복', requiredLevel: 30, level: 10 },
            { name: '아포칼립스', requiredLevel: 50, level: 15 }
          ],
          passive: []
        }
      }
    },
    buff_equip_equipment: {
      skill: { buff: { skillInfo: { name: '영광의 축복', option: { level: 28 } } } }
    },
    buff_equip_avatar: { skill: { buff: {} } },
    buff_equip_creature: { skill: { buff: {} } }
  }
}

for (const [vitality, spirit, mainStat] of [
  [7500, 7000, '체력'],
  [7000, 7500, '정신력'],
  [7500, 7500, '정신력']
] as const) {
  test(`남성 크루세이더 체력 ${vitality}, 정신력 ${spirit}은 ${mainStat}만 100 올린다`, () => {
    const input = crusaderInput(vitality, spirit)
    const current: ScoreEngineResult = {
      ...dealer,
      calculator: 'buff',
      score: 9265,
      display: { ...dealer.display, role: 'buffer', mainStat }
    }

    const increased = increasedBuffInput(input, current)
    const expected =
      mainStat === '체력' ? crusaderInput(7600, spirit) : crusaderInput(vitality, 7600)

    assert.deepEqual(increased, expected)
    assert.deepEqual(input, crusaderInput(vitality, spirit))
    assert.equal(statusAnalysis(input, current, null)?.efficiency, null)
  })
}

test('남성 크루세이더의 체력 +100 효율은 실제 엔진의 버프 점수 9265에서 9406으로 오른 비율이다', {
  skip: REAL_SCORE_LIBRARY_PATH === null && '점수 엔진 라이브러리가 없음'
}, async (t) => {
  const engine = createScoreEngine({ path: REAL_SCORE_LIBRARY_PATH, report: assert.fail })
  t.after(() => engine.close())
  const input = crusaderInput(7500, 7000)
  const signal = AbortSignal.timeout(30000)
  const current = await engine.calculate(input, 'buff', signal)
  assert.equal(current?.score, 9265)
  const increased = increasedBuffInput(input, current)
  assert.ok(increased)
  const changed = await engine.calculate(increased, 'buff', signal)
  assert.equal(changed?.score, 9406)
  const efficiency = statusAnalysis(input, current, changed)?.efficiency
  assert.ok(efficiency?.role === 'buffer')
  assert.equal(efficiency.mainStat, '체력')
  assert.equal(efficiency.buffScoreGain.toFixed(6), '1.521856')
})
