import { relative, resolve, sep } from 'node:path'
import ts from 'typescript'

const PROJECTS = [
  { source: 'apps/web/src', config: 'apps/web/tsconfig.app.json' },
  { source: 'apps/internal/src', config: 'apps/internal/tsconfig.app.json' },
  { source: 'packages/ui/src', config: 'packages/ui/tsconfig.build.json' }
]
const NON_PRODUCT_FILE = /(?:\.(?:test|spec|stories)\.[cm]?[jt]sx?$|\/testing\/)/u
const NUMERIC_INPUT_IMPLEMENTATION = 'packages/ui/src/numeric-input.tsx'
const NUMERIC_INPUT_VALUES = new Map([
  ['type', ['number']],
  ['inputMode', ['numeric', 'decimal']]
])
const VISIBLE_ATTRIBUTES = new Set([
  'alt',
  'aria-description',
  'aria-label',
  'aria-placeholder',
  'aria-valuetext',
  'description',
  'heading',
  'label',
  'placeholder',
  'title',
  'tooltip'
])
const NUMERIC_TYPES = ts.TypeFlags.NumberLike | ts.TypeFlags.BigIntLike
const SCALAR_TYPES =
  NUMERIC_TYPES |
  ts.TypeFlags.StringLike |
  ts.TypeFlags.BooleanLike |
  ts.TypeFlags.Null |
  ts.TypeFlags.Undefined |
  ts.TypeFlags.Never

function isNumeric(type) {
  return (type.flags & NUMERIC_TYPES) !== 0 || (type.isIntersection() && type.types.some(isNumeric))
}

function canRenderNumber(type) {
  const types = type.isUnion() ? type.types : [type]

  return (
    types.every((member) => isNumeric(member) || (member.flags & SCALAR_TYPES) !== 0) &&
    types.some(isNumeric)
  )
}

function forEachRenderedNumber(expression, checker, report) {
  if (ts.isParenthesizedExpression(expression)) {
    forEachRenderedNumber(expression.expression, checker, report)
  } else if (ts.isConditionalExpression(expression)) {
    forEachRenderedNumber(expression.whenTrue, checker, report)
    forEachRenderedNumber(expression.whenFalse, checker, report)
  } else if (
    ts.isBinaryExpression(expression) &&
    expression.operatorToken.kind === ts.SyntaxKind.PlusToken &&
    (checker.getTypeAtLocation(expression).flags & ts.TypeFlags.StringLike) !== 0
  ) {
    forEachRenderedNumber(expression.left, checker, report)
    forEachRenderedNumber(expression.right, checker, report)
  } else if (ts.isTemplateExpression(expression)) {
    for (const { expression: value } of expression.templateSpans) {
      forEachRenderedNumber(value, checker, report)
    }
  } else if (ts.isArrayLiteralExpression(expression)) {
    for (const value of expression.elements) {
      forEachRenderedNumber(value, checker, report)
    }
  } else if (
    ts.isBinaryExpression(expression) &&
    expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
  ) {
    forEachRenderedNumber(expression.right, checker, report)
  } else {
    const type = checker.getTypeAtLocation(expression)
    const isNumericArray =
      (checker.isArrayType(type) || checker.isTupleType(type)) &&
      checker.getTypeArguments(type).some(canRenderNumber)

    if (canRenderNumber(type) || isNumericArray) {
      report(expression)
    }
  }
}

function propertyName(node) {
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text
  }

  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text
  }

  return undefined
}

function usesLocalNumberFormat(node, checker) {
  const name = propertyName(node)

  if (name === 'NumberFormat') {
    const receiver = node.expression
    const fromIntl = ts.isIdentifier(receiver) && receiver.text === 'Intl'
    const fromGlobalIntl =
      propertyName(receiver) === 'Intl' &&
      ts.isIdentifier(receiver.expression) &&
      receiver.expression.text === 'globalThis'

    return fromIntl || fromGlobalIntl
  }

  if (name === 'toLocaleString') {
    const type = checker.getTypeAtLocation(node.expression)
    const types = type.isUnion() ? type.types : [type]

    return types.some(isNumeric)
  }

  return false
}

