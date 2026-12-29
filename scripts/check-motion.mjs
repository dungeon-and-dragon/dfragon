import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import postcss from 'postcss'
import ts from 'typescript'
import { themeCompiler } from '../packages/design/scripts/tailwind.mjs'

const sources = [
  'apps/web/src',
  'apps/internal/src',
  'apps/storybook/src',
  'apps/storybook/.storybook',
  'packages/ui/src',
  'packages/design'
]
const sourceFile = /\.(?:[jt]sx?|css|html)$/u
const testFile = /(?:^|\/)(?:test|scripts|out)\/|\.(?:test|spec)\./u
const motionHint = /(?:transition|animation|animate-|duration-|ease-|delay-)/u
const directValue = /(?:^|[^\w.])(?:\d*\.)?\d+m?s\b|cubic-bezier\s*\(/iu
const themeMotion = /^--(?:duration-[\w-]+|beat|ease-standard)$/u
const motionProp = /^(?:animation|transition)(?:[A-Z-].*)?$/u
const repeated = /\binfinite\b|var\(--animate-/u
const reduced = /\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/u
const allowed = /\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/u
const styleTag = /<style\b[^>]*>([\s\S]*?)<\/style>/giu
const htmlAttribute = /\b(class|style)\s*=\s*(["'])([\s\S]*?)\2/giu
const classToken = /[^\s"'`{}<>]+/gu
const utility = /(?:^|:)!?(duration|ease|animate|transition|delay)-(\[.+\]|[^:]+?)!?$/u
const arbitraryProperty = /(?:^|:)!?\[((?:transition|animation)[\w-]*):(.+)\]!?$/u
const forbidden = /^(?:duration-(?:\d|\[)|ease-\[|transition-all$)/u
const stopAnimation = /(?:^|\s)motion-reduce:animate-none(?:\s|$)/u

// 해당 선언이나 클래스 한 번만 허용해 같은 파일에 새로 추가한 위반도 검사한다.
const exceptions = {
  // 정적 HTML 시안 기록
  'apps/storybook/src/boards/tooltip1919/Touch1919Heatmap.html': ['duration-450'],
  // #3288
  'apps/web/src/app/site-frame.css': [
    'animation: site-drawer-enter 100ms var(--ease-standard)',
    'animation: site-backdrop-enter 100ms var(--ease-standard)'
  ],
  'apps/web/src/pages/multisearch/components/SearchModeTabs.tsx': [
    'duration-380',
    'motion-reduce:duration-0'
  ],
  'apps/web/src/pages/weekly/SeasonBackdrop.tsx': ['duration-450']
}

function withinMedia(node, pattern) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'atrule' && parent.name === 'media' && pattern.test(parent.params)) {
      return true
    }
  }

  return false
}

function selectorsOf(decl) {
  for (let parent = decl.parent; parent; parent = parent.parent) {
    if (parent.type === 'rule') {
      return parent.selectors
    }
  }

  return []
}

function checkCss(css, start, report, checkClasses, theme) {
  const root = postcss.parse(css)
  const stopped = new Map()
  const loops = []

  root.walkAtRules('apply', (rule) => {
    checkClasses(rule.params, start + rule.source.start.line - 1)
  })

  root.walkDecls((decl) => {
    const { prop, value } = decl
    const line = start + decl.source.start.line - 1

    if (directValue.test(value) && !(theme && themeMotion.test(prop))) {
      report(line, '모션 토큰 사용', decl.toString())
    }

    if (prop !== 'animation' && prop !== 'animation-name' && prop !== 'animation-iteration-count') {
      return
    }

    if (value === 'none' && withinMedia(decl, reduced)) {
      for (const selector of selectorsOf(decl)) {
        stopped.set(selector, decl.source.start.offset)
      }
    }

    if (repeated.test(value) && !withinMedia(decl, allowed)) {
      loops.push({ decl, line })
    }
  })

  for (const { decl, line } of loops) {
    const selectors = selectorsOf(decl)

    if (
      selectors.length === 0 ||
      selectors.some((selector) => (stopped.get(selector) ?? -1) < decl.source.start.offset)
    ) {
      report(line, '반복 애니메이션에 동작 줄이기 적용', decl.toString())
    }
  }
}

function checkScript(path, source, report, checkClasses) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)

  function lineOf(node) {
    const location = file.getLineAndCharacterOfPosition(node.getStart())

    return location.line + 1
  }

  function visit(node) {
    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      checkClasses(node.text, lineOf(node))
    }

    if (ts.isJsxAttribute(node) && node.name.getText() === 'style') {
      function checkStyle(child) {
        if (
          (ts.isPropertyAssignment(child) || ts.isShorthandPropertyAssignment(child)) &&
          motionProp.test(child.name.text)
        ) {
          report(lineOf(child), 'inline 모션은 CSS로 이동', child.name.text)
        }

        ts.forEachChild(child, checkStyle)
      }

      checkStyle(node)
    }

    ts.forEachChild(node, visit)
  }

  visit(file)
}

export async function motionChecker() {
  const compiler = await themeCompiler()
  const generated = new Map()

  function generatesCss(token) {
    if (!generated.has(token)) {
      const before = compiler.build([])
      generated.set(token, compiler.build([token]) !== before)
    }

    return generated.get(token)
  }

  return function check(path, source) {
    const issues = []
    const remaining = [...(exceptions[path] ?? [])]

    function report(line, reason, value) {
      const index = remaining.indexOf(value)

      if (index >= 0) {
        remaining.splice(index, 1)

        return
      }

      issues.push(`${path}:${line} ${reason} — ${value}`)
    }

    function checkClasses(text, start) {
      if (!motionHint.test(text)) {
        return
      }

      for (const { 0: token, index } of text.matchAll(classToken)) {
        const property = arbitraryProperty.exec(token)
        const match = property ?? utility.exec(token)

        if (!match) {
          continue
        }

        const [, name, value] = match
        const line = start + text.slice(0, index).split('\n').length - 1
        const cssValue = value.replaceAll('_', ' ')
        const loops = property ? repeated.test(cssValue) : name === 'animate' && value !== 'none'

        if (forbidden.test(`${name}-${value}`) || directValue.test(cssValue)) {
          report(line, '모션 토큰과 전환 속성 지정', token)
        } else if (!generatesCss(token)) {
          report(line, '생성되지 않는 모션 utility', token)
        } else if (loops && !token.includes('motion-safe:') && !stopAnimation.test(text)) {
          report(line, '반복 애니메이션에 동작 줄이기 적용', token)
        }
      }
    }

    switch (extname(path)) {
      case '.css':
        checkCss(source, 1, report, checkClasses, path === 'packages/design/theme.css')
        break
      case '.html':
        for (const match of source.matchAll(styleTag)) {
          checkCss(match[1], source.slice(0, match.index).split('\n').length, report, checkClasses)
        }
        for (const match of source.matchAll(htmlAttribute)) {
          const line = source.slice(0, match.index).split('\n').length

          if (match[1] === 'class') {
            checkClasses(match[3], line)
          } else if (motionHint.test(match[3])) {
            checkCss(match[3], line, report, checkClasses)
          }
        }
        break
      default:
        if (motionHint.test(source)) {
          checkScript(path, source, report, checkClasses)
        }
    }

    return issues
  }
}

if (import.meta.main) {
  const check = await motionChecker()
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...sources],
    { encoding: 'utf8' }
  )
  for (const path of files.split('\0')) {
    if (!sourceFile.test(path) || testFile.test(path) || !existsSync(path)) {
      continue
    }

    for (const message of check(path, readFileSync(path, 'utf8'))) {
      console.error(message)
      process.exitCode = 1
    }
  }
}
