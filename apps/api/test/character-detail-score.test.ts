import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { createHonoApp, createHonoAppHandle } from '@dfragon/http-server'
import { CharacterDetailController } from '../src/presentation/http/character-detail/index.js'
import { characterFailureResponse } from '../src/presentation/http/character-failures.js'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import type { NeopleStageTimings } from '@dfragon/server-core/application/character-detail/index.js'
import { CharacterDetailService } from '../src/application/character-detail/service.js'
import { createApiHttpApp } from '../src/runtime/api-app.js'
import {
  ScoreEngineOverloadedError,
  type ScoreEngineResult,
  type ScoreCalculator,
  type ScoreEngineInput
} from '@dfragon/server-core/domain/score/index.js'
import {
  type ScoreEngine,
  openNativeScore
} from '@dfragon/server-core/infrastructure/score/index.js'
import {
  REAL_SCORE_LIBRARY_PATH,
  payloadsFromEngineInput,
  readEngineInput
} from '@dfragon/server-core/test/score-fixtures.js'

type FixtureName = 'dealer-blade' | 'buffer-muse'

const signal = new AbortController().signal
const ignoredTimings: NeopleStageTimings = { record: () => undefined, markShared: () => undefined }
const engineResult: ScoreEngineResult = {
  calculator: 'equipment',
  score: 1741,
  skipped: null,
  approximate_score: null,
  approximate_source: null,
  warning: null,
  versions: { package: 'dnfscore-native 0.4.2', rules_rev: 'rev14', bundle_id: 'phase32-rev14d' },
  display: { role: 'dealer', switchingLevel: 3, buff30: null, buff50: null }
}
const cardVersions = {
  package: 'dnfscore-native 0.4.2',
  rulesRev: 'rev14',
  bundleId: 'phase32-rev14d'
}

interface ScoreCall {
  input: ScoreEngineInput
  calculator: ScoreCalculator
}

function recordingScore(result: (calculator: ScoreCalculator) => ScoreEngineResult | null) {
  const calls: ScoreCall[] = []
  const calculateScore: ScoreEngine['calculate'] = async (input, calculator) => {
    calls.push({ input, calculator })

    return result(calculator)
  }

  return { calls, calculateScore }
}

/** 가명 처리한 golden 입력을 Neople 섹션 응답과 공용 아이템 조회 결과로 되돌려 상세 조회에 넣는다. */
function fixtureSources(name: FixtureName) {
  const original = readEngineInput(name)
  const payloads = payloadsFromEngineInput(original)
  // golden 입력의 서버 칸은 가명이라 상세 경로가 받는 서버 ID로 바꿔 요청한다.
  const { characterId } = payloads.basic as Record<string, string>
  const fetchDetails = async () => payloads
  const fetchCatalog = async (itemIds: string[]) => {
    const found = itemIds.flatMap((itemId) => {
      const data = original.items[itemId]
      if (data === undefined) {
        return []
      }

      return [[itemId, data] as const]
    })

    return new Map(found)
  }

  return {
    original,
    fetchDetails,
    fetchCatalog,
    identity: { serverId: 'siroco', characterId: characterId! }
  }
}

function fixtureService(
  t: TestContext,
  name: FixtureName,
  calculateScore: ScoreEngine['calculate']
) {
  const { original, fetchDetails, fetchCatalog, identity } = fixtureSources(name)
  const service = new CharacterDetailService({
    fetchDetails,
    catalog: new CatalogService(fetchCatalog),
    calculateScore
  })
  t.after(() => service.close())

  return { original, identity, service }
}

async function readCard(pending: Promise<{ body: Buffer }>) {
  const { body } = await pending

  return JSON.parse(body.toString()).card
}

test('딜러 card.score는 공용 아이템까지 붙인 Neople 원문을 장비 점수로 계산한 값이다', async (t) => {
  const { calls, calculateScore } = recordingScore(() => engineResult)
  const { original, identity, service } = fixtureService(t, 'dealer-blade', calculateScore)

  const card = await readCard(service.get(identity, signal, ignoredTimings))

  assert.equal(calls.length, 1)
  assert.equal(calls[0]!.calculator, 'equipment')
  assert.deepEqual(calls[0]!.input, { ...original, statusAnalysis: true })
  assert.equal(card.role, 'dealer')
  assert.deepEqual(card.score, {
    calculator: 'equipment',
    value: 1741,
    skipped: null,
    approximate: null,
    versions: cardVersions
  })
  assert.equal(card.equipmentScore, null)
})

