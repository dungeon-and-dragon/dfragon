import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { motionChecker } from '../check-motion.mjs'

const check = await motionChecker()

test('직접 쓴 CSS 시간, 곡선과 같은 selector에서 멈추지 않는 반복을 차단한다', () => {
  const issues = check(
    'test.css',
    `
    .tab { transition: opacity 180ms; }
    .chip { transition-duration: .25s; }
    .card { transition-timing-function: cubic-bezier(0.2, 0, 0, 1); }
    .spin { animation: var(--animate-spin); }
    .live { animation: blink var(--beat) steps(1, end) infinite; }
    @media (prefers-reduced-motion: reduce) { .other { animation: none; } }
  `
  )

  assert.equal(issues.length, 5)
  for (const value of ['180ms', '.25s', 'cubic-bezier', '--animate-spin', 'infinite']) {
    assert.ok(
      issues.some((issue) => issue.includes(value)),
      value
    )
  }
})

test('토큰으로 전환하고 동작을 허용할 때만 반복하는 CSS와 JSX는 통과한다', () => {
  assert.deepEqual(
    check(
      'test.css',
      `
    .card { transition: transform var(--duration-state) var(--ease-standard); }
    .spin { animation: var(--animate-spin); }
    @media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
    @media (prefers-reduced-motion: no-preference) {
      .live { animation: blink calc(var(--beat) * 2) steps(1, end) infinite; }
    }
  `
    ),
    []
  )
  assert.deepEqual(
    check(
      'test.tsx',
      `
    // duration-200
    const color = 'transition-colors duration-hover ease-standard'
    const slide = <div className="transition-[left,width] duration-state motion-safe:animate-spin" />
    const spin = <span className="animate-spin motion-reduce:animate-none" />
  `
    ),
    []
  )
})

test('variant와 조건부 문자열에서도 모션 utility와 JSX inline style을 검사한다', () => {
  const classes = [
    'duration-150',
    'hover:duration-[.2s]',
    'ease-[linear]',
    'transition-all',
    'duration-slow',
    'ease-in',
    'animate-spin',
    'motion-safe:animate-unknown',
    'transition-missing',
    '[transition:opacity_125ms]',
    '[animation:spin_var(--beat)_infinite]'
  ]
  for (const token of classes) {
    const issues = check('test.tsx', `<span className={on ? '${token}' : ''} />`)
    assert.equal(issues.length, 1, token)
    assert.ok(issues[0].includes(token), token)
  }

  const issues = check(
    'test.tsx',
    `
    <span style={{ transition: value, animation: 'var(--animate-spin)', transitionDuration: time }} />
  `
  )
  assert.equal(issues.length, 3)
  for (const name of ['transition', 'animation', 'transitionDuration']) {
    assert.ok(
      issues.some((issue) => issue.endsWith('— ' + name)),
      name
    )
  }
})

test('숫자로 직접 지정한 delay는 variant와 important가 있어도 차단한다', () => {
  for (const token of [
    'delay-150',
    'motion-safe:delay-150',
    'md:hover:delay-300!',
    '!delay-75',
    'delay-[150ms]'
  ]) {
    const issues = check('test.tsx', `<span className="${token}" />`)
    assert.equal(issues.length, 1, token)
    assert.ok(issues[0].includes('모션 토큰과 전환 속성 지정'), token)
  }

  assert.deepEqual(
    check(
      'test.tsx',
      '<span className="motion-safe:delay-(--duration-hover) delay-[var(--duration-state)] duration-state" />'
    ),
    []
  )
})

test('정적 보드에 남은 숫자 duration도 첫 번째부터 모두 검사한다', () => {
  const path = 'apps/storybook/src/boards/tooltip1919/Touch1919Heatmap.html'
  const issues = check(path, '<div class="duration-450 duration-450 duration-300" />')
  assert.equal(issues.length, 3)
  assert.ok(issues[0].includes('duration-450'))
  assert.ok(issues[1].includes('duration-450'))
  assert.ok(issues[2].includes('duration-300'))
})

