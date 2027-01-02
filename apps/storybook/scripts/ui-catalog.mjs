import { readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import ts from 'typescript-compiler-api'

const descriptions = {
  '@dfragon/ui#NumericInput': '숫자 입력에 천 단위 쉼표를 표시한다.',
  '@dfragon/ui#TextFieldNumericInput': 'TextField에서 천 단위 쉼표가 있는 숫자 입력을 받는다.',
  '@dfragon/ui#NumberField': '증감 버튼이 있는 숫자 입력에 천 단위 쉼표를 표시한다.',
  '@dfragon/lib/number-format#formatNumber': '숫자 포맷에 천 단위 쉼표를 넣어 표시한다.',
  '@dfragon/lib/number-format#numberFormatter':
    '천 단위 쉼표가 포함된 숫자 포맷을 여러 값에 적용할 때 쓴다.',
  '#widgets/character-table#CharacterPickerTrigger':
    '마법부여와 강화, 증폭 계산기에서 캐릭터 검색 창을 여는 버튼이다.',
  '#widgets/character-table#CharacterPickerDialog':
    '서버와 이름으로 캐릭터를 검색하거나 내 모험단에서 캐릭터를 골라 불러온다.',
  '#widgets/character-table#CharacterCardContent':
    '검색 결과와 모험단 캐릭터 카드에 전신 이미지, 이름, 서버, 직업, 명성, 점수를 함께 보여 준다.',
  '#widgets/character-table#CharacterCell':
    '모험단 캐릭터 표, 서버, 이름, 직업을 조합한다. 레이드 열은 표에서 정한다.',
  '#widgets/character-page-header#BuffButton':
    '버프 강화 레벨을 표시하고 스킬 레벨과 짙편린 상세를 연다.',
  '#widgets/character-page-header#BuffStrip': '캐릭터의 버프 강화 스킬 아이콘과 레벨을 표시한다.',
  '#widgets/character-page-header#BuffSkillLevels':
    '버프 강화 부위별 스킬 레벨과 목표 수치를 비교한다.',
  '#widgets/character-page-header#SwitchingBars': '짙편린의 부위별 등급과 선택한 장비를 표시한다.',
  '#widgets/character-page-header#ScorePanel':
    '시뮬레이션의 현재 점수, 변경 후 점수, 차이를 표시한다.',
  '#widgets/character-page-header#SimulatorSummaryBar':
    '장비, 마법부여 시뮬레이션에서 서버, 캐릭터 이름, 점수를 상단에 고정한다.',
  '#widgets/character-table#CharacterMetric': '명성, 장비 점수, 버프 점수, 증감 수치를 표시한다.',
  '#widgets/character-table#ScoreValue': '장비 점수, 버프 점수의 근사값 정보가 있는 목록에서 쓴다.',
  '#widgets/character-table#CharacterComparisonTable':
    '장비 교체 비교표, 증감. 현재 마법부여와 명성, 점수 변화를 비교한다.',
  '#entities/character#SelectedCharacterCard':
    '선택한 캐릭터 요약 카드에 상세 링크와 해제 버튼을 표시한다.',
  '#entities/character#EnchantLines':
    '마법부여 부스탯, 주요 스탯. 좁은 화면에서 부 스탯을 숨기려면 hideMinorOnMobile을 쓴다.',
  '#entities/item#AuctionCardPrice':
    '경매 가격, 카드 최저가. 라벨과 골드 단위를 함께 표시한다. 가격 없음은 null이다.',
  '#shared/lib/gold-text#goldText':
    '골드 숫자 포맷. 카드 가격에서 단위를 뺀 숫자만 필요할 때 쓴다.',
  '#entities/character#ItemIcon': '아이템 아이콘, 등급 테두리를 표시한다.',
  '#shared/ui/ListBox#ListBox': '빈 상태, 오류 상태에서 제목과 목록을 감싼다.',
  '#shared/ui/TopLoadingBar#TopLoadingProvider':
    '상단 로딩 바를 한 번만 표시하고 마지막 작업이 끝나면 숨긴다.',
  '#shared/ui/use-top-loading#useTopLoading':
    '상단 로딩 바에 재계산, 추가 조회의 진행 상태를 연결한다.',
  '#shared/ui/LoadingLine#LoadingLine': '로딩 상태의 진행 표시를 상태 문구와 함께 쓴다.',
  '#shared/ui/SearchPanel#SearchPanel':
    '통합 검색, 장비 시뮬레이터, 내 모험단의 검색창과 결과 배치',
  '#shared/ui/StateMessage#StateMessage':
    '빈 상태, 오류 상태, 로딩 상태의 문구를 표시한다. 재시도와 표 스켈레톤은 화면이 맡는다.',
  '#features/adventure-search#AdventureNameForm': '모험단 이름 검색 폼',
  '#features/adventure-search#RecentAdventureList': '최근 본 모험단 검색 기록',
  '#widgets/verified-adventure#VerifiedAdventureGate': '인증한 모험단 선택 탭',
  '#widgets/auction-orb-choice#AuctionOrbChoice': '경매 보주 선택 카드'
}
const examples = {
  '#widgets/character-page-header#BuffButton': ['ui-example-character-buff'],
  '#widgets/character-page-header#BuffStrip': ['ui-example-character-buff'],
  '#widgets/character-page-header#BuffSkillLevels': ['ui-example-simulator-switching'],
  '#widgets/character-page-header#SwitchingBars': ['ui-example-simulator-switching'],
  '#widgets/character-page-header#ScorePanel': ['ui-example-simulation-summary'],
  '#widgets/character-page-header#SimulatorSummaryBar': ['ui-example-simulation-summary'],
  '#widgets/character-table#CharacterPickerTrigger': ['ui-example-character-picker-trigger'],
  '#widgets/character-table#CharacterPickerDialog': [
    'ui-example-enchant-roster',
    'ui-example-character-picker-results'
  ],
  '#widgets/character-table#CharacterCardContent': ['ui-example-character-cards'],
  '#widgets/character-table#CharacterCell': [
    'ui-example-name-overflow',
    'ui-example-adventure-list'
  ],
  '#widgets/character-table#CharacterMetric': ['ui-example-character-metrics'],
  '#widgets/character-table#ScoreValue': ['ui-example-character-metrics'],
  '#widgets/character-table#CharacterComparisonTable': [
    'ui-example-character-comparison',
    'ui-example-orb-comparison'
  ],
  '#entities/character#CharacterSummary': ['ui-example-character-summary'],
  '#entities/character#SelectedCharacterCard': ['ui-example-selected-character'],
  '#entities/character#EnchantLines': ['ui-example-buffer-enchants'],
  '#entities/item#AuctionCardPrice': ['ui-example-card-price', 'ui-example-missing-price'],
  '#shared/lib/gold-text#goldText': ['ui-example-card-price'],
  '#entities/character#ItemIcon': ['ui-example-missing-icon', 'ui-example-equipment'],
  '#widgets/auction-orb-choice#AuctionOrbChoice': ['ui-example-orb-comparison'],
  '#features/adventure-search#AdventureNameForm': ['ui-example-adventure-search'],
  '#features/adventure-search#RecentAdventureList': ['ui-example-recent-adventure-search'],
  '#widgets/verified-adventure#VerifiedAdventureGate': ['ui-example-verified-adventure'],
  '#shared/ui/SearchPanel#SearchPanel': ['ui-example-search-panel', 'ui-example-adventure-weekly'],
  '#shared/ui/ListBox#ListBox': ['ui-example-empty', 'ui-example-error'],
  '#shared/ui/StateMessage#StateMessage': [
    'ui-example-empty',
    'ui-example-error',
    'ui-example-pending'
  ],
  '#shared/ui/TopLoadingBar#TopLoadingProvider': ['ui-example-top-loading'],
  '#shared/ui/use-top-loading#useTopLoading': ['ui-example-top-loading'],
  '#shared/ui/LoadingLine#LoadingLine': ['ui-example-pending']
}
const excluded = /(?:\/(?:testing|__tests__|fixtures?)\/|\.(?:test|spec|fixture|handlers)\.)/u
const publicSlice = /^apps\/web\/src\/((?:entities|features|widgets)\/[^/]+)\/index\.tsx?$/u
const sharedUi = /^apps\/web\/src\/(shared\/ui\/.+)\.tsx$/u
const componentName = /^[A-Z][a-zA-Z0-9]*$/u
const whitespace = /\s+/gu
const publicModules = {
  'apps/web/src/shared/ui/use-top-loading.ts': '#shared/ui/use-top-loading',
  'apps/web/src/shared/lib/gold-text.ts': '#shared/lib/gold-text',
  'packages/lib/src/number-format.ts': '@dfragon/lib/number-format',
  'packages/ui/src/index.tsx': '@dfragon/ui'
}

function publicPath(path) {
  if (Object.hasOwn(publicModules, path)) {
    return publicModules[path]
  }

  const match = publicSlice.exec(path) ?? sharedUi.exec(path)

  if (!match) {
    return null
  }

  return '#' + match[1]
}

function project(root, stories) {
  const web = resolve(root, 'apps/web')
  const paths = resolve(web, 'tsconfig.paths.json')
  const { compilerOptions } = JSON.parse(readFileSync(paths, 'utf8'))
  const files = ts.sys
    .readDirectory(web + '/src', ['.tsx', '.ts'])
    .filter((file) => !excluded.test(file))
  const modules = Object.keys(publicModules).map((path) => resolve(root, path))

  return ts.createProgram([...files, ...modules, ...stories], {
    ...compilerOptions,
    baseUrl: web,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    noLib: true,
    types: []
  })
}

function reference(node, file) {
  if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
    return node.tagName
  }

  if (ts.isCallExpression(node)) {
    return node.expression
  }

  if (ts.isPropertyAssignment(node) && ['component', 'render'].includes(node.name.getText(file))) {
    return node.initializer
  }

  return undefined
}