function hasNumericInputValue(initializer, checker, values) {
  if (ts.isStringLiteralLike(initializer)) {
    return values.includes(initializer.text)
  }

  if (ts.isParenthesizedExpression(initializer)) {
    return hasNumericInputValue(initializer.expression, checker, values)
  }

  if (ts.isConditionalExpression(initializer)) {
    return (
      hasNumericInputValue(initializer.whenTrue, checker, values) ||
      hasNumericInputValue(initializer.whenFalse, checker, values)
    )
  }

  const type = checker.getTypeAtLocation(initializer)
  const types = type.isUnion() ? type.types : [type]

  return types.some((member) => member.isStringLiteral() && values.includes(member.value))
}

function isNumericInput(node, checker) {
  if (ts.isJsxAttribute(node)) {
    const values = NUMERIC_INPUT_VALUES.get(node.name.getText())
    const value = node.initializer
    const expression = value && ts.isJsxExpression(value) ? value.expression : value

    return (
      values !== undefined &&
      expression !== undefined &&
      hasNumericInputValue(expression, checker, values)
    )
  }

  if (ts.isJsxSpreadAttribute(node)) {
    const props = checker.getTypeAtLocation(node.expression)

    for (const [name, values] of NUMERIC_INPUT_VALUES) {
      const property = props.getProperty(name)
      const declaration = property?.valueDeclaration

      if (
        declaration &&
        ts.isPropertyAssignment(declaration) &&
        hasNumericInputValue(declaration.initializer, checker, values)
      ) {
        return true
      }
    }
  }

  return false
}

function checkSource(source, path, checker) {
  let violations = 0

  function report(node, message) {
    const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source))
    console.error(`${path}:${line + 1}:${character + 1}: ${message}`)
    violations++
  }

  function visit(node) {
    if (usesLocalNumberFormat(node, checker)) {
      report(
        node,
        '숫자 포맷에는 @dfragon/lib/number-format의 formatNumber 또는 numberFormatter를 사용합니다.'
      )
    }

    if (path !== NUMERIC_INPUT_IMPLEMENTATION && isNumericInput(node, checker)) {
      report(node, '숫자 입력에는 공용 NumericInput 또는 TextFieldNumericInput을 사용합니다.')
    }

    if (ts.isJsxExpression(node) && node.expression) {
      const parent = node.parent
      const isVisible =
        ts.isJsxElement(parent) ||
        ts.isJsxFragment(parent) ||
        (ts.isJsxAttribute(parent) && VISIBLE_ATTRIBUTES.has(parent.name.getText()))

      if (isVisible) {
        forEachRenderedNumber(node.expression, checker, (value) => {
          report(
            value,
            '표시하는 숫자는 @dfragon/lib/number-format의 formatNumber 또는 numberFormatter로 포맷합니다.'
          )
        })
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(source)

  return violations
}

function checkProject(root, project) {
  const reportConfigError = (diagnostic) => {
    throw Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
  }
  const config = ts.getParsedCommandLineOfConfigFile(
    resolve(root, project.config),
    { allowJs: true },
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: reportConfigError }
  )
  config.errors.forEach(reportConfigError)

  const files = config.fileNames.filter((file) => {
    const path = relative(root, file).split(sep).join('/')

    return path.startsWith(`${project.source}/`) && !NON_PRODUCT_FILE.test(path)
  })
  const program = ts.createProgram(files, config.options)
  const checker = program.getTypeChecker()
  let violations = 0

  for (const file of files) {
    const path = relative(root, file).split(sep).join('/')
    violations += checkSource(program.getSourceFile(file), path, checker)
  }

  return violations
}

let violations = 0

for (const project of PROJECTS) {
  violations += checkProject(process.cwd(), project)
}

if (violations > 0) {
  console.error(`UI 숫자 포맷 검사 위반 ${violations}건`)
  process.exitCode = 1
} else {
  console.log('UI 숫자 포맷 검사 통과')
}