test('버퍼는 버프 점수에만 스탯 분석을 요청하고 같은 캐릭터의 장비 점수를 함께 담는다', async (t) => {
  const { calls, calculateScore } = recordingScore((calculator) => ({
    ...engineResult,
    calculator,
    display: { ...engineResult.display, role: 'buffer', mainStat: '정신력' },
    score: calculator === 'buff' ? 136617 : 288893
  }))
  const { identity, service } = fixtureService(t, 'buffer-muse', calculateScore)

  const card = await readCard(service.get(identity, signal, ignoredTimings))

  assert.equal(calls.length, 2)
  const equipmentInput = calls.find((call) => call.calculator === 'equipment')?.input
  const buffInput = calls.find((call) => call.calculator === 'buff')?.input
  assert.ok(equipmentInput)
  assert.equal(equipmentInput.statusAnalysis, undefined)
  assert.deepEqual(buffInput, { ...equipmentInput, statusAnalysis: true })
  assert.equal(card.role, 'buffer')
  assert.equal(card.score.calculator, 'buff')
  assert.equal(card.score.value, 136617)
  assert.deepEqual(card.equipmentScore, {
    calculator: 'equipment',
    value: 288893,
    skipped: null,
    approximate: null,
    versions: cardVersions
  })
})

test('버퍼의 장비 점수를 엔진이 내지 못하면 버프 점수는 그대로 두고 card.equipmentScore만 null이다', async (t) => {
  const { calculateScore } = recordingScore((calculator) =>
    calculator === 'buff' ? { ...engineResult, calculator, score: 136617 } : null
  )
  const { identity, service } = fixtureService(t, 'buffer-muse', calculateScore)

  const card = await readCard(service.get(identity, signal, ignoredTimings))

  assert.equal(card.score.value, 136617)
  assert.equal(card.equipmentScore, null)
})

test('엔진이 건너뛴 점수의 근사값은 approximate에 담고, 점수를 내지 못하면 card.score는 null이다', async (t) => {
  const approximate = recordingScore(() => ({
    ...engineResult,
    score: null,
    skipped: { kind: 'resolution', message: '판정 불가' },
    approximate_score: 1650,
    approximate_source: 'legacy_fusion_policy_a',
    warning: '근사값, 1% 밖일 가능성 높음: 판정 불가'
  }))
  const unavailable = recordingScore(() => null)
  const skipped = fixtureService(t, 'dealer-blade', approximate.calculateScore)
  const missing = fixtureService(t, 'dealer-blade', unavailable.calculateScore)

  const skippedResponse = await skipped.service.get(skipped.identity, signal, ignoredTimings)
  const missingResponse = await missing.service.get(missing.identity, signal, ignoredTimings)
  const { card: skippedCard, statusAnalysis: skippedAnalysis } = JSON.parse(
    skippedResponse.body.toString()
  )
  const { card: missingCard, statusAnalysis: missingAnalysis } = JSON.parse(
    missingResponse.body.toString()
  )

  assert.equal(skippedAnalysis, undefined)
  assert.equal(missingAnalysis, undefined)
  const cached = await missing.service.get(missing.identity, signal, ignoredTimings)
  assert.equal(cached.reused, true)
  assert.equal(cached.body, missingResponse.body)
  assert.equal(unavailable.calls.length, 1)

  assert.deepEqual(skippedCard.score, {
    calculator: 'equipment',
    value: null,
    skipped: { kind: 'resolution', message: '판정 불가' },
    approximate: {
      value: 1650,
      source: 'legacy_fusion_policy_a',
      warning: '근사값, 1% 밖일 가능성 높음: 판정 불가'
    },
    versions: cardVersions
  })
  assert.equal(missingCard.role, 'dealer')
  assert.equal(missingCard.score, null)
})

test('점수 계산 대기열이 가득 차면 캐릭터 상세 조회와 갱신은 503과 재시도 시간을 반환한다', async (t) => {
  const { identity, service } = fixtureService(t, 'dealer-blade', async () => {
    throw new ScoreEngineOverloadedError()
  })
  const app = createHonoApp({
    accessLogService: 'api',
    writeAccessLog: () => undefined,
    toFailureResponse: characterFailureResponse
  })
  app.route('/characters', new CharacterDetailController(service).routes())
  const handle = createHonoAppHandle(app)
  t.after(() => handle.close())
  await handle.listen(0, '127.0.0.1')
  const url = `${await handle.getUrl()}/characters/${identity.serverId}/${identity.characterId}`

  for (const [method, path] of [
    ['GET', url],
    ['POST', `${url}/refresh`]
  ] as const) {
    const response = await fetch(path, { method })
    assert.equal(response.status, 503, method)
    assert.equal(response.headers.get('Retry-After'), '1', method)
    assert.deepEqual(await response.json(), {
      error: {
        code: 'SCORE_ENGINE_BUSY',
        message: '현재 점수 계산을 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.'
      }
    })
  }
})

test('캐시한 캐릭터는 점수를 다시 계산하지 않고, 1분이 지난 강제 갱신은 다시 계산한다', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-29T00:00:00Z') })
  t.mock.method(performance, 'now', () => Date.now())
  const { calls, calculateScore } = recordingScore(() => engineResult)
  const { identity, service } = fixtureService(t, 'dealer-blade', calculateScore)

  const first = await service.get(identity, signal, ignoredTimings)
  const cached = await service.get(identity, signal, ignoredTimings)
  assert.equal(calls.length, 1)
  t.mock.timers.tick(2 * 60 * 1000)
  await service.refresh(identity, signal, ignoredTimings)

  assert.equal(cached.reused, true)
  assert.equal(cached.body, first.body)
  assert.equal(calls.length, 2)
})

