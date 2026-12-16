import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'
import { boardMetrics, searchMetrics } from './ui-metrics.mjs'

test('같은 보드의 HTML, 정적 치환, 제품 JSX 호출을 story별로 구분한다', ({ onTestFinished }) => {
  const prefix = join(tmpdir(), 'ui-metrics-')
  const root = mkdtempSync(prefix)
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  function save(path, content) {
    const file = join(root, 'apps/web', path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
  save('tsconfig.paths.json', '{"compilerOptions":{}}')
  save('src/Cell.tsx', 'export function Cell(){return <span/>}')
  save(
    '../storybook/src/Helper.tsx',
    "import {Cell} from '../../web/src/Cell'; export function Example(){return <Cell/>}"
  )
  save(
    '../storybook/src/Preview.stories.tsx',
    `
 import image from './image.png'
 import './theme.css'
 import html from './preview.html?raw'
 import {renderToStaticMarkup} from 'react-dom/server'
 import {Example} from './Helper'
 import {Cell} from '../../web/src/Cell'
 export default {component: Cell}
 const markup = renderToStaticMarkup(<Example/>)
 export const Desktop = {render:()=> <Example/>}
 export const Mobile = {args:{html:html.replace('icon',image)}}
 export const Mixed = {args:{html:html.replace('cell',markup)}}
 export const Unknown = {render:()=> <img src={image}/>}
 `
  )
  save(
    'src/Example.stories.tsx',
    "import {Cell} from './Cell'; export const Page={render:()=> <Cell/>}"
  )
  const story = { title: 'Boards/표', type: 'story', importPath: './src/Preview.stories.tsx' }
  const entries = [
    {
      ...story,
      id: 'boards-경매-보주-2697-모험단-표와-카드-가격--desktop',
      exportName: 'Desktop',
      tags: ['ui-reusable']
    },
    { ...story, id: 'mobile', exportName: 'Mobile', tags: ['ui-static'] },
    { ...story, id: 'mixed', exportName: 'Mixed', tags: ['ui-reusable'] },
    { ...story, id: 'unresolved', exportName: 'Unknown' },
    { ...story, id: 'page', exportName: 'Page', importPath: '../web/src/Example.stories.tsx' },
    { ...story, id: 'screen', title: 'Screens/표', exportName: 'Desktop' }
  ]
  const metrics = boardMetrics(root, entries)
  expect(metrics.all.all).toMatchObject({
    html: 1,
    static: 1,
    react: 2,
    review: 1,
    direct: { hits: 2, total: 5, rate: 0.4 }
  })
  expect(metrics.all.reusable.includingStatic).toEqual({ hits: 2, total: 2, rate: 1 })
  expect(metrics.previous.all.react).toBe(1)
  expect(metrics.rows.find((row) => row.id === 'mobile').kind).toBe('html')
  expect(metrics.rows.find((row) => row.id === 'mixed').kind).toBe('static')
  expect(metrics.added.all.direct).toEqual({ hits: 1, total: 4, rate: 0.25 })
  expect(metrics.review).toEqual(['unresolved'])
  expect(boardMetrics(root, entries.toReversed())).toEqual(metrics)
})

test('검색 결과에 기대 심벌이 없으면 같은 검색어의 다른 결과도 실패 목록에 남긴다', () => {
  const result = searchMetrics([
    {
      name: 'CharacterCell',
      importPath: '#widgets/character-table',
      description: '모험단 캐릭터 표'
    },
    { name: 'ItemIcon', importPath: '#entities/other', description: '아이템 아이콘' },
    { name: 'Other', importPath: '#entities/other', description: '마법부여 부스탯' }
  ])
  expect(result.hits).toBe(1)
  expect(result.total).toBe(7)
  expect(result.failures).toHaveLength(6)
  expect(result.failures).toContainEqual({
    query: '마법부여 부스탯',
    expected: '#entities/character#EnchantLines',
    found: ['#entities/other#Other']
  })
})
