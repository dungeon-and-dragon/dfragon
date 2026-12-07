import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { build } from 'vite'
import { CSS_TARGET } from '../css-target.ts'

const TOKEN_PATTERN = /--color-canvas:\s*light-dark\(/
const LOWERED_PATTERN = /--lightningcss-(?:light|dark)/

test('배포용 CSS 빌드는 요소마다 색 모드를 바꿀 수 있게 light-dark()를 그대로 둔다', async () => {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      cssTarget: CSS_TARGET,
      rolldownOptions: { input: fileURLToPath(new URL('../theme.css', import.meta.url)) }
    }
  })
  const stylesheet = result.output.find((file) => {
    return file.fileName.endsWith('.css')
  })
  const css = String(stylesheet.source)

  assert.match(css, TOKEN_PATTERN)
  assert.doesNotMatch(css, LOWERED_PATTERN)
})