test('실제 엔진을 연 API는 상세 응답에 golden 입력을 엔진에 바로 넣은 것과 같은 점수를 낸다', {
  skip: REAL_SCORE_LIBRARY_PATH === null && '점수 엔진 라이브러리가 없음',
  timeout: 30_000
}, async (t) => {
  const direct = openNativeScore({ path: REAL_SCORE_LIBRARY_PATH! })!
  for (const [name, calculator] of [
    ['dealer-blade', 'equipment'],
    ['buffer-muse', 'buff']
  ] as const) {
    const { original, fetchDetails, fetchCatalog, identity } = fixtureSources(name)
    const { app } = await createApiHttpApp({
      search: {
        searchCharacters: async () => {
          throw new Error('score test must not search')
        }
      },
      details: { fetchDetails, catalog: new CatalogService(fetchCatalog) },
      todayGrade: {
        fetchShopGrade: async () => {
          throw new Error('score test must not look up the shop grade')
        }
      },
      writeAccessLog: () => undefined,
      scoreLibraryPath: REAL_SCORE_LIBRARY_PATH
    })
    t.after(() => app.close())
    await app.listen(0, '127.0.0.1')
    const expected = JSON.parse(direct(original, calculator)!)

    const response = await fetch(
      `${await app.getUrl()}/characters/${identity.serverId}/${identity.characterId}`
    )
    const { card, statusAnalysis } = await response.json()
    const { dungeonCrit, efficiency, combat, solo } = statusAnalysis
    assert.deepEqual(combat.crit, dungeonCrit)
    assert.equal(solo !== null, calculator === 'buff')

    if (calculator === 'equipment') {
      assert.deepEqual(dungeonCrit, { physical: 105.3, magical: 66.5 })
      assert.equal(efficiency.role, 'dealer')
      assert.equal(efficiency.mainStat, '힘')
      assert.equal(efficiency.dungeonElement, 302)
      assert.equal(efficiency.elementGains.length, 1000)
      assert.equal(efficiency.elementGains[0], 0)
      assert.equal(efficiency.mainStatGain.solo.toFixed(6), '2.042189')
      assert.equal(efficiency.mainStatGain.party.toFixed(6), '0.083911')
      assert.equal(efficiency.attackGain.solo.toFixed(6), '3.083565')
      assert.equal(efficiency.attackGain.party.toFixed(6), '0.290208')
    } else {
      assert.deepEqual(dungeonCrit, { physical: 60.5, magical: 107.5 })
      assert.equal(efficiency.role, 'buffer')
      assert.equal(efficiency.mainStat, '정신력')
      assert.equal(efficiency.buffScoreGain.toFixed(6), '1.241157')
    }

    const equipment = calculator === 'buff' ? JSON.parse(direct(original, 'equipment')!) : null

    assert.equal(response.status, 200, name)
    assert.equal(card.equipmentScore?.calculator ?? null, equipment?.calculator ?? null, name)
    assert.equal(card.equipmentScore?.value ?? null, equipment?.score ?? null, name)
    assert.equal(Number.isInteger(expected.score), true, name)
    assert.deepEqual(
      card.score,
      {
        calculator,
        value: expected.score,
        skipped: null,
        approximate: null,
        versions: {
          package: expected.versions.package,
          rulesRev: expected.versions.rules_rev,
          bundleId: expected.versions.bundle_id
        }
      },
      name
    )
  }
})

test('버퍼 상세는 버프 점수가 없어도 주 역할의 스탯 분석을 담고 캐시한다', async (t) => {
  const crit = { physical: 60.5, magical: 107.5 }
  const combat = {
    crit,
    cooldown: null,
    speeds: { attack: null, casting: null, move: null }
  }
  const analysis = { dungeonCrit: crit, efficiency: null, combat, solo: combat, element: null }
  const { calls, calculateScore } = recordingScore((calculator) => {
    if (calculator === 'equipment') {
      return engineResult
    }

    return {
      ...engineResult,
      calculator,
      score: null,
      skipped: { kind: 'resolution', message: '판정 불가' },
      display: { ...engineResult.display, role: 'buffer', mainStat: '정신력' },
      statusAnalysis: analysis
    }
  })
  const { identity, service } = fixtureService(t, 'buffer-muse', calculateScore)
  const first = await service.get(identity, signal, ignoredTimings)
  const cached = await service.get(identity, signal, ignoredTimings)
  const { card, statusAnalysis } = JSON.parse(first.body.toString())

  assert.equal(card.score.value, null)
  assert.equal(card.equipmentScore.value, engineResult.score)
  assert.deepEqual(statusAnalysis, analysis)
  assert.equal(cached.body, first.body)
  assert.equal(calls.length, 2)
})
