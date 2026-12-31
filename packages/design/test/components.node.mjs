import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { test } from 'node:test'

const VARIABLE_DEFINITION_PATTERN = /(--[a-z0-9-]+)\s*:/g
const VARIABLE_REFERENCE_PATTERN = /var\((--[a-z0-9-]+)/g
const IMPORT_PATTERN = /@import '\.\/components\/([^']+)'/g
// Base UI가 positioner, popup, 탭 indicator에 붙이는 변수와 격자 목록의 열 수는 컴포넌트가 실행 중에 정한다.
const RUNTIME_VARIABLES = new Set([
  '--anchor-width',
  '--collapsible-panel-height',
  '--available-height',
  '--active-tab-left',
  '--active-tab-width',
  '--listbox-columns',
  '--drawer-swipe-movement-y'
])
const REDUCED_MOTION_RULE_START = '@media (prefers-reduced-motion: reduce) {'
const COARSE_POINTER_RULE_START = '@media (pointer: coarse) {'
const COLOR_LITERAL_PATTERN = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch)\(/i
const TRANSPARENT_STATUS_BACKGROUND_PATTERN = /--status-bg:[^;]*transparent/
const CENTERED_LOADING_SEGMENT_PATTERN =
  /\.loading-line > span \{[^}]*left: calc\(50% - 16px\);[^}]*width: 32px;/
const CENTERED_SHORT_LOADING_SEGMENT_PATTERN =
  /\.loading-line-sm > span \{[^}]*left: calc\(50% - 8px\);[^}]*width: 16px;/

const componentsDirectory = new URL('../components/', import.meta.url)
const theme = await readFile(new URL('../theme.css', import.meta.url), 'utf8')
const entry = await readFile(new URL('../components.css', import.meta.url), 'utf8')
const componentFiles = (await readdir(componentsDirectory)).filter((file) => file.endsWith('.css'))
const components = await Promise.all(
  componentFiles.map(async (file) => {
    const source = await readFile(new URL(file, componentsDirectory), 'utf8')

    return { file, source }
  })
)

function namesOf(source, pattern) {
  return new Set([...source.matchAll(pattern)].map((match) => match[1]))
}

const themeNames = namesOf(theme, VARIABLE_DEFINITION_PATTERN)

test('components.css는 components 폴더의 CSS를 모두 하나씩 불러온다', () => {
  const imported = [...entry.matchAll(IMPORT_PATTERN)].map((match) => match[1])

  assert.deepEqual([...imported].sort(), [...componentFiles].sort())
})

test('컴포넌트 CSS는 theme.css, 같은 파일, 실행 중에 붙는 변수만 읽는다', () => {
  for (const { file, source } of components) {
    const localNames = namesOf(source, VARIABLE_DEFINITION_PATTERN)
    const unknown = [...namesOf(source, VARIABLE_REFERENCE_PATTERN)].filter(
      (name) => !themeNames.has(name) && !localNames.has(name) && !RUNTIME_VARIABLES.has(name)
    )

    assert.deepEqual(unknown, [], file)
  }
})

test('컴포넌트 CSS는 색 값을 직접 적지 않는다', () => {
  for (const { file, source } of components) {
    assert.doesNotMatch(source, COLOR_LITERAL_PATTERN, file)
  }
})

function componentRule(file, selector) {
  const { source } = components.find((component) => component.file === file)
  const start = source.indexOf(`\n${selector} {`)
  assert.notEqual(start, -1, selector)

  return source.slice(start, source.indexOf('}', start))
}

