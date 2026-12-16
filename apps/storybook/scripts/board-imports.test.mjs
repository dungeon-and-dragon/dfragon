import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'
import { checkBoardImports } from './board-imports.mjs'

function fixture(onTestFinished) {
  const prefix = join(tmpdir(), 'board-imports-')
  const root = mkdtempSync(prefix)
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))

  function write(path, content = 'export {}') {
    const file = join(root, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }

  const paths = { '#widgets/*': ['./src/widgets/*'], '#entities/*': ['./src/entities/*'] }
  write('apps/web/tsconfig.paths.json', JSON.stringify({ compilerOptions: { paths } }))
  write('apps/web/src/widgets/table/index.ts')
  write('apps/web/src/widgets/table/ui/Cell.tsx')
  write('apps/web/src/entities/item/ui/Icon.tsx')
  write('apps/web/src/entities/item/api/item.fixture.ts')
  write('apps/web/src/entities/item/detail/api/item.handlers.ts')

  return { root, write }
}

test('보드와 보조 파일에서 alias와 상대 경로로 내부 구현을 가져오면 공개 경로를 안내한다', ({
  onTestFinished
}) => {
  const { root, write } = fixture(onTestFinished)
  write(
    'apps/storybook/src/boards/demo.stories.tsx',
    [
      "import '../helper'",
      "import type { Props } from '#widgets/table/ui/Cell'",
      "const Icon = import('../../../web/src/entities/item/ui/Icon')"
    ].join('\n')
  )
  write('apps/storybook/src/helper.ts', "export * from '#entities/item/ui/Icon'")

  expect(checkBoardImports(root)).toEqual([
    expect.stringContaining('demo.stories.tsx:2 #widgets/table/ui/Cell 대신 #widgets/table'),
    expect.stringContaining(
      'demo.stories.tsx:3 ../../../web/src/entities/item/ui/Icon 대신 #entities/item'
    ),
    expect.stringContaining('helper.ts:1 #entities/item/ui/Icon 대신 #entities/item')
  ])
})

test('공개 API, API fixture와 handler, 보드 내부 조합과 예시 문구를 허용한다', ({
  onTestFinished
}) => {
  const { root, write } = fixture(onTestFinished)
  write('apps/storybook/src/boards/Local.tsx')
  write(
    'apps/storybook/src/boards/demo.stories.tsx',
    `
    import './Local'
    import '#widgets/table'
    import '../../../web/src/widgets/table/index'
    import '#entities/item/api/item.fixture'
    import '#entities/item/detail/api/item.handlers'
    const example = <code>import '#widgets/table/ui/Cell'</code>
  `
  )

  expect(checkBoardImports(root)).toEqual([])
})

test('Storybook 보드는 웹 슬라이스의 공개 API를 사용한다', () => {
  const root = join(import.meta.dirname, '../../..')
  expect(checkBoardImports(root)).toEqual([])
})

test('검사할 보드 파일이 없으면 검사 성공으로 처리하지 않는다', ({ onTestFinished }) => {
  const { root } = fixture(onTestFinished)
  expect(() => checkBoardImports(root)).toThrow('검사할 Storybook 보드 소스가 없습니다.')
})
