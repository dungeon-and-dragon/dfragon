import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { buildCatalog, searchCatalog, searchWebScreens } from './ui-catalog.mjs'

const directory = resolve(import.meta.dirname, '..')
export function storyEntries() {
  const prefix = join(tmpdir(), 'dfragon-ui-')
  const temp = mkdtempSync(prefix)
  try {
    const output = join(temp, 'index.json')
    const manifest = fileURLToPath(import.meta.resolve('storybook/package.json'))
    const { bin } = JSON.parse(readFileSync(manifest, 'utf8'))
    const cli = resolve(dirname(manifest), bin)
    execFileSync(
      process.execPath,
      [cli, 'index', '--disable-telemetry', '--quiet', '--loglevel', 'silent', '-o', output],
      { cwd: directory }
    )

    const { entries } = JSON.parse(readFileSync(output, 'utf8'))

    return Object.values(entries)
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const query = args.filter((arg) => arg !== '--json').join(' ')
  const entries = storyEntries()
  const catalog = buildCatalog(resolve(directory, '../..'), entries)
  const matches = searchCatalog(catalog, query)
  if (args.includes('--json')) {
    console.log(JSON.stringify(matches, null, 2))
  } else {
    const labels = new Map(entries.map((entry) => [entry.id, entry.title + '/' + entry.name]))
    const screens = searchWebScreens(entries, query)
    for (const { id, importPath } of screens.slice(0, 3)) {
      console.log('웹 화면', labels.get(id), 'http://localhost:6006/?path=/story/' + id)
      console.log('story', importPath)
    }
    for (const match of matches) {
      console.log(match.name, match.description)
      console.log('import { ' + match.name + " } from '" + match.importPath + "'")
      console.log('구현', match.source)
      if (match.example) {
        console.log('사용 예시', match.example)
      }
      console.log('웹 사용 파일', match.uses.length, ...match.uses)
      for (const [group, ids] of [
        ['대표', match.representative],
        ['직접', match.direct],
        ['간접 후보', match.indirect]
      ]) {
        for (const id of ids.slice(0, 3)) {
          console.log(group, labels.get(id), 'http://localhost:6006/?path=/story/' + id)
        }
      }
      console.log()
    }
    if (matches.length === 0 && screens.length === 0) {
      console.log('일치하는 공용 UI가 없습니다.')
    }
  }
}