test('CLI는 아직 커밋하지 않은 앱 위반에서 실패하고 고치면 통과한다', (t) => {
  const prefix = join(tmpdir(), 'check-motion-')
  const cwd = mkdtempSync(prefix)
  t.after(() => rmSync(cwd, { force: true, recursive: true }))
  execFileSync('git', ['init', '-q'], { cwd })
  const script = fileURLToPath(new URL('../check-motion.mjs', import.meta.url))
  const dir = join(cwd, 'apps/web/src')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'demo.html')
  writeFileSync(file, '<div class="duration-200"></div>')
  const failure = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' })
  assert.equal(failure.status, 1)
  const expected = /demo\.html:1 .*duration-200/
  assert.match(failure.stderr, expected)
  writeFileSync(file, '<div class="duration-state"></div>')
  execFileSync(process.execPath, [script], { cwd })
})

test('JSX style이 참조한 같은 파일의 변수, 별칭, spread에서 모션 선언을 찾는다', () => {
  const issues = check(
    'test.tsx',
    `
    const style = { transition: 'opacity 200ms' }
    const extra = { animation: 'var(--animate-spin)' }
    const alias = { ...extra } satisfies CSSProperties
    const props = { style: { ...alias, transitionDuration: '50ms' } }
    const a = <div style={style} />
    const b = <div style={{ ...alias, color: 'red' }} />
    const c = <div {...props} />
  `
  )

  assert.equal(issues.length, 3)
  assert.ok(issues[0].startsWith('test.tsx:2 ') && issues[0].endsWith('— transition'))
  assert.ok(issues[1].startsWith('test.tsx:3 ') && issues[1].endsWith('— animation'))
  assert.ok(issues[2].startsWith('test.tsx:5 ') && issues[2].endsWith('— transitionDuration'))
})

test('JSX style에서 계산한 속성 이름이 모션 속성이면 차단한다', () => {
  const issues = check(
    'test.tsx',
    `
    const key = 'transition'
    const a = <div style={{ ['transition']: 'all' }} />
    const b = <div style={{ [key]: 'all' }} />
    const c = <div {...{ ['style']: { ['animationName']: 'spin' } }} />
    const d = <div style={{ ['color']: 'red' }} />
  `
  )

  assert.equal(issues.length, 3)
  assert.ok(issues[0].endsWith('— transition'))
  assert.ok(issues[1].endsWith('— transition'))
  assert.ok(issues[2].endsWith('— animationName'))
})

test('다른 범위의 같은 이름과 style로 쓰지 않은 객체는 검사하지 않는다', () => {
  const issues = check(
    'test.tsx',
    `
    const style = { transition: 'opacity 200ms' }
    function Row() {
      const style = { opacity: 1 }
      return <div style={style} />
    }
    const props = { animation: false }
    const other = <Component {...props} />
  `
  )

  assert.deepEqual(issues, [])
})

test('중첩된 가상 요소는 부모 selector와 동작 줄이기의 화면 조건이 맞아야 한다', () => {
  const loop = '.a { &::after { animation: var(--animate-spin) } }'
  const stop = '.a { &::after { animation: none } }'
  const reduce = '(prefers-reduced-motion: reduce)'
  const width = '(width < 600px)'

  for (const rule of [
    `@media ${reduce} { .b { &::after { animation: none } } }`,
    `@media ${reduce} and ${width} { ${stop} }`,
    `@media ${width} { @media ${reduce} { ${stop} } }`
  ]) {
    const issues = check('test.css', loop + rule)
    assert.equal(issues.length, 1, rule)
    assert.ok(issues[0].includes('--animate-spin'))
  }

  assert.deepEqual(check('test.css', `${loop} @media ${reduce} { ${stop} }`), [])
  assert.deepEqual(
    check('test.css', `@media ${width} { ${loop} } @media ${reduce} and ${width} { ${stop} }`),
    []
  )
  assert.deepEqual(
    check('test.css', `@media ${width} { ${loop} } @media ${reduce} { ${stop} }`),
    []
  )
})

