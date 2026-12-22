// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { RootDocument } from './RootDocument'

const require = createRequire(resolve('package.json'))
const themeCss = readFileSync(require.resolve('@dfragon/design/theme.css'), 'utf8')
const OUTER_COLOR_PATTERN = /--color-web-outer:\s*(#[0-9a-f]{6});/u

vi.mock('@tanstack/react-router', () => ({
  HeadContent: () => null,
  Scripts: () => null
}))

it('SSR 문서가 브라우저 UI와 페이지에 같은 라이트 테마를 적용한다', () => {
  const markup = renderToStaticMarkup(
    <RootDocument>
      <main />
    </RootDocument>
  )

  const document = new DOMParser().parseFromString(markup, 'text/html')
  const themeColors = document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
  const [themeColor] = themeColors

  expect(document.documentElement.dataset).toMatchObject({
    theme: 'public-web',
    colorMode: 'light'
  })
  expect(document.head.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe(
    'only light'
  )
  expect(themeColors).toHaveLength(1)
  expect(themeColor.getAttribute('media')).toBeNull()
  expect(themeColor.content).toBe(OUTER_COLOR_PATTERN.exec(themeCss)?.[1])
  expect(markup).not.toContain('dfragon:color-mode')
})
