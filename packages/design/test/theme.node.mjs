import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { compiledUtilities } from '../scripts/tailwind.mjs'

const VARIABLE_DEFINITION_PATTERN = /(--[a-z0-9-]+)\s*:/g
const VARIABLE_REFERENCE_PATTERN = /var\((--[a-z0-9-]+)\)/g
const PUBLIC_WEB_THEME_RULE = ":root[data-theme='public-web'] {"
const PUBLIC_WEB_BODY_RULE = ":root[data-theme='public-web'] body {"
const LIGHT_ONLY_SCHEME_PATTERN = /^\s*color-scheme:\s*only light;$/m
const WEB_BODY_BACKGROUND_PATTERN = /^\s*background:\s*var\(--color-web-outer\);$/m
const CANVAS_COLOR_PATTERN =
  /^\s*--color-canvas:\s*light-dark\(var\(--gray-0\), var\(--gray-950\)\);$/m
const PUBLIC_WEB_LAYOUT_TOKENS = {
  '--content-prose-max-width': '720px',
  '--layout-max-width': '1440px',
  '--layout-min-pc-width': '1280px'
}
const PUBLIC_WEB_TYPE_TOKENS = {
  '--text-2xs': '--text-xs',
  '--text-2xs--line-height': '--text-xs--line-height',
  '--text-base': '--text-sm',
  '--text-base--line-height': '--text-sm--line-height',
  '--font-weight-medium': '--font-weight-normal',
  '--font-weight-bold': '--font-weight-semibold'
}
const PUBLIC_WEB_ROLE_NAMES = [
  '--color-surface',
  '--color-inset',
  '--color-control',
  '--color-control-hover',
  '--color-line',
  '--color-line-strong',
  '--color-line-tooltip',
  '--color-line-input',
  '--color-signal',
  '--color-signal-hover',
  '--color-card-control',
  '--color-card-control-hover',
  '--color-card-border',
  '--color-card-signal',
  '--color-fg-subtle',
  '--color-fg-placeholder',
  '--color-fg-success',
  '--color-fg-danger',
  '--color-fg-warning',
  '--color-score-dealer',
  '--color-score-buffer',
  '--color-game-fame',
  '--color-game-enchant',
  '--color-rarity-rare',
  '--color-chart-label-1',
  '--color-chart-label-3',
  '--color-chart-label-5',
  '--color-chart-label-8'
]
const REDUCED_MOTION_RULE_START = '@media (prefers-reduced-motion: reduce) {'
const CANVAS_BACKGROUND_UTILITY_PATTERN =
  /\.bg-canvas\s*\{\s*background-color:\s*var\(--color-canvas\)/
const MUTED_TEXT_UTILITY_PATTERN = /\.text-fg-muted\s*\{\s*color:\s*var\(--color-fg-muted\)/
const DEFAULT_RED_UTILITY_PATTERN = /\.bg-red-500/
const DEFAULT_GRAY_UTILITY_PATTERN = /\.bg-gray-500/
const BODY_TEXT_UTILITY_PATTERN =
  /\.text-sm\s*\{\s*font-size:\s*var\(--text-sm\);\s*line-height:\s*var\(--tw-leading, var\(--text-sm--line-height\)\)/
const SEMIBOLD_UTILITY_PATTERN = /\.font-semibold\s*\{/
const SANS_FONT_UTILITY_PATTERN = /\.font-sans\s*\{/
const RADIUS_STEPS = {
  badge: ['6px', '10px'],
  icon: ['7px', '13px'],
  control: ['10px', '18px'],
  panel: ['16px', '28px'],
  portrait: ['20%', '40%']
}
const NARROW_SCREEN_VARIANT_PATTERN = /@media \(width < 600px\)\s*\{\s*\.max-sm\\:hidden/
const MIDDLE_SCREEN_VARIANT_PATTERN = /@media \(width < 900px\)\s*\{\s*\.max-md\\:hidden/
const WIDE_SCREEN_VARIANT_PATTERN = /@media \(width >= 900px\)\s*\{\s*\.md\\:hidden/
const FONT_FACE_PATTERN =
  /@font-face\s*\{[^}]*url\('\.\/fonts\/([^']+)'\)[^}]*font-weight:\s*(\d+);[^}]*\}/g
const FONT_FILE_WEIGHT_PATTERN = /-(Regular|Medium|SemiBold|Bold)\.woff2$/
const WEAK_TOKEN_PATTERN = /(--color-[a-z-]+-weak):\s*light-dark\(([^,]+),\s*([^)]+)\)/g
const OPAQUE_HEX_PATTERN = /^#[0-9a-f]{6}$/
const FOCUS_OUTLINE_PATTERN = /outline:\s*2px solid var\(--color-signal\);/
const PANEL_SHADOW_PATTERN = /--shadow-panel:\s*0 1px 2px rgb\(16 18 24 \/ 6%\);/
const FONT_FILE_WEIGHTS = { Regular: '400', Medium: '500', SemiBold: '600', Bold: '700' }

const theme = await readFile(new URL('../theme.css', import.meta.url), 'utf8')
const base = await readFile(new URL('../base.css', import.meta.url), 'utf8')

function block(css, start) {
  const index = css.indexOf(`\n${start}`)
  assert.notEqual(index, -1, start)
  const end = css.indexOf('\n}', index)

  return css.slice(index + 1, end)
}

function focusVisibleBlock(css, utility) {
  const start = css.indexOf(`.${utility} {`)
  assert.notEqual(start, -1, utility)
  const focused = css.indexOf(':focus-visible', start)
  assert.notEqual(focused, -1, utility)

  return css.slice(focused, css.indexOf('}', focused))
}

function definedNames(source) {
  return [...source.matchAll(VARIABLE_DEFINITION_PATTERN)].map((match) => match[1])
}

const themeNames = definedNames(block(theme, '@theme static {'))
const primitiveNames = definedNames(block(theme, ':root {'))
const definedThemeNames = [...themeNames, ...primitiveNames]

test('theme.css의 공용 변수는 한 번만 정의한다', () => {
  assert.equal(new Set(definedThemeNames).size, definedThemeNames.length)
})

test('공개 웹은 흰 canvas와 전용 외곽 배경을 쓰고 라이트로 고정한다', () => {
  const scope = block(theme, PUBLIC_WEB_THEME_RULE)
  const scopedNames = definedNames(scope)
  const webOnlyNames = scopedNames.filter((name) => !definedThemeNames.includes(name))

  assert.match(scope, LIGHT_ONLY_SCHEME_PATTERN)
  assert.match(block(theme, PUBLIC_WEB_BODY_RULE), WEB_BODY_BACKGROUND_PATTERN)
  assert.match(block(theme, '@theme static {'), CANVAS_COLOR_PATTERN)
  assert.match(scope, /--color-web-pale:\s*var\(--color-web-outer\);/)
  assert.match(scope, /--color-web-sidebar:\s*var\(--color-canvas\);/)
  assert.ok(!scopedNames.includes('--color-canvas'))
  assert.deepEqual(webOnlyNames.toSorted(), [
    '--color-web-outer',
    '--color-web-pale',
    '--color-web-sidebar',
    ...Object.keys(PUBLIC_WEB_LAYOUT_TOKENS)
  ])
  assert.equal(new Set(scopedNames).size, scopedNames.length)

  for (const name of PUBLIC_WEB_ROLE_NAMES) {
    assert.ok(scopedNames.includes(name), name)
  }

  for (const name of scopedNames) {
    assert.ok(
      name.startsWith('--color-') ||
        Object.hasOwn(PUBLIC_WEB_TYPE_TOKENS, name) ||
        Object.hasOwn(PUBLIC_WEB_LAYOUT_TOKENS, name),
      name
    )
  }
  for (const [name, value] of Object.entries(PUBLIC_WEB_LAYOUT_TOKENS)) {
    assert.ok(scope.includes(`${name}: ${value};`), name)
  }
  for (const [, name] of scope.matchAll(VARIABLE_REFERENCE_PATTERN)) {
    assert.ok(scopedNames.includes(name) || definedThemeNames.includes(name), name)
  }
})

test('공개 웹은 보조 글자와 본문 크기, 기본과 강조 굵기의 기존 토큰을 공유한다', () => {
  const scope = block(theme, PUBLIC_WEB_THEME_RULE)
  const body = block(theme, PUBLIC_WEB_BODY_RULE)

  assert.match(body, /font-size:\s*var\(--text-sm\);/)
  assert.match(body, /font-weight:\s*var\(--font-weight-normal\);/)
  for (const [name, reference] of Object.entries(PUBLIC_WEB_TYPE_TOKENS)) {
    assert.ok(scope.includes(`${name}: var(${reference});`), name)
  }
})

test('옅은 면 토큰은 행 바탕과 섞이지 않게 라이트, 다크 모두 불투명 색이다', () => {
  const weakTokens = [...theme.matchAll(WEAK_TOKEN_PATTERN)]

  assert.notEqual(weakTokens.length, 0)

  for (const [, name, light, dark] of weakTokens) {
    assert.match(light, OPAQUE_HEX_PATTERN, name)
    assert.match(dark, OPAQUE_HEX_PATTERN, name)
  }
})

test('reduced-motion은 theme.css에 있는 변수만 바꾼다', () => {
  const overrides = definedNames(block(theme, REDUCED_MOTION_RULE_START))
  const unknown = overrides.filter((name) => {
    const isUnknown = !themeNames.includes(name)

    return isUnknown
  })
  assert.deepEqual(unknown, [])
})

test('reduced-motion에서 컴파일한 전환 시간을 모두 0으로 둔다', async () => {
  const durations = definedThemeNames.filter((name) => {
    const isDuration = name.startsWith('--duration-')

    return isDuration
  })

  const hasDurations = durations.length > 0
  assert.ok(hasDurations)
  const css = await compiledUtilities(['duration-hover', 'duration-state'])
  const reduced = block(css, REDUCED_MOTION_RULE_START)

  for (const name of durations) {
    assert.match(reduced, new RegExp(`${name}:\\s*0ms;`), name)
  }
})

test('기본은 시스템 설정을 따르고 고른 모드는 color-scheme만 고정한다', () => {
  assert.match(block(base, ':root {'), /^\s*color-scheme:\s*light dark;$/m)
  for (const colorMode of ['light', 'dark']) {
    const chosen = block(base, `:root[data-color-mode='${colorMode}'] {`)
    assert.match(chosen, new RegExp(`^\\s*color-scheme:\\s*${colorMode};$`, 'm'))
    assert.deepEqual(definedNames(chosen), [])
  }
})

test('색 utility는 theme.css의 토큰으로만 만든다', async () => {
  const css = await compiledUtilities(['bg-canvas', 'text-fg-muted', 'bg-red-500', 'bg-gray-500'])
  assert.match(css, CANVAS_BACKGROUND_UTILITY_PATTERN)
  assert.match(css, MUTED_TEXT_UTILITY_PATTERN)
  assert.doesNotMatch(css, DEFAULT_RED_UTILITY_PATTERN)
  assert.doesNotMatch(css, DEFAULT_GRAY_UTILITY_PATTERN)
})

test('스쿼클을 지원하면 다섯 모서리 토큰의 반경을 키운다', () => {
  const fallback = block(theme, '@theme static {')
  const squircle = block(theme, '@supports (corner-shape: squircle) {')
  const rootSelector = /\{\s*:root\s*\{/
  const names = Object.keys(RADIUS_STEPS)
    .map((role) => `--radius-${role}`)
    .sort()

  const fallbackNames = definedNames(fallback).filter((name) => name.startsWith('--radius-'))
  assert.deepEqual(fallbackNames.sort(), names)
  assert.deepEqual(definedNames(squircle).sort(), names)
  assert.match(squircle, rootSelector)

  for (const [role, [round, supported]] of Object.entries(RADIUS_STEPS)) {
    assert.ok(fallback.includes(`--radius-${role}: ${round};`), role)
    assert.ok(squircle.includes(`--radius-${role}: ${supported};`), role)
  }
})

test('모서리 utility는 역할별 토큰을 쓰고 기본 단계를 만들지 않는다', async () => {
  const roles = Object.keys(RADIUS_STEPS)
  const defaults = ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl']
  const css = await compiledUtilities([...roles, ...defaults].map((role) => `rounded-${role}`))

  for (const role of roles) {
    const rule = new RegExp(
      `\\.rounded-${role}\\s*\\{\\s*border-radius: var\\(--radius-${role}\\);`
    )

    assert.match(css, rule)
  }

  for (const step of defaults) {
    assert.ok(!css.includes(`.rounded-${step} {`), step)
  }
})

test('글자, breakpoint, 곡선 utility는 theme.css의 단계로만 만든다', async () => {
  const css = await compiledUtilities([
    'text-sm',
    'font-semibold',
    'font-sans',
    'max-sm:hidden',
    'max-md:hidden',
    'md:hidden',
    'text-lg',
    'font-thin',
    'font-serif',
    'font-mono',
    'lg:hidden',
    'leading-tight',
    'tracking-wide',
    'ease-in'
  ])
  assert.match(css, BODY_TEXT_UTILITY_PATTERN)
  assert.match(css, SEMIBOLD_UTILITY_PATTERN)
  assert.match(css, SANS_FONT_UTILITY_PATTERN)
  assert.match(css, NARROW_SCREEN_VARIANT_PATTERN)
  assert.match(css, MIDDLE_SCREEN_VARIANT_PATTERN)
  assert.match(css, WIDE_SCREEN_VARIANT_PATTERN)
  const defaultSteps = [
    'text-lg',
    'font-thin',
    'font-serif',
    'font-mono',
    'lg\\\\:hidden',
    'leading-tight',
    'tracking-wide',
    'ease-in'
  ]
  for (const name of defaultSteps) {
    assert.doesNotMatch(css, new RegExp(`\\.${name}\\s*\\{`), name)
  }
})

test('크기 토큰은 높이, 폭 utility만 만들고 간격 utility는 만들지 않는다', async () => {
  const sizeUtilities = ['h-control-md', 'min-h-row', 'h-topbar', 'w-page', 'min-w-page']
  const leakedUtilities = ['p-control-md', 'gap-row', 'w-control-md', 'h-page']
  const css = await compiledUtilities([...sizeUtilities, ...leakedUtilities])

  for (const name of sizeUtilities) {
    assert.match(css, new RegExp(`\\.${name}\\s*\\{`), name)
  }
  for (const name of leakedUtilities) {
    assert.doesNotMatch(css, new RegExp(`\\.${name}\\s*\\{`), name)
  }
})

test('간격과 컨테이너 폭 utility는 theme.css의 단계로만 만든다', async () => {
  const stepUtilities = ['p-0', 'gap-1', 'mt-3', 'px-6', 'size-4', 'min-h-12', 'leading-8', 'w-16']
  const closedUtilities = ['p-5', 'gap-1.5', 'w-22', 'h-11', 'size-7', 'leading-5', 'max-w-sm']
  const css = await compiledUtilities([...stepUtilities, ...closedUtilities])

  for (const name of stepUtilities) {
    assert.ok(css.includes(`.${name} {`), name)
  }

  for (const name of closedUtilities) {
    assert.ok(!css.includes(`.${name.replace('.', '\\.')} {`), name)
  }

  assert.doesNotMatch(css, /--spacing:\s/)
})

test('그림자, animate는 theme.css의 단계로만 만들고 z-index와 줄 높이의 이름 있는 단계도 utility로 낸다', async () => {
  const stepUtilities = [
    'z-raised',
    'z-popover',
    'z-tooltip',
    'shadow-panel',
    'shadow-popover',
    'shadow-selected',
    'animate-spin',
    'leading-relaxed'
  ]
  const closedUtilities = [
    'shadow-sm',
    'inset-shadow-sm',
    'drop-shadow-md',
    'text-shadow-sm',
    'animate-ping',
    'animate-pulse'
  ]
  const css = await compiledUtilities([...stepUtilities, ...closedUtilities])

  for (const name of stepUtilities) {
    assert.ok(css.includes(`.${name} {`), name)
  }

  for (const name of closedUtilities) {
    assert.ok(!css.includes(`.${name} {`), name)
  }

  assert.match(css, PANEL_SHADOW_PATTERN)
})

test('시간을 적지 않은 전환은 hover 시간과 곡선을 쓴다', () => {
  const tokens = block(theme, '@theme static {')
  assert.match(tokens, /--default-transition-duration:\s*var\(--duration-hover\);/)
  assert.match(tokens, /--default-transition-timing-function:\s*var\(--ease-standard\);/)
})

test('focus-ring은 바깥, focus-ring-inset은 안쪽에 신호색 2px outline을 키보드 focus에만 그린다', async () => {
  const css = await compiledUtilities(['focus-ring', 'focus-ring-inset'])

  for (const [name, offset] of [
    ['focus-ring', '2px'],
    ['focus-ring-inset', '-2px']
  ]) {
    const focused = focusVisibleBlock(css, name)
    assert.match(focused, FOCUS_OUTLINE_PATTERN, name)
    assert.match(focused, new RegExp(`outline-offset:\\s*${offset};`), name)
  }
})

test('utility를 쓰지 않은 토큰도 CSS 변수로 낸다', async () => {
  const css = await compiledUtilities([])
  for (const name of ['--color-game-fame-label', '--gradient-rarity-mythic', '--beat']) {
    assert.match(css, new RegExp(`${name}:`), name)
  }
})

test('base.css의 @font-face는 fonts 폴더의 woff2를 빠짐없이 쓰고 파일 이름의 굵기를 쓴다', async () => {
  const faces = [...base.matchAll(FONT_FACE_PATTERN)].map(([, file, weight]) => {
    return { file, weight }
  })
  const files = (await readdir(new URL('../fonts/', import.meta.url))).filter((file) => {
    const isFont = file.endsWith('.woff2')

    return isFont
  })
  assert.deepEqual([...new Set(faces.map((face) => face.file))].toSorted(), files.toSorted())
  for (const { file, weight } of faces) {
    const name = FONT_FILE_WEIGHT_PATTERN.exec(file)?.[1]
    assert.equal(weight, FONT_FILE_WEIGHTS[name], file)
  }
})
