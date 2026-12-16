import { readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import ts from 'typescript-compiler-api'
import { storyEntries } from './find-ui.mjs'
import { buildCatalog, searchCatalog } from './ui-catalog.mjs'

// dc09e0a61의 Boards 표본을 고정해 과거 커밋이 없는 checkout에서도 같은 분모를 쓴다.
const baseline = new Set([
  'boards-경매-보주-2697--adventure',
  'boards-경매-보주-2697--management',
  'boards-경매-보주-2697--mobile',
  'boards-경매-보주-2697-모험단-표와-카드-가격--desktop',
  'boards-경매-보주-2697-모험단-표와-카드-가격--mobile',
  'boards-디자인-시스템--checkbox-6',
  'boards-디자인-시스템--design-system-main',
  'boards-디자인-시스템--display-4',
  'boards-디자인-시스템--frame-2-ops',
  'boards-디자인-시스템--frame-2-screen',
  'boards-디자인-시스템--state-5',
  'boards-디자인-시스템--table-3',
  'boards-디자인-시스템--table-3-narrow',
  'boards-모험단-시즌-활동-1788--adventure-activity-1788',
  'boards-모험단-장비-탭-1855--adventure-equipment-1855',
  'boards-모험단-장비-탭-1855--adventure-equipment-1855-states',
  'boards-묵언의-진의-비중--oath-upgrade-bars-1202',
  'boards-세트-통계-1781--set-stats-1781',
  'boards-세트-통계-1781--set-stats-1781-gear',
  'boards-세트-통계-1781--set-stats-1781-ranking',
  'boards-스킬-보스-데미지--desktop',
  'boards-스킬-보스-데미지--phone',
  'boards-스킬-보스-데미지--summon',
  'boards-스킬-보스-데미지--summon-phone',
  'boards-스킬-찍기-2517--skill-leveling-2517',
  'boards-스킬-찍기-2517--skill-leveling-2517-phone',
  'boards-스킬-찍기-2517--skill-leveling-2517-phone-sheet',
  'boards-스킬-찍기-2517--skill-leveling-2517-states',
  'boards-스킬-퍼쿨-2296--skill-rates-2296',
  'boards-스킬-퍼쿨-2296--skill-rates-2296-color',
  'boards-스킬-퍼쿨-2296--skill-rates-2296-entry',
  'boards-스킬-퍼쿨-2296--skill-rates-2296-narrow',
  'boards-스킬-퍼쿨-2296--skill-rates-2296-states',
  'boards-스킬창-통계-2010--skill-stats-2010',
  'boards-시뮬레이터-마법부여-2076--simulator-enchants-2076',
  'boards-실험실-마법부여-2043--lab-enchants-2043',
  'boards-실험실-에픽-소울-2147--lab-epic-souls-2147',
  'boards-실험실-후보-2094--lab-candidates-2094',
  'boards-직업-통계-2208--job-stats-2208',
  'boards-클리어-주간-이동-2172--clear-sankey-2172',
  'boards-터치-tooltip-1919--touch-1919-chart',
  'boards-터치-tooltip-1919--touch-1919-closed',
  'boards-터치-tooltip-1919--touch-1919-heatmap',
  'boards-터치-tooltip-1919--touch-1919-item',
  'boards-터치-tooltip-1919--touch-1919-skill',
  'boards-터치-tooltip-1919--touch-1919-skill-side',
  'boards-패치-전후-스킬-2290--skill-patch-2290',
  'boards-패치-전후-장비-2354--equip-patch-2354',
  'boards-획득-갯수--item-counts-1202',
  'oath-combinations--combinations-preview'
])

const queries = [
  ['모험단 캐릭터 표', '#widgets/character-table#CharacterCell'],
  ['명성 장비 점수', '#widgets/character-table#CharacterMetric'],
  ['마법부여 부스탯', '#entities/character#EnchantLines'],
  ['카드 최저가', '#entities/item#AuctionCardPrice'],
  ['골드 숫자 포맷', '#shared/lib/gold-text#goldText'],
  ['아이템 아이콘', '#entities/character#ItemIcon'],
  ['로딩 상태', '#shared/ui/LoadingLine#LoadingLine']
]
const productPath = /^(?:apps\/(?:web|internal)|packages\/ui)\/src\/.+\.tsx$/u
const supportPath = /(?:\/testing\/|\.(?:stories|fixture|test)\.)/u

function ratio(hits, total) {
  const rate = total === 0 ? null : hits / total

  return { hits, total, rate }
}

export function searchMetrics(catalog) {
  const failures = []
  for (const [query, expected] of queries) {
    const matches = searchCatalog(catalog, query)
    const found = matches.map((item) => item.importPath + '#' + item.name)
    if (!found.includes(expected)) {
      failures.push({ query, expected, found })
    }
  }

  const result = ratio(queries.length - failures.length, queries.length)

  return { ...result, failures }
}

function isStaticRender(checker, expression) {
  const binding = checker.getSymbolAtLocation(expression)
  const declaration = binding?.declarations?.[0]
  if (!declaration || !ts.isImportSpecifier(declaration)) {
    return false
  }
  const name = declaration.propertyName ?? declaration.name

  return (
    name.text === 'renderToStaticMarkup' &&
    declaration.parent.parent.parent.moduleSpecifier.text === 'react-dom/server'
  )
}

function classify(root, checker, file, exportName) {
  const symbol = checker.getSymbolAtLocation(file)
  if (!symbol) {
    return 'review'
  }
  const exports = checker.getExportsOfModule(symbol)
  const story = exports.find((item) => item.name === exportName)?.valueDeclaration
  if (!story) {
    return 'review'
  }
  const evidence = new Set()
  const staticNodes = new Set()
  const reactNodes = new Set()
  function visit(node, asHtml = false) {
    const visited = asHtml ? staticNodes : reactNodes
    if (visited.has(node) || ts.isTypeNode(node)) {
      return
    }
    visited.add(node)
    if (ts.isIdentifier(node)) {
      const binding = ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node)
      if (!binding) {
        return
      }
      const imported = binding.declarations?.[0]
      if (
        imported &&
        ts.isImportClause(imported) &&
        imported.parent.moduleSpecifier.text.endsWith('.html?raw')
      ) {
        evidence.add('html')

        return
      }
      const target =
        binding.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(binding) : binding
      const decl = target.valueDeclaration
      if (!decl) {
        return
      }
      const source = relative(root, decl.getSourceFile().fileName).split(sep).join('/')
      if (
        source.includes('node_modules/') ||
        (supportPath.test(source) && decl.getSourceFile() !== file)
      ) {
        return
      }

      if (decl.getSourceFile() !== file && productPath.test(source)) {
        const parent = node.parent
        if (
          ((ts.isJsxOpeningElement(parent) || ts.isJsxSelfClosingElement(parent)) &&
            parent.tagName === node) ||
          (ts.isPropertyAssignment(parent) &&
            ts.isIdentifier(parent.name) &&
            parent.name.text === 'component' &&
            parent.initializer === node)
        ) {
          evidence.add(asHtml ? 'static' : 'react')
        }

        return
      }

      if (ts.isFunctionDeclaration(decl) || ts.isVariableDeclaration(decl)) {
        visit(decl, asHtml)
      }

      return
    }
    const staticCall = ts.isCallExpression(node) && isStaticRender(checker, node.expression)
    ts.forEachChild(node, (child) => visit(child, asHtml || staticCall))
  }
  visit(story)
  const ownRender =
    ts.isVariableDeclaration(story) &&
    story.initializer &&
    ts.isObjectLiteralExpression(story.initializer) &&
    story.initializer.properties.some((prop) => prop.name?.getText(file) === 'render')
  if (!ownRender && evidence.size === 0) {
    const meta = file.statements.find(ts.isExportAssignment)
    if (meta) {
      visit(meta)
    }
  }

  for (const kind of ['react', 'static', 'html']) {
    if (evidence.has(kind)) {
      return kind
    }
  }

  return 'review'
}

