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
const mediaAnd = /\s+and\s+/iu
const mediaAlternatives = /,|\s+or\s+/iu
const widthBelow = /^\(\s*width\s*<\s*(\d+(?:\.\d+)?)px\s*\)$/iu
const reduced = /^\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/iu
const allowed = /^\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)$/iu
const styleTag = /<style\b[^>]*>([\s\S]*?)<\/style>/giu
const htmlAttribute = /\b(class|style)\s*=\s*(["'])([\s\S]*?)\2/giu
const classToken = /\S+/gu
const utility = /(?:^|:)!?(duration|ease|animate|transition|delay)-(\[.+\]|[^:]+?)!?$/u
const arbitraryProperty = /(?:^|:)!?\[((?:transition|animation)[\w-]*):(.+)\]!?$/u
const importantUtility = /^:?!|!$/u
const forbidden = /^(?:duration-(?:\d|\[)|delay-\d+$|ease-\[|transition-all$)/u

function motionScope(decl) {
  const selectors = []
  const filters = new Set()
  const containers = new Set()
  let widthLimit = Infinity

  for (let parent = decl.parent; parent; parent = parent.parent) {
    if (parent.type === 'rule') {
      selectors.unshift(parent.selectors)
    }

    if (parent.type === 'atrule' && parent.name === 'media') {
      const conditions = mediaAlternatives.test(parent.params)
        ? [parent.params]
        : parent.params.split(mediaAnd)
      for (const condition of conditions) {
        const query = condition.trim()
        const limit = widthBelow.exec(query)
        if (limit) {
          widthLimit = Math.min(widthLimit, Number(limit[1]))
        } else {
          filters.add(query)
        }
      }
    } else if (parent.type === 'atrule' && parent.name === 'container') {
      containers.add(parent.params.trim())
    }
  }

  const paths = selectors.reduce(
    (parents, children) => {
      return parents.flatMap((parent) => children.map((child) => [...parent, child]))
    },
    [[]]
  )

  const keys = paths.map((path) => JSON.stringify(path))
  const queries = [...filters]
  const conditions = queries.filter((condition) => !reduced.test(condition))
  const reducesMotion = queries.some((condition) => reduced.test(condition))
  const motionAllowed = queries.some((condition) => allowed.test(condition))

  return { keys, conditions, containers, widthLimit, reducesMotion, motionAllowed }
}

function coversMedia(outer, inner) {
  return (
    outer.widthLimit >= inner.widthLimit &&
    outer.conditions.every((condition) => inner.conditions.includes(condition))
  )
}

function coversScope(outer, inner) {
  return coversMedia(outer, inner) && outer.containers.isSubsetOf(inner.containers)
}

function overridesName(stop, name) {
  if (stop.important !== name.important) {
    return Boolean(stop.important)
  }

  return stop.source.start.offset > name.source.start.offset
}

function checkCss(css, start, report, checkClasses, theme) {
  const root = postcss.parse(css)
  const stopped = new Map()
  const names = []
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

    const scope = motionScope(decl)

    if (scope.motionAllowed) {
      return
    }

    const setsName = prop !== 'animation-iteration-count'
    if (setsName && value !== 'none') {
      names.push({ decl, scope })
    } else if (setsName && scope.reducesMotion) {
      for (const key of scope.keys) {
        const stops = stopped.get(key) ?? []
        stops.push({ scope, decl })
        stopped.set(key, stops)
      }
    }

    if (repeated.test(value)) {
      loops.push({ decl, line, scope })
    }
  })

  for (const { decl, line, scope } of loops) {
    const covered = scope.keys.every((key) => {
      const targets = names.filter(({ scope: name }) => name.keys.includes(key))
      const stops = stopped.get(key) ?? []

      function stoppedIn(region) {
        const active = targets.filter((name) => coversScope(name.scope, region))

        return stops.some(
          (stop) =>
            coversScope(stop.scope, region) &&
            active.every(({ decl: name }) => overridesName(stop.decl, name))
        )
      }

      if (!stoppedIn(scope)) {
        return false
      }

      return targets.every(({ scope: name }) => {
        if (coversScope(name, scope)) {
          return true
        }

        const narrower = coversMedia(scope, name)
        if (!narrower && !coversMedia(name, scope)) {
          return true
        }

        const media = narrower ? name : scope
        const containers = scope.containers.union(name.containers)

        return stoppedIn({ ...media, containers })
      })
    })

    if (!covered) {
      report(line, '반복 애니메이션에 동작 줄이기 적용', decl.toString())
    }
  }
}

function localChecker(file) {
  const options = { allowJs: true, noLib: true, noResolve: true, types: [] }
  const host = ts.createCompilerHost(options)
  host.getSourceFile = (name) => {
    if (name === file.fileName) {
      return file
    }

    return undefined
  }

  const program = ts.createProgram([file.fileName], options, host)

  return program.getTypeChecker()
}

function literalKeys(expression, checker) {
  const type = checker.getTypeAtLocation(expression)
  const candidates = type.isUnion() ? type.types : [type]

  if (
    !candidates.every((candidate) => candidate.isStringLiteral() || candidate.isNumberLiteral())
  ) {
    return [undefined]
  }

  return candidates.map((candidate) => candidate.value)
}

function memberExpressions(target, key, checker, ancestors) {
  if (ts.isArrayLiteralExpression(target)) {
    if (key == null) {
      return target.elements
    }

    const elements = target.elements.flatMap((element) => {
      if (!ts.isSpreadElement(element)) {
        return [element]
      }

      const sources = localValues(element.expression, checker, ancestors)

      if (sources.length === 1 && ts.isArrayLiteralExpression(sources[0])) {
        return sources[0].elements
      }

      return [element]
    })
    const spread = elements.findIndex(ts.isSpreadElement)

    if (spread >= 0 && Number(key) >= spread) {
      return elements.slice(spread)
    }

    return [elements[Number(key)]]
  }

  const type = checker.getTypeAtLocation(target)
  const properties = key != null ? [type.getProperty(String(key))] : type.getProperties()
  const declarations = new Set(properties.map((property) => property?.valueDeclaration))

  // TypeScript가 이름을 결정하지 못한 계산 속성은 getProperties()에서 빠진다.
  if (ts.isObjectLiteralExpression(target)) {
    for (const property of target.properties) {
      if (!ts.isPropertyAssignment(property) || !ts.isComputedPropertyName(property.name)) {
        continue
      }

      const keys = literalKeys(property.name.expression, checker)
      if (key == null || keys.some((name) => name == null || String(name) === String(key))) {
        declarations.add(property)
      }
    }
  }

  return [...declarations].map((declaration) => {
    if (declaration && ts.isShorthandPropertyAssignment(declaration)) {
      return declaration.name
    }

    return declaration?.initializer
  })
}

function localValues(expression, checker, ancestors = new Set()) {
  if (!expression) {
    return []
  }

  const node = ts.skipOuterExpressions(expression)

  if (ancestors.has(node)) {
    return []
  }

  const seen = new Set(ancestors).add(node)

  if (ts.isIdentifier(node)) {
    const binding = ts.isShorthandPropertyAssignment(node.parent)
      ? checker.getShorthandAssignmentValueSymbol(node.parent)
      : checker.getSymbolAtLocation(node)

    return localValues(binding?.valueDeclaration?.initializer, checker, seen)
  }

  if (ts.isConditionalExpression(node)) {
    return [node.whenTrue, node.whenFalse].flatMap((branch) => localValues(branch, checker, seen))
  }

  if (!ts.isPropertyAccessExpression(node) && !ts.isElementAccessExpression(node)) {
    return [node]
  }

  const keys = ts.isPropertyAccessExpression(node)
    ? [node.name.text]
    : literalKeys(node.argumentExpression, checker)

  // Record 같은 타입 표기가 가린 속성도 찾도록 선언의 초기값에서 키를 조회한다.
  const targets = localValues(node.expression, checker, seen)
  const objects = targets.length > 0 ? targets : [node.expression]

  return objects
    .flatMap((target) => keys.flatMap((key) => memberExpressions(target, key, checker, seen)))
    .flatMap((value) => localValues(value, checker, seen))
}

function checkScript(path, source, report, checkClasses) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
  const styles = new Set()
  const props = new Set()
  let checker

  function lineOf(node) {
    const location = file.getLineAndCharacterOfPosition(node.getStart())

    return location.line + 1
  }

  function propertyNames(name) {
    if (!ts.isComputedPropertyName(name)) {
      return [name.text]
    }

    checker ??= localChecker(file)

    return literalKeys(name.expression, checker)
  }

  function checkObject(node, isStyle) {
    const visited = isStyle ? styles : props

    if (visited.has(node) || ts.isTypeNode(node)) {
      return
    }

    visited.add(node)

    if (
      ts.isIdentifier(node) ||
      ts.isPropertyAccessExpression(node) ||
      ts.isElementAccessExpression(node)
    ) {
      checker ??= localChecker(file)

      for (const value of localValues(node, checker)) {
        checkObject(value, isStyle)
      }

      return
    }

    if (ts.isObjectLiteralExpression(node)) {
      for (const property of node.properties) {
        if (ts.isSpreadAssignment(property)) {
          checkObject(property.expression, isStyle)
          continue
        }

        if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property)) {
          continue
        }

        for (const name of propertyNames(property.name)) {
          if (isStyle && motionProp.test(name)) {
            report(lineOf(property), 'inline 모션은 CSS로 이동', name)
          } else if (!isStyle && name === 'style') {
            const value = ts.isShorthandPropertyAssignment(property)
              ? property.name
              : property.initializer
            checkObject(value, true)
          }
        }
      }

      return
    }

    ts.forEachChild(node, (child) => checkObject(child, isStyle))
  }

  function visit(node) {
    if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      checkClasses(node.text, lineOf(node))
    }

    if (ts.isJsxAttribute(node) && node.name.getText() === 'style' && node.initializer) {
      checkObject(node.initializer, true)
    }

    if (ts.isJsxSpreadAttribute(node)) {
      checkObject(node.expression, false)
    }

    ts.forEachChild(node, visit)
  }

  visit(file)
}

