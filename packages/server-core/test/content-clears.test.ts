import assert from 'node:assert/strict'
import test from 'node:test'
import type { ContentClearSetting } from '@dfragon/database'
import { CLEAR_CONTENT_CATALOG } from '@dfragon/lib/content-clear-catalog'
import {
  CLEAR_CONTENTS,
  type ClearContent,
  filterClearContents,
  hasScoreStats,
  toCollectionMinFame,
  toLatestContents,
  toPopulationMinFame
} from '../src/domain/content-clears/contents.js'
import { CLEAR_LEGIONS } from '../src/domain/content-clears/legions.js'

const at = (time: string) => new Date(`${time}+09:00`)

test('종류마다 첫 출시일이 가장 늦은 묶음이 최신이다', () => {
  assert.deepEqual(
    toLatestContents().map(({ id }) => id),
    ['michaela-normal', 'michaela-hard', 'engraved-nightmare-2']
  )
})

test('더 늦게 출시한 항목을 더하면 그 종류의 최신이 바뀌고 다른 종류는 그대로다', () => {
  const newRaid: ClearContent = {
    id: 'synthetic-raid-normal',
    kind: 'raid',
    name: '합성 레이드 (일반)',
    releasedAt: at('2027-01-07T06:00:00'),
    entryFame: 125_000,
    rule: { type: 'clear', codes: [201, 210], name: '합성 레이드', stage: '일반' }
  }
  // 묶음의 첫 출시일로 비교하므로, 기존 레이드에 더 늦게 더한 항목만으로는 그 레이드가 최신이 되지 않는다.
  const lateDiregieMode: ClearContent = {
    id: 'synthetic-diregie-extra',
    kind: 'raid',
    name: '디레지에 레이드 (합성)',
    releasedAt: at('2027-02-04T06:00:00'),
    entryFame: 30_000,
    rule: { type: 'clear', codes: [201, 210], name: '디레지에 레이드', stage: '합성' }
  }

  assert.deepEqual(
    toLatestContents([...CLEAR_CONTENTS, newRaid, lateDiregieMode]).map(({ id }) => id),
    ['engraved-nightmare-2', 'synthetic-raid-normal']
  )
})

test('클리어 수집 하한은 모든 컨텐츠의 입장 명성 가운데 가장 낮은 나벨의 47,684다', () => {
  assert.equal(toCollectionMinFame(), 47_684)
})

test('분모 기준 명성은 컨텐츠마다 그 입장 명성이고, 입장 명성이 수집 하한보다 낮은 베누스는 수집 하한이다', () => {
  assert.deepEqual(
    [...CLEAR_CONTENTS, ...CLEAR_LEGIONS].map((content) => [
      content.id,
      toPopulationMinFame(content, 47_684)
    ]),
    [
      ['nabel-normal', 47_684],
      ['nabel-hard', 47_684],
      ['inae-twilight', 72_688],
      ['diregie-normal', 63_257],
      ['diregie-hard', 63_257],
      ['michaela-normal', 104_292],
      ['michaela-hard', 104_292],
      ['engraved-nightmare-1', 119_414],
      ['engraved-nightmare-2', 119_414],
      ['legion-apocalypse', 73_993],
      ['legion-venus', 47_684]
    ]
  )
})

test('점수 통계는 각인된 악몽 1주차부터 내고 그 전 주는 내지 않는다', () => {
  assert.equal(hasScoreStats(at('2026-10-29T06:00:00')), false)
  assert.equal(hasScoreStats(at('2026-11-05T06:00:00')), true)
})

test('운영 화면의 클리어 컨텐츠 목록은 레이드, 챌린지, 레기온 목록과 id, 종류, 이름이 같다', () => {
  assert.deepEqual(
    CLEAR_CONTENT_CATALOG,
    [...CLEAR_CONTENTS, ...CLEAR_LEGIONS].map(({ id, kind, name }) => ({ id, kind, name }))
  )
})

test('컨텐츠 설정은 그 스위치를 끈 컨텐츠만 빼고, 설정 행이 없는 컨텐츠는 켜진 것으로 본다', () => {
  const setting = (contentId: string, collected: boolean, shown: boolean): ContentClearSetting => ({
    contentId,
    collected,
    shown,
    scoreBandMinPopulation: 0,
    live: false,
    updatedAt: at('2026-11-12T10:00:00')
  })
  const settings = [setting('nabel-normal', false, true), setting('inae-twilight', true, false)]
  const idsOf = (contents: readonly ClearContent[]) => contents.map(({ id }) => id)

  assert.deepEqual(
    idsOf(filterClearContents(CLEAR_CONTENTS, settings, 'collected')),
    idsOf(CLEAR_CONTENTS).filter((id) => id !== 'nabel-normal')
  )
  assert.deepEqual(
    idsOf(filterClearContents(CLEAR_CONTENTS, settings, 'shown')),
    idsOf(CLEAR_CONTENTS).filter((id) => id !== 'inae-twilight')
  )
})
