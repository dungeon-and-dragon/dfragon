import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buffCreatureReplacementInput,
  type ScoreEngineInput,
  type ScoreEngineResult,
  setupWarnings
} from '../src/domain/score/index.js'
import { calculateSetupWarnings } from '../src/application/character-detail/index.js'
import { readEngineInput } from './score-fixtures.js'

const muse = readEngineInput('buffer-muse')
const current: ScoreEngineResult = {
  calculator: 'buff',
  score: 100,
  skipped: null,
  approximate_score: null,
  approximate_source: null,
  warning: null,
  versions: { package: 'test', rules_rev: '1', bundle_id: '1' },
  display: { role: 'buffer', switchingLevel: 30, buff30: 50, buff50: 60 }
}

test('네 주스탯에 대해 증폭 스탯이 다른 부위만 반환한다', () => {
  for (const [expectedStat, actualStat] of [
    ['힘', '지능'],
    ['지능', '체력'],
    ['체력', '정신력'],
    ['정신력', '힘']
  ] as const) {
    const equipment = [
      { slotName: '무기', amplificationName: null, reinforce: 12 },
      { slotName: '칭호' },
      { slotName: '벨트', amplificationName: '알 수 없음' },
      { slotName: '상의', amplificationName: `차원의 ${expectedStat}` },
      { slotName: '하의', amplificationName: `차원의 ${actualStat}` }
    ]
    const result = { ...current, display: { ...current.display, mainStat: expectedStat } }
    assert.deepEqual(setupWarnings({ ...muse, equipment: { equipment } }, result), [
      { kind: 'amplification', slotName: '하의', actualStat, expectedStat }
    ])
  }
})

test('여러 증폭 오류와 길드 경고를 함께 반환하고 주스탯을 몰라도 길드 경고는 남긴다', () => {
  const input = {
    ...muse,
    status: { ...muse.status, buff: [{ name: '무제한 길드능력치' }, { name: '모험단 버프' }] },
    equipment: {
      equipment: [
        { slotName: '상의', amplificationName: '차원의 힘' },
        { slotName: '반지', amplificationName: '차원의 체력' }
      ]
    }
  }
  const result: ScoreEngineResult = {
    ...current,
    display: { ...current.display, mainStat: '지능' }
  }
  assert.deepEqual(setupWarnings(input, result), [
    { kind: 'amplification', slotName: '상의', actualStat: '힘', expectedStat: '지능' },
    { kind: 'amplification', slotName: '반지', actualStat: '체력', expectedStat: '지능' },
    { kind: 'guildBuff' }
  ])
  assert.deepEqual(setupWarnings(input, current), [{ kind: 'guildBuff' }])
  assert.deepEqual(setupWarnings(input, null), [{ kind: 'guildBuff' }])
})

test('길드 미가입자의 빈 목록은 경고하고 기간제 적용 중이거나 버프 목록을 확인할 수 없으면 건너뛴다', () => {
  assert.deepEqual(setupWarnings({ ...muse, status: { buff: [], guildId: null } }, null), [
    { kind: 'guildBuff' }
  ])
  for (const buff of [[{ name: '기간제 길드능력치' }], undefined, null, [{}]]) {
    assert.deepEqual(setupWarnings({ ...muse, status: { buff } }, null), [])
  }
})

const equipped = { itemId: 'equipped', artifact: [{ slotColor: 'RED' }] }
const registered = { itemId: 'registered' }
const skillInfo = { name: '러블리 템포' }
const creatureInput: ScoreEngineInput = {
  ...muse,
  creature: { creature: equipped },
  buff_equip_creature: { skill: { buff: { creature: [registered], skillInfo } } }
}

test('버프 강화 등록만 바꾸고 장착 크리쳐와 아티팩트, 원본 입력을 유지한다', () => {
  const original = structuredClone(creatureInput)
  const changed = buffCreatureReplacementInput(creatureInput, current)
  assert.deepEqual(creatureInput, original)
  assert.deepEqual(changed, {
    ...original,
    buff_equip_creature: { skill: { buff: { creature: [equipped], skillInfo } } }
  })
})

test('딜러, 미등록, 미장착, 동일 크리쳐, 원본 점수 누락은 교체 계산을 생략한다', () => {
  const inputs = [
    { ...creatureInput, status: { jobGrowName: '眞 블레이드' } },
    { ...creatureInput, buff_equip_creature: { skill: { buff: { creature: [] } } } },
    { ...creatureInput, creature: { creature: null } },
    { ...creatureInput, creature: { creature: { ...registered, artifact: [] } } }
  ]
  for (const input of inputs) {
    assert.equal(buffCreatureReplacementInput(input, current), null)
  }
  assert.equal(buffCreatureReplacementInput(creatureInput, null), null)
  assert.equal(buffCreatureReplacementInput(creatureInput, { ...current, score: null }), null)
})

test('같은 엔진에서 정확한 버프 점수가 오를 때만 크리쳐 경고를 표시한다', () => {
  const higher = { ...current, score: 101 }
  assert.deepEqual(setupWarnings(creatureInput, current, higher), [{ kind: 'buffCreature' }])
  const approximate = {
    ...current,
    score: null,
    approximate_score: 110,
    approximate_source: 'fallback',
    warning: '근사값',
    skipped: { kind: 'resolution', message: '판정 불가' }
  }
  for (const result of [
    null,
    current,
    { ...current, score: 99 },
    approximate,
    { ...higher, versions: { ...higher.versions, bundle_id: '2' } }
  ]) {
    assert.deepEqual(setupWarnings(creatureInput, current, result), [])
  }
  assert.deepEqual(setupWarnings(creatureInput, approximate, higher), [])
})

