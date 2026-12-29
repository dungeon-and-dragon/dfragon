import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const script = fileURLToPath(new URL('../check-ui-numbers.mjs', import.meta.url))
const config = JSON.stringify({
  compilerOptions: { jsx: 'preserve', target: 'es2023', strict: true, types: [] },
  include: ['src']
})

async function checkFixture(t, files) {
  const directory = await mkdtemp(join(tmpdir(), 'check-ui-numbers-'))
  t.after(() => rm(directory, { recursive: true, force: true }))

  for (const [path, content] of Object.entries({
    'apps/web/tsconfig.app.json': config,
    'apps/internal/tsconfig.app.json': config,
    'packages/ui/tsconfig.build.json': config,
    'apps/web/src/app.tsx': '',
    'apps/internal/src/app.tsx': '',
    'packages/ui/src/index.tsx': '',
    ...files
  })) {
    const file = join(directory, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, content)
  }

  return run(process.execPath, [script], { cwd: directory })
}

test('포맷한 숫자, 날짜, ID, ReactNode 전달과 공용 숫자 입력 구현은 통과한다', async (t) => {
  const { stdout, stderr } = await checkFixture(t, {
    'apps/web/src/app.tsx': [
      'declare function formatNumber(count: number): string',
      'type ReactNode = string | number | bigint | boolean | object | null | undefined',
      'declare const count: number, date: Date, id: string, display: ReactNode',
      'export const view = (',
      '  <div data-count={count} key={id} aria-label={`수량 ${formatNumber(count)}개`}>',
      '    {formatNumber(count)}',
      '    {date.toLocaleString("ko-KR")}',
      '    {id}',
      '    {display}',
      '    <input inputMode="tel" type="text" />',
      '  </div>',
      ')'
    ].join('\n'),
    'apps/web/src/example.test.tsx': 'export const sample = <input type="number" />',
    'packages/ui/src/example.stories.tsx': 'export const sample = <div>{1234}</div>',
    'packages/ui/src/numeric-input.tsx': 'export const numericInput = <input inputMode="decimal" />'
  })

  assert.match(stdout, /UI 숫자 포맷 검사 통과/u)
  assert.equal(stderr, '')
})

test('표시 숫자, 개별 숫자 포맷과 공용 컴포넌트 밖 숫자 입력을 경로와 줄 번호로 보고하고 실패한다', async (t) => {
  const result = checkFixture(t, {
    'apps/web/src/count.ts': 'export declare const count: number | null',
    'apps/web/src/app.tsx': [
      'import { count } from "./count"',
      'declare const show: boolean, total: bigint',
      'export const view = (',
      '  <div title={`수량 ${count}개`} aria-label={`합계 ${total}`}>',
      '    {count}',
      '    {show ? total : <span>숨김</span>}',
      '    {`합계 ${total}`}',
      '  </div>',
      ')',
      'export const local = new Intl.NumberFormat("ko-KR")',
      'export const formatted = total.toLocaleString("ko-KR")',
      'export const amount = <span>{total + "원"}</span>'
    ].join('\n'),
    'apps/internal/src/app.tsx': [
      'declare const numeric: boolean, normalType: string',
      'const mode = "decimal" as const',
      'const numericProps = { inputMode: "numeric" }',
      'export const dynamic = <input type={numeric ? "number" : normalType} />',
      'export const attribute = <input inputMode={mode} />',
      'export const spread = <input {...numericProps} />'
    ].join('\n'),
    'packages/ui/src/index.tsx': 'export const direct = <input type="number" />'
  })

  const expected = [
    'apps/web/src/app.tsx:4:21: 표시하는 숫자',
    'apps/web/src/app.tsx:4:49: 표시하는 숫자',
    'apps/web/src/app.tsx:5:6: 표시하는 숫자',
    'apps/web/src/app.tsx:6:13: 표시하는 숫자',
    'apps/web/src/app.tsx:7:12: 표시하는 숫자',
    'apps/web/src/app.tsx:10:26: 숫자 포맷',
    'apps/web/src/app.tsx:11:26: 숫자 포맷',
    'apps/web/src/app.tsx:12:30: 표시하는 숫자',
    'apps/internal/src/app.tsx:4:31: 숫자 입력',
    'apps/internal/src/app.tsx:5:33: 숫자 입력',
    'apps/internal/src/app.tsx:6:30: 숫자 입력',
    'packages/ui/src/index.tsx:1:30: 숫자 입력',
    'UI 숫자 포맷 검사 위반 12건'
  ]

  await assert.rejects(result, (error) => {
    assert.equal(error.code, 1)
    const diagnostics = error.stderr.trimEnd().split('\n')
    assert.equal(diagnostics.length, expected.length, error.stderr)

    for (const prefix of expected) {
      assert.ok(
        diagnostics.some((line) => line.startsWith(prefix)),
        `기대값: ${prefix}\n실제 값: ${error.stderr}`
      )
    }

    return true
  })
})