test('좁은 화면에서 다시 시작하는 반복은 해당 범위에서도 멈춰야 한다', () => {
  const reduce = '(prefers-reduced-motion: reduce)'
  const width = '(width < 600px)'
  const base = `
    .spin { animation: var(--animate-spin); }
    @media ${reduce} { .spin { animation-name: none; } }
  `
  const restart = `@media ${width} { .spin { animation-name: spin !important; } }`
  const stop = '.spin { animation-name: none !important; }'
  const issues = check('test.css', base + restart)
  assert.equal(issues.length, 1)
  assert.ok(issues[0].includes('--animate-spin'))
  const tablet = `@media (width < 900px) { ${base} }`
  assert.equal(check('test.css', tablet + restart).length, 1)
  assert.deepEqual(
    check('test.css', tablet + restart + `@media ${reduce} and ${width} { ${stop} }`),
    []
  )
  assert.deepEqual(
    check('test.css', base + restart + `@media ${reduce} and ${width} { ${stop} }`),
    []
  )
  assert.deepEqual(
    check('test.css', base + restart + `@media ${width} { @media ${reduce} { ${stop} } }`),
    []
  )
  assert.deepEqual(
    check('test.css', base + `@media ${width} { .other { animation-name: spin !important; } }`),
    []
  )
})

test('container 안의 정지는 같은 화면 너비 조건이나 전체 화면의 반복을 멈추지 않는다', () => {
  const loop = '.spin { animation: var(--animate-spin); }'
  const stop = '.spin { animation: none; }'
  const reduce = '(prefers-reduced-motion: reduce)'
  const width = '(width < 480px)'
  const scopedStop = `@media ${reduce} { @container ${width} { ${stop} } }`
  const scopedLoop = `@container ${width} { ${loop} }`

  assert.equal(check('test.css', loop + scopedStop).length, 1)
  assert.equal(check('test.css', `@media ${width} { ${loop} }` + scopedStop).length, 1)
  assert.deepEqual(check('test.css', scopedLoop + scopedStop), [])
  assert.deepEqual(check('test.css', scopedLoop + `@media ${reduce} { ${stop} }`), [])
})

test('화면과 container 조건이 동시에 맞으면 다시 시작한 반복도 멈춰야 한다', () => {
  const base = `
    @media (width < 600px) { .spin { animation: var(--animate-spin); } }
    @media (prefers-reduced-motion: reduce) { .spin { animation-name: none; } }
    @container (width < 480px) { .spin { animation-name: spin !important; } }
  `
  const stop = `
    @media (prefers-reduced-motion: reduce) and (width < 600px) {
      @container (width < 480px) { .spin { animation-name: none !important; } }
    }
  `

  assert.equal(check('test.css', base).length, 1)
  assert.deepEqual(check('test.css', base + stop), [])
})

test('CSS 반복과 동작 줄이기의 우선순위가 같으면 뒤에 쓴 선언이 적용된다', () => {
  for (const suffix of ['', ' !important']) {
    const loop = `.spin { animation: var(--animate-spin)${suffix}; }`
    const stop = `@media (prefers-reduced-motion: reduce) { .spin { animation: none${suffix}; } }`
    assert.deepEqual(check('test.css', loop + stop), [])
    const issues = check('test.css', stop + loop)
    assert.equal(issues.length, 1)
    assert.ok(issues[0].includes('--animate-spin'))
  }
})

test('important 반복은 뒤의 일반 선언으로 멈추지 않는다', () => {
  const loop = '.spin { animation: var(--animate-spin) !important; }'
  const stop = '@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }'
  const issues = check('test.css', loop + stop)
  assert.equal(issues.length, 1)
  assert.ok(issues[0].includes('--animate-spin'))
})

