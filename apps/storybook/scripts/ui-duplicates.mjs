import { fileURLToPath } from 'node:url'
import ts from 'typescript-compiler-api'
import { storyEntries } from './find-ui.mjs'
import { buildCatalog } from './ui-catalog.mjs'
import { changedUiFiles } from './ui-changes.mjs'

const SOURCE = /\.[jt]sx?$/u
const LABEL = /\blabel\b/u
const JOB = /\b(?:job|jobName|jobGrowName|displayJobName)\b/u
const GOLD = /(?:gold|price|골드)/iu
const METRIC = /\b(?:fame|score)\b/u

function enchantCall(node) {
  return (
    node != null &&
    ts.isCallExpression(node) &&
    ['groupEnchant', 'enchantLabelsForDisplay'].includes(node.expression.getText())
  )
}

function joinsEnchantLabels(node) {
  if (!ts.isPropertyAccessExpression(node.expression) || node.expression.name.text !== 'join') {
    return false
  }
  const map = node.expression.expression
  if (
    !ts.isCallExpression(map) ||
    !ts.isPropertyAccessExpression(map.expression) ||
    map.expression.name.text !== 'map' ||
    !LABEL.test(map.arguments[0]?.getText())
  ) {
    return false
  }
  const input = map.expression.expression
  if (ts.isCallExpression(input)) {
    return enchantCall(input)
  }

  if (!ts.isIdentifier(input)) {
    return false
  }
  const body = ts.findAncestor(node, ts.isFunctionLike)?.body ?? node.getSourceFile()

  return body.statements?.some(
    (statement) =>
      ts.isVariableStatement(statement) &&
      statement.declarationList.declarations.some(
        (declaration) =>
          declaration.name.getText() === input.text && enchantCall(declaration.initializer)
      )
  )
}

function candidate(node) {
  if (ts.isCallExpression(node) && joinsEnchantLabels(node)) {
    return ['마법부여 문자열 결합', '#entities/character', 'EnchantLines']
  }

  if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'td') {
    const text = node.getText()
    if (
      text.includes('<ServerBadge') &&
      text.includes('<Link') &&
      text.includes('characterName') &&
      JOB.test(text)
    ) {
      return ['캐릭터 셀 직접 구성', '#widgets/character-table', 'CharacterCell']
    }
  }

  if (
    ts.isJsxSelfClosingElement(node) &&
    node.tagName.getText() === 'ValueWithDelta' &&
    node.attributes.properties.some(
      (prop) => ts.isJsxSpreadAttribute(prop) && METRIC.test(prop.expression.getText())
    )
  ) {
    return ['캐릭터 수치 직접 조합', '#widgets/character-table', 'CharacterMetric']
  }

  if (ts.isObjectLiteralExpression(node) || ts.isConditionalExpression(node)) {
    const values = ts.isObjectLiteralExpression(node)
      ? node.properties.filter(ts.isPropertyAssignment).map((property) => property.initializer)
      : [node.whenTrue, node.whenFalse]
    const colors = values.filter(ts.isStringLiteralLike).map((value) => value.text)
    if (colors.includes('text-score-dealer') && colors.includes('text-score-buffer')) {
      return ['점수 색상 매핑', '#entities/character', 'SCORE_TONES']
    }
  }

  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.SlashToken &&
    ts.isNumericLiteral(node.right) &&
    [10_000, 100_000_000].includes(Number(node.right.text))
  ) {
    const context =
      ts.findAncestor(node, ts.isFunctionLike) ?? ts.findAncestor(node, ts.isStatement) ?? node
    const text = context.getText()
    if (GOLD.test(text) && (text.includes('억') || text.includes('만'))) {
      return ['골드 단위 계산', '#shared/lib/gold-text', 'goldText']
    }
  }

  return null
}

export function duplicateWarnings({ path, source, lines }, catalog) {
  if (!SOURCE.test(path) || path.startsWith('apps/web/src/testing/')) {
    return []
  }
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
  const changed = [...lines].sort((left, right) => left - right)
  const warnings = []
  const lineOf = (offset) => file.getLineAndCharacterOfPosition(offset).line + 1

  // 색상 상수는 JSX 카탈로그에 없으므로 실제로 상수를 사용하는 수치 컴포넌트에서 예시를 찾는다.
  const metric = catalog.find(
    (item) => item.name === 'CharacterMetric' && item.importPath === '#widgets/character-table'
  )
  const scoreTones = {
    source: 'apps/web/src/entities/character/lib/card-score.ts',
    uses: metric ? [metric.source] : [],
    representative: metric?.representative ?? [],
    direct: metric?.direct ?? []
  }

  function visit(node) {
    const match = candidate(node)
    if (match) {
      const [kind, importPath, name] = match
      const first = lineOf(node.getStart())
      const last = lineOf(node.end - 1)
      const entry =
        name === 'SCORE_TONES'
          ? scoreTones
          : catalog.find((item) => item.name === name && item.importPath === importPath)
      const line = changed.find((number) => number >= first && number <= last)
      if (line && entry && entry.source !== path) {
        const usage = entry.uses.find((use) => use !== path) ?? entry.source
        const story = entry.representative[0] ?? entry.direct[0] ?? null
        warnings.push({ path, line, kind, name, importPath, usage, story })
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(file)

  return warnings
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('../../../', import.meta.url))
  const files = changedUiFiles(root, process.argv[2])
  if (files.length > 0) {
    const catalog = buildCatalog(root, storyEntries())
    for (const file of files) {
      for (const { path, line, kind, name, importPath, usage } of duplicateWarnings(
        file,
        catalog
      )) {
        console.warn(
          `${path}:${line} ${kind} 후보. ${importPath}의 ${name} 사용을 검토합니다. 예시 ${usage}`
        )
      }
    }
  }
}