test('사각형은 스쿼클로 그리고 상태 점은 원을 유지한다', async () => {
  const base = await readFile(new URL('../base.css', import.meta.url), 'utf8')
  const globalSquircle = /\n\*,\s*::before,\s*::after\s*\{\s*corner-shape: squircle;/
  const roundedFull = /\.rounded-full\s*\{\s*corner-shape: round;/
  const circleRadius = /border-radius: 50%;/
  const roundShape = /corner-shape: round;/

  assert.match(base, globalSquircle)
  assert.match(base, roundedFull)

  const dot = componentRule('status.css', '.status-dot')
  assert.match(dot, circleRadius)
  assert.match(dot, roundShape)
})

test('버튼과 상태 칩의 아이콘은 같은 속도로 회전한다', () => {
  const spin = /animation: var\(--animate-spin\);/
  assert.match(componentRule('button.css', '.btn-spinner'), spin)
  assert.match(componentRule('status.css', '.status-spinner'), spin)
})

test('컴포넌트는 역할에 맞는 모서리 토큰을 쓴다', () => {
  const portraitCornerOverride = /border-radius|corner-shape/

  for (const [file, selector, role] of [
    ['badge.css', '.badge', 'badge'],
    ['checkbox.css', '.checkbox', 'badge'],
    ['status.css', '.status-chip', 'badge'],
    ['switch.css', '.switch-thumb', 'badge'],
    ['switch.css', '.switch', 'control'],
    ['chip.css', '.chip', 'control'],
    ['popover.css', '.popover', 'panel'],
    ['listbox.css', '.listbox', 'panel'],
    ['listbox.css', '.listbox-item', 'control'],
    ['tooltip.css', '.tooltip', 'badge'],
    ['tooltip.css', ':root .tooltip:has(> :is(.tooltip-card, .tooltip-portrait))', 'panel'],
    ['display.css', '.portrait', 'portrait']
  ]) {
    const rule = componentRule(file, selector)
    assert.ok(rule.includes(`border-radius: var(--radius-${role});`), selector)
  }

  for (const size of ['sm', 'md', 'lg']) {
    const rule = componentRule('display.css', `.portrait-${size}`)
    assert.doesNotMatch(rule, portraitCornerOverride)
  }
})

test('상태 칩 면은 행 바탕이 비치지 않게 transparent와 섞지 않는다', async () => {
  const status = await readFile(new URL('status.css', componentsDirectory), 'utf8')

  assert.doesNotMatch(status, TRANSPARENT_STATUS_BACKGROUND_PATTERN)
})

test('동작 줄이기에서 상태 칩 점과 spinner의 움직임을 끈다', async () => {
  const status = await readFile(new URL('status.css', componentsDirectory), 'utf8')
  const reducedRules = status.slice(status.indexOf(REDUCED_MOTION_RULE_START))

  for (const selector of [".status-chip[data-tone='success'] .status-dot", '.status-spinner']) {
    const rule = reducedRules.slice(reducedRules.indexOf(`${selector} {`))
    assert.notEqual(reducedRules.indexOf(`${selector} {`), -1, selector)
    assert.match(rule.slice(0, rule.indexOf('}')), /animation:\s*none/, selector)
  }
})

test('display.css는 표시 클래스 selector를 모두 정의한다', () => {
  const display = components.find(({ file }) => file === 'display.css').source

  for (const name of [
    'num',
    'label',
    'stat',
    'stat-label',
    'stat-value',
    'portrait',
    'portrait-sm',
    'portrait-md',
    'portrait-lg',
    'link',
    'skeleton',
    'skeleton-text',
    'skeleton-text-xs'
  ]) {
    assert.match(display, new RegExp(`\\.${name}\\s*[,{]`), name)
  }
})

test('base.css는 dl, dd의 기본 margin을 지운다', async () => {
  const base = await readFile(new URL('../base.css', import.meta.url), 'utf8')

  assert.match(base, /dl,\s*dd\s*\{\s*margin:\s*0;/)
})

test('state.css는 상태 자리와 로딩 막대 selector를 모두 정의한다', () => {
  const state = components.find(({ file }) => file === 'state.css').source

  for (const name of ['state', 'state-error', 'state-pending', 'loading-line', 'loading-line-sm']) {
    assert.match(state, new RegExp(`\\.${name}\\s*[,{]`), name)
  }
})

test('상단 막대만 4px 높이와 로고 색을 쓰고 본문 막대는 2px로 유지한다', () => {
  const line = componentRule('state.css', '.loading-line')
  const viewport = componentRule('state.css', '.loading-line-viewport')
  const segment = componentRule('state.css', '.loading-line-viewport > span')

  assert.ok(line.includes('height: 2px;'))
  assert.ok(viewport.includes('height: 4px;'))
  assert.ok(segment.includes('background-color: var(--color-top-loading);'))
  assert.ok(theme.includes('--color-top-loading: #e63c34;'))
})

test('로딩 막대의 진행 조각은 움직이지 않을 때 막대 가운데에 있다', () => {
  const state = components.find(({ file }) => file === 'state.css').source

  assert.match(state, CENTERED_LOADING_SEGMENT_PATTERN)
  assert.match(state, CENTERED_SHORT_LOADING_SEGMENT_PATTERN)
})

test('작은 컨트롤의 누르는 영역 pseudo-element는 pointer: coarse에만 있다', () => {
  const expanded = [
    ['chip.css', '.chip:not(.chip-md)'],
    ['button.css', '.btn-sm'],
    ['icon-button.css', '.icon-btn-sm'],
    ['select.css', '.select-2xs']
  ]

  for (const [file, selector] of expanded) {
    const { source } = components.find((component) => component.file === file)
    const [fine, coarse] = source.split(COARSE_POINTER_RULE_START)

    assert.ok(
      coarse?.includes(`${selector}::before {`),
      `${file}의 ${selector}::before가 pointer: coarse 안에 있어야 한다`
    )
    assert.ok(
      !fine.includes(`${selector}::before`),
      `${file}의 ${selector}::before가 pointer: coarse 밖에 없어야 한다`
    )
  }
})

test('동작 줄이기에서 버튼 spinner를 끄고 로딩 줄은 동작을 허용할 때만 움직인다', () => {
  const button = components.find(({ file }) => file === 'button.css').source
  const state = components.find(({ file }) => file === 'state.css').source

  const stoppedSpinner =
    /@media \(prefers-reduced-motion: reduce\) \{\s*\.btn-spinner \{\s*animation: none;/
  const allowedLoadingLine =
    /@media \(prefers-reduced-motion: no-preference\) \{[^}]*animation: loading-line-pass /

  assert.match(button, stoppedSpinner)
  assert.match(state, allowedLoadingLine)
})

test('Select 화살표는 회전하고 위쪽 팝업은 아래에서 출발한다', () => {
  const open = componentRule('select.css', '.select[data-popup-open] .select-icon')

  assert.ok(open.includes('transform: rotate(180deg)'))
  for (const name of ['popover', 'listbox']) {
    const styles = ':is([data-starting-style], [data-ending-style])'
    const normal = componentRule(`${name}.css`, `.${name}${styles}`)
    const top = componentRule(`${name}.css`, `.${name}[data-side='top']${styles}`)

    assert.ok(normal.includes('translateY(calc(-1 * var(--motion-offset-popover)))'))
    assert.ok(top.includes('translateY(var(--motion-offset-popover))'))
  }
})
