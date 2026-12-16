import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { changedUiFiles } from './ui-changes.mjs'
import { tokenWarnings } from './ui-tokens.mjs'

const path = 'apps/web/src/pages/Example.tsx'

test('변경한 줄의 색, 글자 크기, 간격을 파일과 줄 번호로 찾는다', () => {
  const source = [
    '<main className="gap-[5px]">',
    '<p className="text-[#abc] md:text-[13px] gap-[3px]">',
    '<span style={{ backgroundColor: "rgb(1, 2, 3)", paddingTop: 5 }} />'
  ].join('\n')

  expect(tokenWarnings({ path, source, lines: new Set([2, 3]) })).toEqual([
    { path, line: 2, kind: '색상', value: '#abc' },
    { path, line: 2, kind: '글자 크기', value: 'text-[13px]' },
    { path, line: 2, kind: '간격', value: 'gap-[3px]' },
    { path, line: 3, kind: '색상', value: 'rgb(1, 2, 3)' },
    { path, line: 3, kind: '간격', value: 'paddingTop: 5' }
  ])
})

test('표 열 폭, 차트 좌표, 이미지 치수, 브라우저 색, 보드 번호는 제외한다', () => {
  const source = [
    '<meta name="theme-color"',
    '  content="#ffffff" />',
    '<td className="w-[144px] text-fg" />',
    '<svg style={{ top: 3, left: 12, fill: "var(--color-fg)" }} />',
    '<img width={24} height={24} className="size-[24px]" />',
    'title: "Boards/경매 보주 #2697",',
    'const color = "#2697"'
  ].join('\n')

  expect(tokenWarnings({ path, source, lines: new Set([1, 2, 3, 4, 5, 6, 7]) })).toEqual([
    { path, line: 7, kind: '색상', value: '#2697' }
  ])
})

test('HTML 보드는 새 파일일 때만 직접 스타일을 확인한다', () => {
  const board = {
    path: 'apps/storybook/src/boards/example/Example.html',
    source: '<p style="font-size:11px; color:rgba(0,0,0,.5); margin-left: 2rem">',
    lines: new Set([1])
  }

  expect(tokenWarnings({ ...board, added: false })).toEqual([])
  expect(tokenWarnings({ ...board, added: true }).map((item) => item.value)).toEqual([
    'rgba(0,0,0,.5)',
    'font-size:11px',
    'margin-left: 2rem'
  ])
})

test('기준점 이후의 새 줄과 미추적 보드만 검사하고 삭제한 줄과 테스트는 건너뛴다', ({
  onTestFinished
}) => {
  const root = mkdtempSync(join(tmpdir(), 'ui-changes-'))
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  function git(...args) {
    execFileSync('git', args, { cwd: root })
  }
  git('init', '-q')
  mkdirSync(join(root, 'apps/web/src/pages'), { recursive: true })
  mkdirSync(join(root, 'apps/storybook/src/boards'), { recursive: true })
  const board = 'apps/storybook/src/boards/New board.html'
  writeFileSync(join(root, path), 'a\nb\nc\nd\ne\n')
  git('add', '.')
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'initial'
  )
  writeFileSync(join(root, path), 'a\nB\nc\nd\n')
  git('add', path)
  writeFileSync(join(root, path), 'a\nB\nc\nD1\nD2\n')
  writeFileSync(join(root, board), 'one\ntwo\n')
  writeFileSync(join(root, 'apps/web/src/pages/Example.test.tsx'), 'ignored')
  const files = changedUiFiles(root, 'HEAD')
  expect(files.map(({ path, lines, added }) => ({ path, lines: [...lines], added }))).toEqual([
    { path, lines: [2, 4, 5], added: false },
    { path: board, lines: [1, 2], added: true }
  ])
})