function animationVariants(prefix) {
  const variants = []
  let depth = 0
  let start = 0

  for (let index = 0; index < prefix.length; index += 1) {
    const character = prefix[index]

    if (character === '\\') {
      index += 1
    } else if (character === '[' || character === '(') {
      depth += 1
    } else if (character === ']' || character === ')') {
      depth -= 1
    } else if (character === ':' && depth === 0) {
      variants.push(prefix.slice(start, index))
      start = index + 1
    }
  }

  variants.push(prefix.slice(start))

  return variants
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

    function report(line, reason, value) {
      issues.push(`${path}:${line} ${reason} — ${value}`)
    }

    function checkClasses(text, start) {
      if (!motionHint.test(text)) {
        return
      }

      const stops = new Map()
      const animations = []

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
        } else if (loops || (name === 'animate' && value === 'none')) {
          const important = importantUtility.test(match[0])
          const prefix = token.slice(0, match.index)
          const variants = animationVariants(prefix)

          if (!loops && variants.includes('motion-reduce')) {
            const target = variants.filter((variant) => variant !== 'motion-reduce').join(':')

            if (important || !stops.has(target)) {
              stops.set(target, important)
            }
          } else if (loops && !variants.includes('motion-safe')) {
            animations.push({ line, token, prefix, important })
          }
        }
      }

      for (const { line, token, prefix, important } of animations) {
        if (!stops.has(prefix) || (important && !stops.get(prefix))) {
          report(line, '반복 애니메이션에 동작 줄이기 적용', token)
        }
      }
    }

    switch (extname(path)) {
      case '.css':
        checkCss(source, 1, report, checkClasses, path === 'packages/design/theme.css')
        break
      case '.html': {
        const input = new postcss.Input(source)

        for (const match of source.matchAll(styleTag)) {
          checkCss(match[1], input.fromOffset(match.index).line, report, checkClasses)
        }
        for (const match of source.matchAll(htmlAttribute)) {
          const line = input.fromOffset(match.index).line

          if (match[1] === 'class') {
            checkClasses(match[3], line)
          } else if (motionHint.test(match[3])) {
            checkCss(match[3], line, report, checkClasses)
          }
        }
        break
      }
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
