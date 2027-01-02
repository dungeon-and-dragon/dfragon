import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MALE_CRUSADER_JOB } from '@dfragon/lib'
import type { CharacterPayloads } from '../src/domain/character-detail/index.js'
import { type ScoreEngineInput, toScoreEngineInput } from '../src/domain/score/index.js'
import { createScoreEngine } from '../src/infrastructure/score/engine.js'
import { REAL_SCORE_LIBRARY_PATH } from './score-fixtures.js'

function inquisitorInput() {
  const url = new URL('../../test/fixtures/character-card-dealer.json', import.meta.url)
  const { sections } = JSON.parse(readFileSync(url, 'utf8')) as { sections: CharacterPayloads }

  return toScoreEngineInput(sections, new Map())
}

test('실제 엔진은 이단심판관의 던전 크리티컬과 솔플, 파티 효율을 함께 계산한다', {
  skip: REAL_SCORE_LIBRARY_PATH === null && '점수 엔진 라이브러리가 없음'
}, async (t) => {
  const engine = createScoreEngine({ path: REAL_SCORE_LIBRARY_PATH, report: assert.fail })
  t.after(() => engine.close())
  const input = inquisitorInput()
  const result = await engine.calculate(
    { ...input, statusAnalysis: true },
    'equipment',
    AbortSignal.timeout(30000)
  )
  const analysis = result?.statusAnalysis
  assert.deepEqual(analysis?.dungeonCrit, { physical: 105.5, magical: 67.5 })
  const efficiency = analysis?.efficiency
  assert.ok(efficiency?.role === 'dealer')
  assert.equal(efficiency.dungeonElement, 436)
  assert.equal(efficiency.mainStatGain.solo.toFixed(6), '1.661487')
  assert.equal(efficiency.mainStatGain.party.toFixed(6), '0.083129')
  assert.equal(efficiency.attackGain.solo.toFixed(6), '3.580380')
  assert.equal(efficiency.attackGain.party.toFixed(6), '0.294048')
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

test('실제 엔진은 남성 크루세이더의 체력과 정신력 중 주 스탯만 100 올린 버프 점수 차이를 돌려준다', {
  skip: REAL_SCORE_LIBRARY_PATH === null && '점수 엔진 라이브러리가 없음'
}, async (t) => {
  const engine = createScoreEngine({ path: REAL_SCORE_LIBRARY_PATH, report: assert.fail })
  t.after(() => engine.close())
  const signal = AbortSignal.timeout(30000)

  for (const [vitality, spirit, mainStat] of [
    [7500, 7000, '체력'],
    [7000, 7500, '정신력'],
    [7500, 7500, '정신력']
  ] as const) {
    const input = crusaderInput(vitality, spirit)
    const current = await engine.calculate({ ...input, statusAnalysis: true }, 'buff', signal)
    const efficiency = current?.statusAnalysis?.efficiency
    assert.ok(efficiency?.role === 'buffer')
    assert.equal(efficiency.mainStat, mainStat)
    const increased =
      mainStat === '체력' ? crusaderInput(7600, spirit) : crusaderInput(vitality, 7600)
    const changed = await engine.calculate(increased, 'buff', signal)
    assert.ok(current?.score != null && changed?.score != null)
    assert.equal(efficiency.buffScoreDelta, changed.score - current.score)

    if (mainStat === '체력') {
      assert.equal(current.score, 9265)
      assert.equal(changed.score, 9406)
      assert.equal(efficiency.buffScoreGain.toFixed(6), '1.521856')
    }
  }
})
