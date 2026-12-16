import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildCatalog } from './ui-catalog.mjs'
import { expect, test } from 'vitest'
import { coverageIssues } from './ui-coverage.mjs'

const ui = {
  name: 'Cell',
  importPath: '#entities/member',
  direct: [],
  representative: [],
  missingStories: []
}
const entries = [
  { id: 'screen', title: 'Screens/길드' },
  { id: 'button', title: 'Components/Button' },
  { id: 'board', title: 'Boards/버튼' }
]
function state(...catalog) {
  return { entries, catalog }
}

test('기존 누락은 남겨 두고 새 공개 심벌의 누락만 보고한다', () => {
  const fresh = { ...ui, importPath: '#entities/friend' }
  const issues = coverageIssues(state(ui), state(ui, fresh, { ...ui, name: 'ThemeProvider' }))
  expect(issues).toEqual(['#entities/friend#Cell — 직접 story 또는 대표 예시 없음'])
})

test('대표 화면은 도메인 UI에 허용하고 패키지 UI는 Components의 직접 예시만 인정한다', () => {
  const linked = { ...ui, representative: ['screen'] }
  const button = { ...linked, name: 'Button', importPath: '@dfragon/ui', direct: ['board'] }
  const direct = { ...button, direct: ['button'] }
  const valid = coverageIssues(state(), state(linked, direct))
  expect(valid).toEqual([])
  const missing = coverageIssues(state(), state(button))
  expect(missing).toEqual(['@dfragon/ui#Button — Components 직접 story 없음'])
})

test('다른 직접 예시가 남아도 삭제된 대표 story와 심벌을 보고한다', () => {
  const previous = { ...ui, direct: ['button'], representative: ['screen'] }
  const broken = { ...previous, representative: [], missingStories: ['Screens/길드/기본'] }
  const brokenLinks = coverageIssues(state(previous), state(broken))
  expect(brokenLinks).toEqual(['#entities/member#Cell — 대표 story 없음 Screens/길드/기본'])
  const withoutMapping = coverageIssues(state(previous), state({ ...ui, direct: ['button'] }))
  expect(withoutMapping).toEqual(['#entities/member#Cell — 대표 story 연결 삭제'])
  const unlinked = coverageIssues(state(previous), state(ui))
  expect(unlinked).toEqual(['#entities/member#Cell — 직접 story 또는 대표 예시 없음'])
})

test('기존에 깨진 링크가 있어도 남은 대표 연결을 지우면 보고한다', () => {
  const before = { ...ui, direct: ['button'], representative: ['screen'], missingStories: ['old'] }
  const after = { ...before, representative: [] }
  const issues = coverageIssues(state(before), state(after))
  expect(issues).toEqual(['#entities/member#Cell — 대표 story 연결 삭제'])
})

test('공개한 컴포넌트만 검사하며 대표 화면 삭제를 인덱스에서 찾는다', ({ onTestFinished }) => {
  const prefix = join(tmpdir(), 'coverage-test-')
  const root = mkdtempSync(prefix)
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  const web = join(root, 'apps/web')
  const member = join(web, 'src/entities/member')
  mkdirSync(member, { recursive: true })
  writeFileSync(join(web, 'tsconfig.paths.json'), '{"compilerOptions":{}}')
  writeFileSync(
    join(member, 'index.tsx'),
    'export function Cell(){return <b/>}; function Inside(){return <i/>}'
  )
  const links = { '#entities/member#Cell': ['ui-example-guild'] }
  const screen = {
    type: 'story',
    importPath: '../web/src/row.stories.tsx',
    title: 'Screens/길드',
    exportName: '목록',
    id: 'guild--list',
    tags: ['ui-example-guild']
  }
  writeFileSync(join(web, 'src/row.stories.tsx'), 'export const 목록 = {render:()=> <main/>}')
  const present = buildCatalog(root, [screen], links)
  const previous = { catalog: present, entries: [screen] }
  const removed = buildCatalog(root, [], links)
  const issues = coverageIssues(previous, { catalog: removed, entries: [] })
  const registered = coverageIssues(state(), previous)
  expect(registered).toEqual([])
  expect(issues).toContain('#entities/member#Cell — 대표 story 없음 ui-example-guild')
})
