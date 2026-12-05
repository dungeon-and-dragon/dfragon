import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { loadEnchantCardRows } from '../src/infrastructure/skill-rates/index.js'

const ROW = {
  name: '합성 반지 카드',
  slots: ['RING'],
  status: [{ name: '모든 속성 강화', value: 25 }],
  skillLevels: [],
  fame: 130
}

async function moduleWith(t: TestContext, source: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'enchant-card-module-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'index.js'), source)

  return directory
}

function reports(): { codes: string[]; report: (code: string) => void } {
  const codes: string[] = []

  return { codes, report: (code) => codes.push(code) }
}

test('스킬 계산 모듈이 내보낸 카드 명성 표를 읽는다', async (t) => {
  const directory = await moduleWith(t, `export const enchantCardFames = ${JSON.stringify([ROW])}`)
  const { codes, report } = reports()

  assert.deepEqual(await loadEnchantCardRows(directory, report), [ROW])
  assert.deepEqual(codes, [])
})

test('모듈 디렉터리가 없거나 표를 내보내지 않는 모듈이면 진단 없이 빈 표다', async (t) => {
  const directory = await moduleWith(t, "export const version = '0.1.0'")
  const { codes, report } = reports()

  assert.deepEqual(await loadEnchantCardRows(null, report), [])
  assert.deepEqual(await loadEnchantCardRows(directory, report), [])
  assert.deepEqual(codes, [])
})

test('표 모양이 다르면 진단 code를 남기고 빈 표다', async (t) => {
  const directory = await moduleWith(t, 'export const enchantCardFames = [{ name: 1 }]')
  const { codes, report } = reports()

  assert.deepEqual(await loadEnchantCardRows(directory, report), [])
  assert.deepEqual(codes, ['SKILL_RATES_MODULE_UNAVAILABLE'])
})
