import { mkdtempSync, writeFileSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { expect, test } from 'vitest'
import { buildCatalog, searchCatalog, searchWebScreens } from './ui-catalog.mjs'
import { storyEntries } from './find-ui.mjs'

test('재수출된 두 동명 심벌의 사용처와 story를 나누고 이동한 소스와 새 ID만 보여 준다', ({
  onTestFinished
}) => {
  const prefix = join(tmpdir(), 'ui-catalog-')
  const root = mkdtempSync(prefix)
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
  const first = save('src/entities/character/ItemIcon.tsx', 'export function Item(){return <p/>}')
  save('src/entities/character/index.ts', "export { Item as ItemIcon } from './ItemIcon'")
  save('src/entities/other/index.tsx', 'export function ItemIcon(){return <button/>}')
  const usage =
    "import {ItemIcon as Alias} from '#entities/character';export function Row(){return <><Alias/><Alias/></>}"
  save('src/Row.tsx', usage)
  save('src/Row.test.tsx', usage)
  save('src/Row.fixture.tsx', usage)
  save('src/testing/Mock.tsx', usage)
  save(
    'src/Row.stories.tsx',
    `import {Row} from './Row'
 import {ItemIcon} from '#entities/other'
 export const 장비={render:()=> <Row/>}
 export const Standalone={render:()=> <ItemIcon/>}`
  )
  const story = {
    type: 'story',
    importPath: '../web/src/Row.stories.tsx',
    title: 'Screens/캐릭터 상세'
  }
  const entries = [
    { ...story, id: 'row--wrapped', exportName: '장비', tags: ['ui-example-equipment'] },
    { ...story, id: 'row--standalone', exportName: 'Standalone' }
  ]
  const catalog = buildCatalog(root, entries)
  expect(catalog[0].representative).toEqual(['row--wrapped'])
  expect(catalog[1].representative).toEqual([])
  expect(searchCatalog(catalog, '아이템 아이콘')).toEqual([catalog[0]])
  expect(catalog).toMatchObject([
    {
      name: 'ItemIcon',
      importPath: '#entities/character',
      source: 'apps/web/src/entities/character/ItemIcon.tsx',
      uses: ['apps/web/src/Row.tsx'],
      example: '<ItemIcon/>',
      direct: [],
      indirect: ['row--wrapped']
    },
    {
      name: 'ItemIcon',
      importPath: '#entities/other',
      uses: [],
      direct: ['row--standalone'],
      indirect: []
    }
  ])
  save('src/Row.tsx', usage.replace('<Alias/><Alias/>', '<Alias>Alias</Alias>'))
  expect(buildCatalog(root, entries)[0].example).toBe('<ItemIcon>Alias</ItemIcon>')
  save('src/Row.tsx', usage)
  const board = { ...entries[0], id: 'boards--old', title: 'Boards/이전 시안' }
  expect(buildCatalog(root, [board, ...entries])).toEqual(catalog)
  const reversed = buildCatalog(root, entries.toReversed())
  expect(reversed).toEqual(catalog)
  const next = join(dirname(first), 'New.tsx')
  renameSync(first, next)
  save('src/entities/character/index.ts', "export { Item as ItemIcon } from './New'")
  save(
    'src/Row.stories.tsx',
    "import {Row} from './Row'; export const NewName={render:()=> <Row/>}"
  )
  const updated = buildCatalog(root, [
    { ...entries[0], title: 'Screens/이름 변경', exportName: 'NewName', id: 'new--wrapped' }
  ])
  expect(updated[0].representative).toEqual(['new--wrapped'])
  expect(updated[0].source).toBe('apps/web/src/entities/character/New.tsx')
  expect(updated[0].indirect).toEqual(['new--wrapped'])
  expect(updated[1].direct).toEqual([])
})

test('제품 검색어가 실제 공개 API, JSX 호출자와 Storybook 예시로 연결된다', () => {
  const entries = storyEntries()
  const comparisons = searchWebScreens(entries, '스킬 비교')
  expect(comparisons.map((entry) => entry.id)).toContain('screens-스킬-비교--코드비교')
  expect(comparisons.every((entry) => entry.title.startsWith('Screens/'))).toBe(true)
  expect(searchWebScreens(entries, '조건 검색 첫화면').map((entry) => entry.id)).toEqual([
    'screens-검색--첫화면'
  ])
  expect(searchWebScreens(entries, '아카이브').map((entry) => entry.id)).toContain(
    'screens-아카이브--아카이브'
  )
  const comparison = entries.find((entry) => entry.tags?.includes('ui-example-orb-comparison'))
  expect(comparison?.id).toBeTruthy()
  const catalog = buildCatalog(resolve(import.meta.dirname, '../../..'), entries)
  const loading = searchCatalog(catalog, '상단 로딩 바')
  expect(loading.map(({ name }) => name).toSorted()).toEqual([
    'TopLoadingProvider',
    'useTopLoading'
  ])
  for (const entry of loading) {
    expect(entry.representative).toContain('patterns-상태--목록끝')
  }
  expect(loading.find(({ name }) => name === 'useTopLoading').uses).toContain(
    'apps/web/src/pages/amplify/GoalImpactPanel.tsx'
  )
  const [cell] = searchCatalog(catalog, '모험단 캐릭터 표')
  expect(cell.name).toBe('CharacterCell')
  expect(cell.uses).toContain('apps/web/src/pages/weekly/WeeklyClearTable.tsx')
  expect(cell.indirect).toContain('screens-모험단--모험단')
  expect(cell.representative).toContain('patterns-표--말줄임')
  expect(cell.indirect).toContain('patterns-표--말줄임')
  const [table] = searchCatalog(catalog, 'CharacterComparisonTable')
  expect(table.representative).toContain(comparison.id)
  expect(table.representative).toContain('patterns-표--캐릭터비교표')
  expect(table.direct).toContain('patterns-표--캐릭터비교표')
  const [orb] = searchCatalog(catalog, '보주 선택 카드')
  expect(orb.representative).toContain(comparison.id)
  expect(orb.indirect).toContain(comparison.id)
  const [form] = searchCatalog(catalog, '모험단 이름 검색 폼')
  expect(form.representative).toContain('patterns-모험단-검색--검색전')
  expect(form.direct).toContain('patterns-모험단-검색--검색전')
  const [gate] = searchCatalog(catalog, '인증한 모험단 선택 탭')
  expect(gate.representative).toContain('screens-실험실-숨은-에소찾기--모험단선택')
  expect(gate.indirect).toContain('screens-실험실-숨은-에소찾기--모험단선택')
  const [icon] = searchCatalog(catalog, '아이템 아이콘')
  expect(icon.representative).toContain('components-itemicon--이미지없음')
  expect(icon.direct).toContain('components-itemicon--이미지없음')
  const [lines] = searchCatalog(catalog, '마법부여 부스탯')
  expect(lines.importPath).toBe('#entities/character')
  expect(lines.direct).toContain('components-enchantlines--버퍼')
  expect(searchCatalog(catalog, '카드 최저가')[0].name).toBe('AuctionCardPrice')
  expect(searchCatalog(catalog, '골드 숫자 포맷')[0].name).toBe('goldText')
  expect(icon.representative).toContain('screens-캐릭터-상세--장비')

  const numericInputs = [
    '@dfragon/ui#NumberField',
    '@dfragon/ui#NumericInput',
    '@dfragon/ui#TextFieldNumericInput'
  ]
  const numericFormats = [
    '@dfragon/lib/number-format#formatNumber',
    '@dfragon/lib/number-format#numberFormatter'
  ]
  const importsFor = (query) =>
    searchCatalog(catalog, query).map(({ importPath, name }) => importPath + '#' + name)
  expect(importsFor('숫자 입력')).toEqual(expect.arrayContaining(numericInputs))
  expect(importsFor('숫자 포맷')).toEqual(expect.arrayContaining(numericFormats))
  expect(importsFor('천 단위 쉼표')).toEqual(
    expect.arrayContaining([...numericInputs, ...numericFormats])
  )
}, 30000)
