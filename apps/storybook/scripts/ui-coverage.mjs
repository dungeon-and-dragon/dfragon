import { execFileSync } from 'node:child_process'
import { globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { loadCsf } from 'storybook/internal/csf-tools'
import ts from 'typescript-compiler-api'
import { buildCatalog } from './ui-catalog.mjs'
import { storyEntries } from './find-ui.mjs'

const maxArchiveBytes = 32 * 1024 * 1024
const sources = ['apps/web/src', 'apps/internal/src', 'apps/storybook/src', 'packages/ui/src']
const exempt = /(?:Provider|Context)$/u
const eligible = /^(?:Components|Patterns|Screens)\//u
const group = /^Components\//u

function coverage(catalog, entries) {
  const labels = new Map(entries.map(({ id, title }) => [id, title]))
  const gaps = new Map()
  for (const item of catalog) {
    const { name, importPath, direct, representative, missingStories } = item
    if (exempt.test(name) || importPath.startsWith('#shared/lib/')) {
      continue
    }
    const key = importPath + '#' + name
    const reasons = [...missingStories].map((story) => '대표 story 없음 ' + story)
    if (importPath === '@dfragon/ui') {
      if (!direct.some((id) => group.test(labels.get(id)))) {
        reasons.push('Components 직접 story 없음')
      }
    } else if (![...direct, ...representative].some((id) => eligible.test(labels.get(id)))) {
      reasons.push('직접 story 또는 대표 예시 없음')
    }
    gaps.set(key, { reasons, count: representative.length })
  }

  return gaps
}

export function coverageIssues(previous, current) {
  const before = coverage(previous.catalog, previous.entries)
  const issues = []
  for (const [symbol, { reasons, count }] of coverage(current.catalog, current.entries)) {
    const previousItem = before.get(symbol)
    const added = reasons.filter((reason) => !previousItem?.reasons.includes(reason))
    if (previousItem && count < previousItem.count && added.length === 0) {
      added.push('대표 story 연결 삭제')
    }
    for (const reason of added) {
      issues.push(symbol + ' — ' + reason)
    }
  }

  return issues
}

// 기준 커밋의 스크립트를 실행하지 않고 명시한 대표 링크만 읽는다.
function previousExamples(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest)
  const mappings = {}
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) {
      continue
    }
    for (const declaration of statement.declarationList.declarations) {
      if (declaration.name.getText(source) !== 'examples') {
        continue
      }
      for (const property of declaration.initializer.properties) {
        mappings[property.name.text] = property.initializer.elements.map((element) => {
          if (element.text.includes('/')) {
            return 'ui-example-' + element.text
          }

          return element.text
        })
      }
    }
  }

  return mappings
}

function baseline(root, base) {
  const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: maxArchiveBytes })
  const commit = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}')
    .toString()
    .trim()
  const prefix = join(tmpdir(), 'ui-coverage-')
  const dir = mkdtempSync(prefix)
  try {
    const files = git(
      'archive',
      commit,
      '--',
      'apps/web/tsconfig.paths.json',
      ...sources.flatMap((path) => [path + '/*.ts', path + '/*.tsx'])
    )
    execFileSync('tar', ['-xf', '-', '-C', dir], { input: files })
    const directory = join(dir, 'apps/storybook')
    const entries = []
    for (const path of globSync(
      sources.map((path) => path + '/**/*.stories.tsx'),
      { cwd: dir }
    )) {
      const fileName = join(dir, path)
      const text = readFileSync(fileName, 'utf8')
      const csf = loadCsf(text, { fileName, makeTitle: (title) => title }).parse()
      const importPath = relative(directory, fileName)
      for (const input of csf.indexInputs) {
        const legacy = input.title + '/' + input.exportName
        const tags = [...input.tags, 'ui-example-' + legacy]
        entries.push({ ...input, importPath, id: input.__id, tags })
      }
    }
    const config = 'apps/storybook/scripts/ui-catalog.mjs'
    const hasConfig = git('ls-tree', commit, '--', config).length > 0
    const examples = hasConfig
      ? previousExamples(config, git('show', commit + ':' + config).toString())
      : {}
    const catalog = buildCatalog(dir, entries, examples)

    return { entries, catalog }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '../../..')
  const previous = baseline(root, process.argv[2] ?? 'origin/main')
  const entries = storyEntries()
  const catalog = buildCatalog(root, entries)
  const issues = coverageIssues(previous, { entries, catalog })
  for (const issue of issues) {
    console.error(issue)
  }
  if (issues.length) {
    process.exitCode = 1
  } else {
    console.log('새로 누락된 UI story가 없습니다.')
  }
}