function usageExample(file, node, ref, name) {
  const paired = ts.isJsxOpeningElement(node)
  const snippet = paired ? node.parent : node
  const start = snippet.getStart(file)
  let example = snippet.getText(file)
  const length = ref.getWidth(file)
  const offsets = paired
    ? [snippet.closingElement.tagName.getStart(file), ref.getStart(file)]
    : [ref.getStart(file)]

  for (const offset of offsets) {
    const index = offset - start
    example = example.slice(0, index) + name + example.slice(index + length)
  }

  return example.replace(whitespace, ' ')
}

export function isCatalogStory(entry) {
  return entry.type === 'story' && !entry.title.startsWith('Boards/')
}

export function buildCatalog(root, entries, links = examples) {
  const stories = entries.filter(isCatalogStory).map((entry) => {
    const file = resolve(root, 'apps/storybook', entry.importPath)

    return { ...entry, file }
  })
  const program = project(
    root,
    stories.map((story) => story.file)
  )
  const checker = program.getTypeChecker()
  const records = new Map()
  const sourcePath = (file) => relative(root, file.fileName).split(sep).join('/')
  const sources = program
    .getSourceFiles()
    .filter(
      (file) =>
        !file.isDeclarationFile &&
        !excluded.test(sourcePath(file)) &&
        !file.fileName.includes('/node_modules/')
    )
  function declaration(symbol) {
    if (!symbol) {
      return undefined
    }
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol

    return target.valueDeclaration
  }
  function exportsOf(file) {
    const symbol = checker.getSymbolAtLocation(file)

    if (!symbol) {
      return []
    }

    return checker.getExportsOfModule(symbol)
  }
  for (const file of sources) {
    const path = sourcePath(file)
    const importPath = publicPath(path)
    if (!importPath || path.endsWith('.stories.tsx')) {
      continue
    }
    for (const symbol of exportsOf(file)) {
      const name = symbol.name
      const node = declaration(symbol)
      const description = descriptions[importPath + '#' + name] ?? ''
      if (!node || (!componentName.test(name) && !description)) {
        continue
      }
      const source = sourcePath(node.getSourceFile())
      const uses = new Set()
      const direct = new Set()
      const indirect = new Set()
      const record = {
        name,
        importPath,
        source,
        description,
        uses,
        direct,
        indirect,
        example: ''
      }
      if (!records.has(node)) {
        records.set(node, [])
      }
      records.get(node).push(record)
    }
  }

  const edges = new Map()
  for (const file of sources) {
    const path = sourcePath(file)
    const product = path.startsWith('apps/web/src/') && !path.endsWith('.stories.tsx')
    function visit(node, owner) {
      const ownsCalls =
        ts.isExportAssignment(node) ||
        ts.isFunctionDeclaration(node) ||
        (ts.isVariableDeclaration(node) && ts.isSourceFile(node.parent.parent.parent))
      const parent = ownsCalls ? node : owner
      const ref = reference(node, file)
      if (ref) {
        const target = declaration(checker.getSymbolAtLocation(ref))
        const base = ts.isPropertyAccessExpression(ref)
          ? declaration(checker.getSymbolAtLocation(ref.expression))
          : null
        const callee = records.has(base) ? base : target
        if (callee) {
          if (!edges.has(parent)) {
            edges.set(parent, new Set())
          }
          edges.get(parent).add(callee)
          if (product && !ts.isPropertyAssignment(node) && callee.getSourceFile() !== file) {
            for (const record of records.get(callee) ?? []) {
              record.uses.add(path)
              const example = usageExample(
                file,
                node,
                records.has(base) ? ref.expression : ref,
                record.name
              )
              if (!record.example || example.length < record.example.length) {
                record.example = example
              }
            }
          }
        }
      }
      ts.forEachChild(node, (child) => visit(child, parent))
    }
    visit(file, file)
  }

  for (const story of stories) {
    const file = program.getSourceFile(story.file)
    if (!file) {
      continue
    }
    const symbols = exportsOf(file)
    const pending = symbols
      .filter((symbol) => symbol.name === 'default' || symbol.name === story.exportName)
      .map(declaration)
    const seen = new Set()
    for (const owner of pending) {
      if (seen.has(owner)) {
        continue
      }
      seen.add(owner)
      for (const callee of edges.get(owner) ?? []) {
        for (const record of records.get(callee) ?? []) {
          const kind = owner.getSourceFile() === file ? 'direct' : 'indirect'
          record[kind].add(story.id)
        }
        pending.push(callee)
      }
    }
  }

  const storyIds = new Map()
  for (const story of stories) {
    for (const tag of story.tags ?? []) {
      if (!tag.startsWith('ui-example-')) {
        continue
      }

      if (storyIds.has(tag)) {
        throw new Error('대표 story 태그 중복 ' + tag)
      }
      storyIds.set(tag, story.id)
    }
  }

  return [...records.values()]
    .flat()
    .map((record) => {
      const keys = links[record.importPath + '#' + record.name] ?? []
      const missingStories = keys.filter((key) => !storyIds.has(key))
      const representative = keys.map((key) => storyIds.get(key)).filter(Boolean)
      const uses = [...record.uses].sort()
      const direct = [...record.direct].sort()
      const indirect = [...record.indirect].filter((id) => !record.direct.has(id)).sort()

      return { ...record, uses, direct, indirect, representative, missingStories }
    })
    .sort(
      (a, b) => a.importPath.localeCompare(b.importPath, 'en') || a.name.localeCompare(b.name, 'en')
    )
}

export function searchCatalog(catalog, query) {
  const terms = query.toLowerCase().trim().split(whitespace)

  return catalog.filter((item) => {
    const text = [item.name, item.description, item.importPath].join(' ').toLowerCase()

    return terms.every((term) => text.includes(term))
  })
}

export function searchWebScreens(entries, query) {
  const terms = query.toLowerCase().trim().split(whitespace)

  return entries.filter(({ type, title, name, importPath }) => {
    if (
      type !== 'story' ||
      !title.startsWith('Screens/') ||
      !importPath.startsWith('../web/src/')
    ) {
      return false
    }

    const label = (title + ' ' + name).toLowerCase()

    return terms.every((term) => label.includes(term))
  })
}
