import { mkdtempSync, writeFileSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { expect, test } from 'vitest'
import { buildCatalog, searchCatalog } from './ui-catalog.mjs'
import { storyEntries } from './find-ui.mjs'

test('재수출된 두 동명 심벌의 사용처와 story를 나누고 이동한 소스와 새 ID만 보여 준다', ({
  onTestFinished
}) => {
  const root = mkdtempSync(join(tmpdir(), 'ui-catalog-'))
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  function save(path, text) {
    const file = join(root, 'apps/web', path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)

    return file
  }
  save(
    'tsconfig.paths.json',
    JSON.stringify({ compilerOptions: { paths: { '#entities/*': ['./src/entities/*'] } } })
  )
  const first = save('src/entities/a/Cell.tsx', 'export function Item(){return <p/>}')
  save('src/entities/a/index.ts', "export { Item as Cell } from './Cell'")
  save('src/entities/b/index.tsx', 'export function Cell(){return <button/>}')
  const usage =
    "import {Cell as Alias} from '#entities/a';export function Row(){return <><Alias/><Alias/></>}"
  save('src/Row.tsx', usage)
  save('src/Row.test.tsx', usage)
  save('src/Row.fixture.tsx', usage)
  save('src/testing/Mock.tsx', usage)
  save(
    'src/Row.stories.tsx',
    `import {Row} from './Row'
 import {Cell} from '#entities/b'
 export const Wrapped={render:()=> <Row/>}
 export const Standalone={render:()=> <Cell/>}`
  )
  const story = { type: 'story', importPath: '../web/src/Row.stories.tsx', title: 'Patterns/행' }
  const entries = [
    { ...story, id: 'row--wrapped', exportName: 'Wrapped' },
    { ...story, id: 'row--standalone', exportName: 'Standalone' }
  ]
  const catalog = buildCatalog(root, entries)
  expect(catalog).toMatchObject([
    {
      name: 'Cell',
      importPath: '#entities/a',
      source: 'apps/web/src/entities/a/Cell.tsx',
      uses: ['apps/web/src/Row.tsx'],
      direct: [],
      indirect: ['row--wrapped']
    },
    { name: 'Cell', importPath: '#entities/b', uses: [], direct: ['row--standalone'], indirect: [] }
  ])
  expect(buildCatalog(root, entries.toReversed())).toEqual(catalog)
  renameSync(first, join(dirname(first), 'New.tsx'))
  save('src/entities/a/index.ts', "export { Item as Cell } from './New'")
  const updated = buildCatalog(root, [{ ...entries[0], id: 'new--wrapped' }])
  expect(updated[0].source).toBe('apps/web/src/entities/a/New.tsx')
  expect(updated[0].indirect).toEqual(['new--wrapped'])
  expect(updated[1].direct).toEqual([])
})

test('제품 검색어가 실제 공개 API, JSX 호출자와 Storybook 예시로 연결된다', () => {
  const catalog = buildCatalog(resolve(import.meta.dirname, '../../..'), storyEntries())
  const [cell] = searchCatalog(catalog, '모험단 캐릭터 표')
  expect(cell.name).toBe('CharacterCell')
  expect(cell.uses).toContain('apps/web/src/pages/weekly/WeeklyClearTable.tsx')
  expect(cell.indirect).toContain('screens-모험단--모험단')
  const [lines] = searchCatalog(catalog, '마법부여 부스탯')
  expect(lines.importPath).toBe('#entities/character')
  expect(lines.direct).toContain('components-enchantlines--버퍼')
  expect(searchCatalog(catalog, '카드 최저가')[0].name).toBe('AuctionCardPrice')
  expect(searchCatalog(catalog, '골드 숫자 포맷')[0].name).toBe('goldText')
  expect(searchCatalog(catalog, '아이템 아이콘')[0].representative).toContain(
    'screens-캐릭터-상세--장비'
  )
}, 30000)