function summarize(rows) {
  const counts = { html: 0, static: 0, react: 0, review: 0 }
  for (const row of rows) {
    counts[row.kind]++
  }

  const direct = ratio(counts.react, rows.length)
  const includingStatic = ratio(counts.react + counts.static, rows.length)

  return { ...counts, direct, includingStatic }
}

function cohort(rows) {
  const reusable = rows.filter((row) => row.eligibility === 'reusable')

  const all = summarize(rows)
  const eligible = summarize(reusable)
  const unspecified = rows.filter((row) => row.eligibility === 'unknown').length

  return { all, reusable: eligible, unspecified }
}

export function boardMetrics(root, entries) {
  const web = resolve(root, 'apps/web')
  const config = resolve(web, 'tsconfig.paths.json')
  const { compilerOptions } = JSON.parse(readFileSync(config, 'utf8'))
  const boards = entries
    .filter((entry) => entry.type === 'story' && entry.title.startsWith('Boards/'))
    .map((entry) => {
      const file = resolve(root, 'apps/storybook', entry.importPath)

      return { ...entry, file }
    })
  const program = ts.createProgram(
    boards.map((board) => board.file),
    {
      ...compilerOptions,
      baseUrl: web,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.ReactJSX,
      noLib: true,
      types: []
    }
  )
  const checker = program.getTypeChecker()
  const rows = boards
    .map(({ id, file, exportName, tags = [] }) => {
      const source = program.getSourceFile(file)
      const kind = source ? classify(root, checker, source, exportName) : 'review'
      const reusable = tags.includes('ui-reusable')
      const excluded = tags.includes('ui-static')
      const declared = reusable ? 'reusable' : 'excluded'
      const eligibility = reusable === excluded ? 'unknown' : declared

      return { id, kind, eligibility }
    })
    .sort((a, b) => a.id.localeCompare(b.id, 'en'))

  const all = cohort(rows)
  const previous = cohort(rows.filter((row) => baseline.has(row.id)))
  const added = cohort(rows.filter((row) => !baseline.has(row.id)))
  const review = rows.filter((row) => row.kind === 'review').map((row) => row.id)

  return { all, previous, added, review, rows }
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '../../..')
  const entries = storyEntries()
  const boards = boardMetrics(root, entries)
  const search = searchMetrics(buildCatalog(root, entries))
  console.log(JSON.stringify({ boards, search }, null, 2))
}
