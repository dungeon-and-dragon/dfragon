import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test, vi } from 'vitest'
import { changedUiFiles } from './ui-changes.mjs'
import { reviewUi } from './ui-review.mjs'

const CELL_TARGET = /CharacterCell.*긴 이름.*screens-모험단--모험단/u
const ENCHANT_TARGET = /EnchantLines.*주요 스탯.*screens-캐릭터-상세--장비/u
const METRIC_TARGET = /CharacterMetric.*근사값.*patterns-표--캐릭터수치/u
const PRICE_TARGET = /AuctionCardPrice.*0 골드.*가격없음/u
const root = resolve(import.meta.dirname, '../../..')

function change(path, source) {
  const file = 'apps/web/src/' + path
  const lines = new Set([1])

  return { path: file, source, lines, added: false }
}

test('보주 표와 가격 포맷의 비교 대상, 추천 근거와 검사 결과를 변경별로 구분한다', () => {
  const table = change(
    'pages/lab-auction-orbs/OrbTable.tsx',
    '<ValueWithDelta {...fame} className="gap-[5px]" />'
  )
  const price = change(
    'shared/lib/gold-text.ts',
    'export function goldText(value) { return value }'
  )
  const comment = change('pages/notes.ts', '// 모험단명')
  const doc = change('pages/doc.ts', ' * 모험단명')
  const messages = reviewUi(root, [table, price, comment, doc])
  const tableResults = messages.filter((message) => message.startsWith(table.path)).join('\n')
  const priceResults = messages.filter((message) => message.startsWith(price.path)).join('\n')

  expect(messages.join('\n')).not.toContain(comment.path)
  expect(messages.join('\n')).not.toContain(doc.path)
  expect(tableResults).toMatch(CELL_TARGET)
  expect(tableResults).toMatch(ENCHANT_TARGET)
  expect(tableResults).toMatch(METRIC_TARGET)
  expect(tableResults).toContain('캐릭터 수치 직접 조합')
  expect(tableResults).toContain('gap-[5px]')
  expect(priceResults).toMatch(PRICE_TARGET)
  expect(priceResults).toContain('goldText')
  expect(priceResults).not.toContain('모험단')
  expect(messages.join('\n')).toContain('390px와 1280px')
}, 30000)

test('서버만 바뀐 경우 Storybook 인덱스를 만들지 않는다', ({ onTestFinished }) => {
  const prefix = join(tmpdir(), 'ui-review-')
  const directory = mkdtempSync(prefix)

  onTestFinished(() => rmSync(directory, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: directory })
  git('init', '-q')
  git(
    '-c',
    'user.name=test',
    '-c',
    'user.email=test@example.org',
    'commit',
    '--allow-empty',
    '-qm',
    'base'
  )
  mkdirSync(join(directory, 'apps/api'), { recursive: true })
  writeFileSync(join(directory, 'apps/api/server.ts'), "export const label = '명성'")
  const entries = vi.fn()
  const files = changedUiFiles(directory, 'HEAD')

  expect(reviewUi(directory, files, entries)).toEqual([])
  expect(entries).not.toHaveBeenCalled()
})

test('Storybook 인덱스를 만들 수 없어도 토큰과 중복 구현 경고를 남긴다', () => {
  const file = change(
    'pages/Example.tsx',
    '<ValueWithDelta {...score} className="text-[#abcdef]" />'
  )
  const tones = change(
    'pages/Tones.ts',
    "const tones = {dealer: 'text-score-dealer', buffer: 'text-score-buffer'}"
  )
  const messages = reviewUi(root, [file, tones], () => {
    throw new Error('index unavailable')
  }).join('\n')

  expect(messages).toContain('index unavailable')
  expect(messages).toContain('#entities/character의 SCORE_TONES')
  expect(messages).toContain('#abcdef')
  expect(messages).toContain('캐릭터 수치 직접 조합')
  expect(messages).not.toContain('390px')
}, 30000)