test('반복 횟수와 이름을 따로 쓰면 이름의 우선순위로 정지 여부를 판단한다', () => {
  const stop = '@media (prefers-reduced-motion: reduce) { .spin { animation-name: none; } }'
  const repeated = '.spin { animation-name: spin; animation-iteration-count: infinite !important; }'
  assert.deepEqual(check('test.css', repeated + stop), [])

  for (const loop of [
    'animation-iteration-count: infinite',
    'animation: spin var(--beat) infinite'
  ]) {
    const named = `.spin { ${loop}; } .spin { animation-name: spin !important; }`
    const issues = check('test.css', named + stop)
    assert.equal(issues.length, 1, loop)
    assert.ok(issues[0].includes(loop))
  }
})

test('앞에 쓴 important 정지는 같은 대상과 화면 조건에서만 일반 반복보다 우선한다', () => {
  const loop = '.spin { animation: var(--animate-spin); }'
  const other = '.other { animation: var(--animate-spin); }'
  const width = '(width < 600px)'
  const stop = `@media (prefers-reduced-motion: reduce) and ${width} { .spin { animation: none !important; } }`
  assert.deepEqual(check('test.css', `${stop} @media ${width} { ${loop} }`), [])
  assert.equal(check('test.css', stop + loop).length, 1)
  assert.equal(check('test.css', `${stop} @media ${width} { ${other} }`).length, 1)
})

test('Tailwind variant 안의 조합자와 따옴표를 유지하고 HTML의 실제 위반 줄을 표시한다', () => {
  const classes = "[&>svg]:duration-state [&[data-mode='open']]:ease-standard"
  const jsx = check('test.tsx', `<div className="${classes}" />`)
  const html = check(
    'demo.html',
    `<div class="${classes}"></div>
    <style>
      .button { transition-duration: 200ms; }
    </style>
    <span class="[&>svg]:duration-150"></span>`
  )

  assert.deepEqual(jsx, [])
  assert.equal(html.length, 2)
  assert.ok(html[0].startsWith('demo.html:3 '))
  assert.ok(html[1].startsWith('demo.html:5 ') && html[1].endsWith('[&>svg]:duration-150'))
})

test('자식의 반복 애니메이션은 같은 대상에 동작 줄이기가 적용돼야 한다', () => {
  for (const classes of [
    '[&>svg]:animate-spin motion-reduce:animate-none',
    '[&>svg]:animate-spin motion-reduce:[&>span]:animate-none',
    'animate-spin [&>svg]:motion-reduce:animate-none',
    'before:animate-spin after:motion-reduce:animate-none',
    'animate-spin motion-reduce:animate-none [&>svg]:animate-spin',
    '[&>svg]:animate-spin md:[&>svg]:motion-reduce:animate-none',
    '[&>svg]:animate-[spin_var(--beat)_infinite] motion-reduce:animate-none'
  ]) {
    const issues = check('test.tsx', `<div className="${classes}" />`)
    assert.equal(issues.length, 1, classes)
    assert.ok(issues[0].includes('반복 애니메이션'), classes)
  }

  for (const classes of [
    '[&>svg]:motion-safe:animate-spin',
    'motion-safe:[&>svg]:animate-spin',
    '[&>svg]:animate-spin [&>svg]:motion-reduce:animate-none',
    'motion-reduce:[&>svg]:animate-none [&>svg]:animate-spin',
    'md:[&>svg]:animate-spin md:motion-reduce:[&>svg]:animate-none',
    '[&:hover>svg]:animate-spin motion-reduce:[&:hover>svg]:animate-none'
  ]) {
    assert.deepEqual(check('test.tsx', `<div className="${classes}" />`), [], classes)
  }
})