test('버퍼 다섯 전직의 1각 쿨타임 감소 개화는 두 가지 중 하나를 선택하면 된다', () => {
  for (const [jobName, jobGrowName, skillName] of [
    ['아처', '眞 뮤즈', '사운드 오브 뮤즈'],
    ['프리스트(남)', '眞 크루세이더', '운명의 창'],
    ['프리스트(여)', '眞 크루세이더', '리펜텐스 스매시'],
    ['마법사(여)', '眞 인챈트리스', '테러블 로어'],
    ['거너(여)', '眞 패러메딕', 'suit::경로개척();']
  ] as const) {
    const style = {
      active: [
        { name: skillName, skillId: 'target' },
        { name: '다른 스킬', skillId: 'other' }
      ],
      passive: [],
      enhancement: [{ skillId: 'target', type: 1 }]
    }
    const warnings = (evolution: unknown) =>
      setupWarnings(
        {
          ...muse,
          status: { jobName, jobGrowName, buff: [] },
          skill_style: { skill: { style: { ...style, evolution } } }
        },
        null
      )
    const guild = { kind: 'guildBuff' }
    for (const evolution of [[], [{ skillId: 'other', type: 1 }]]) {
      assert.deepEqual(
        warnings(evolution),
        [guild, { kind: 'awakeningCooldown', skillName }],
        jobName
      )
    }
    for (const type of [1, 2]) {
      assert.deepEqual(warnings([{ skillId: 'target', type }]), [guild], jobName)
    }
    assert.deepEqual(warnings(undefined), [guild], jobName)
  }
})

test('딜러 남성 크루세이더와 역할을 모르는 캐릭터는 개화 경고를 내지 않는다', () => {
  const style = { active: [], passive: [{ name: '용기의 은총' }], evolution: [] }
  const skill_style = { skill: { style } }
  for (const status of [
    { jobName: '프리스트(남)', jobGrowName: '眞 크루세이더' },
    { jobName: '아처' }
  ]) {
    assert.deepEqual(setupWarnings({ ...muse, status, skill_style }, null), [])
  }
})

test('남성 크루세이더의 패시브가 누락되면 버퍼 전용 경고를 보류한다', () => {
  const input = {
    ...creatureInput,
    status: { jobName: '프리스트(남)', jobGrowName: '眞 크루세이더' },
    skill_style: { skill: { style: { active: [], evolution: [] } } }
  }
  assert.deepEqual(setupWarnings(input, current), [])
  assert.equal(buffCreatureReplacementInput(input, current), null)
})

test('교체 후 버프 점수가 오르면 크리쳐 경고가 추가되고 계산이 실패해도 길드 경고는 남는다', async () => {
  const input = { ...creatureInput, status: { ...muse.status, buff: [] } }
  const observation = { input, result: current, score: null, missingItems: false }
  const improved = await calculateSetupWarnings(observation, async (changed, calculator) => {
    assert.equal(calculator, 'buff')
    assert.deepEqual(changed.buff_equip_creature, {
      skill: { buff: { creature: [equipped], skillInfo } }
    })

    return { ...current, score: 120 }
  })

  assert.deepEqual(improved, {
    complete: true,
    warnings: [{ kind: 'guildBuff' }, { kind: 'buffCreature' }]
  })
  const unavailable = await calculateSetupWarnings(observation, async () => {
    throw new Error('queue full')
  })
  assert.deepEqual(unavailable, { complete: false, warnings: [{ kind: 'guildBuff' }] })
  let comparisons = 0
  const partial = await calculateSetupWarnings({ ...observation, missingItems: true }, async () => {
    comparisons++

    return { ...current, score: 120 }
  })
  assert.equal(comparisons, 0)
  assert.deepEqual(partial, { complete: false, warnings: [{ kind: 'guildBuff' }] })
})

test('버퍼 남크루의 체력과 정신력 증폭은 엔진이 어느 쪽을 선택해도 경고하지 않는다', () => {
  const status = {
    jobName: '프리스트(남)',
    jobGrowName: '眞 크루세이더',
    status: [
      { name: '체력', value: 8000 },
      { name: '정신력', value: 8000 }
    ]
  }
  const style = { active: [], passive: [{ name: '묵상', level: 1 }] }
  const equipment = [
    { slotName: '상의', amplificationName: '차원의 체력' },
    { slotName: '하의', amplificationName: '차원의 정신력' },
    { slotName: '벨트', amplificationName: '차원의 힘' },
    { slotName: '반지', amplificationName: '차원의 지능' }
  ]
  const input = { ...muse, status, skill_style: { skill: { style } }, equipment: { equipment } }

  for (const mainStat of ['체력', '정신력'] as const) {
    const result = { ...current, display: { ...current.display, mainStat } }
    assert.deepEqual(setupWarnings(input, result), [
      { kind: 'amplification', slotName: '벨트', actualStat: '힘', expectedStat: mainStat },
      { kind: 'amplification', slotName: '반지', actualStat: '지능', expectedStat: mainStat }
    ])
  }
})