test('JSX style의 중첩 속성, 인덱스 접근에서 선택한 객체의 모션만 검사한다', () => {
  const setup = `
    const button = { transition: 'opacity 200ms' }
    const styles = { button: { transition: 'opacity 200ms' }, label: { color: 'red' } }
    const group = { styles, button }
    const typed: Record<string, CSSProperties> = { button }
    const checked = { button } satisfies Record<string, CSSProperties>
    const list = [styles.label, button]
    const key = 'button'
  `

  for (const expression of [
    'styles.button',
    "styles['button']",
    'styles[key]',
    'group.button',
    'typed.button',
    "checked['button']",
    'list[1]',
    "group.styles['button']",
    "group['styles'].button",
    "group['styles']['button']",
    "{ ...group.styles['button'] }"
  ]) {
    const issues = check('test.tsx', `${setup} const node = <div style={${expression}} />`)
    assert.equal(issues.length, 1, expression)
    assert.ok(issues[0].endsWith('— transition'), expression)
  }

  const safe = check(
    'test.tsx',
    `${setup} const node = <div style={{ ...group.styles['label'], ...list[0] }} />`
  )
  assert.deepEqual(safe, [])
})

test('important 반복 애니메이션은 같은 대상의 important 정지 규칙이 필요하다', () => {
  for (const classes of [
    '[&>svg]:animate-spin! motion-reduce:[&>svg]:animate-none',
    '[&>svg]:!animate-spin [&>svg]:motion-reduce:animate-none',
    '!animate-spin motion-reduce:animate-none',
    'animate-spin! motion-reduce:animate-none motion-reduce:[&>svg]:animate-none!'
  ]) {
    const issues = check('test.tsx', `<div className="${classes}" />`)
    assert.equal(issues.length, 1, classes)
    assert.ok(issues[0].includes('반복 애니메이션'), classes)
  }

  for (const classes of [
    '[&>svg]:animate-spin! motion-reduce:[&>svg]:!animate-none',
    '[&>svg]:!animate-spin [&>svg]:motion-reduce:animate-none!',
    'animate-spin motion-reduce:animate-none!',
    'motion-reduce:!animate-none motion-reduce:animate-none !animate-spin',
    'motion-safe:animate-spin!'
  ]) {
    assert.deepEqual(check('test.tsx', `<div className="${classes}" />`), [], classes)
  }
})

test('JSX style의 조건식에서 선택할 수 있는 배열과 객체의 값만 검사한다', () => {
  const setup = `
    const styles = [{ animation: 'spin' }, {}]
    const button = { transition: 'opacity 200ms' }
    const controls = { label: {}, link: {}, button, spinner: styles[0] }
    const groups = [{ item: controls.label }, { item: button }]
    const computed = { [field]: button }
    const options = active ? styles : []
    const choice = active ? 'label' : 'link'
    const byChoice = { [choice]: button }
    const prefix = [{}, {}]
    const extended = [...prefix, button, {}]
  `

  for (const [expression, names] of [
    ['styles[active ? 0 : 1]', ['animation']],
    ['controls[key]', ['transition', 'animation']],
    ["controls[active ? 'label' : 'button']", ['transition']],
    ["controls[active ? 'label' : 'link']", []],
    ['controls[choice]', []],
    ['byChoice[choice]', ['transition']],
    ["byChoice[active ? 'spinner' : 'button']", []],
    ['computed[choice]', ['transition']],
    ['[{}, {}, button][active ? 0 : 1]', []],
    ['extended[active ? 0 : 2]', ['transition']],
    ['extended[active ? 0 : 1]', []],
    ['[...unknown, button, {}][active ? 0 : 2]', ['transition']],
    ["controls[active ? 'label' : key]", ['transition', 'animation']],
    ['groups[index].item', ['transition']],
    ['computed[key]', ['transition']],
    ['options[index]', ['animation']],
    ['{ ...controls[key] }', ['transition', 'animation']],
    ['[{}, { color: "blue" }][index]', []],
    ['styles[1]', []],
    ['controls.label', []]
  ]) {
    const issues = check('test.tsx', `${setup} const node = <div style={${expression}} />`)
    assert.equal(issues.length, names.length, expression)
    for (const name of names) {
      assert.ok(
        issues.some((issue) => issue.endsWith('— ' + name)),
        expression
      )
    }
  }
})
