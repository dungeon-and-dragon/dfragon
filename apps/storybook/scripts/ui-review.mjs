import { fileURLToPath } from 'node:url'
import { storyEntries } from './find-ui.mjs'
import { buildCatalog, isCatalogStory } from './ui-catalog.mjs'
import { changedUiFiles } from './ui-changes.mjs'
import { duplicateWarnings } from './ui-duplicates.mjs'
import { tokenWarnings } from './ui-tokens.mjs'

const COMMENT_LINE = /^\s*(?:\/\/|\*\s|\/\*.*\*\/\s*$|\{\/\*.*\*\/\}\s*$|<!--.*-->\s*$)/u
const ORB_TABLE = /OrbTable|CharacterComparisonTable|auction2697\/ComparisonTable|보주 비교/u
const CHARACTER_CELL = /CharacterCell|모험단|캐릭터 표/u
const ENCHANTMENT = /EnchantLines|groupEnchant|마법부여/u
const CHARACTER_METRIC = /CharacterMetric|ScoreValue|명성|장비 점수|버프 점수/u
const AUCTION_PRICE = /AuctionCardPrice|goldText|gold-text|골드|카드 최저가/u
const DOMAINS = [
  {
    compareOrbs: true,
    match: CHARACTER_CELL,
    api: 'CharacterCell',
    importPath: '#widgets/character-table',
    story: 'ui-example-adventure-list',
    reason: '캐릭터 셀의 긴 이름, 서버와 직업 배치를 비교합니다.'
  },
  {
    compareOrbs: true,
    match: ENCHANTMENT,
    api: 'EnchantLines',
    importPath: '#entities/character',
    story: 'ui-example-equipment',
    reason: '착용 옵션의 주요 스탯 강조, 부 스탯, 미부여와 누락을 구분합니다.'
  },
  {
    compareOrbs: true,
    match: CHARACTER_METRIC,
    api: 'CharacterMetric',
    importPath: '#widgets/character-table',
    story: 'ui-example-character-metrics',
    reason: '명성과 역할별 점수 색, 0과 누락, 근사값과 증감을 확인합니다.'
  },
  {
    match: AUCTION_PRICE,
    api: 'AuctionCardPrice',
    importPath: '#entities/item',
    story: 'ui-example-missing-price',
    reason: '가격 없음과 0 골드를 구분하고 만, 억 단위 경계를 비교합니다.'
  }
]

function reviewTargets(file, catalog, stories) {
  const rows = file.source.split('\n')
  const changed = [...file.lines]
    .map((line) => rows[line - 1])
    .filter((row) => !COMMENT_LINE.test(row))
    .join('\n')

  if (!changed.trim()) {
    return []
  }

  const text = file.path + '\n' + changed
  const targets = new Map()

  function add(id, api, reason) {
    if (id && !targets.has(id)) {
      targets.set(
        id,
        file.path + ' → ' + api + ' — ' + reason + ' http://localhost:6006/?path=/story/' + id
      )
    }
  }

  for (const { match, api, importPath, story, reason, compareOrbs } of DOMAINS) {
    const hit = match.exec(text) ?? (compareOrbs ? ORB_TABLE.exec(text) : null)

    if (hit) {
      const item = catalog.find((record) => record.name === api && record.importPath === importPath)

      if (item) {
        add(stories.get(story), item.importPath + ' ' + api, hit[0] + ' 관련 후보. ' + reason)
      }
    }
  }

  for (const item of catalog) {
    const defined = item.source === file.path

    if (!defined && !(item.uses.includes(file.path) && changed.includes(item.name))) {
      continue
    }

    const id = item.representative[0] ?? item.direct[0] ?? item.indirect[0]
    const cause = defined ? '구현 파일 변경' : '사용처의 심벌 변경'
    const reason = item.description || '간접 사용 여부와 표시 상태를 확인합니다.'
    add(id, item.importPath + ' ' + item.name, cause + ' 후보. ' + reason)
  }

  return [...targets.values()]
}

export function reviewUi(root, files, loadEntries = storyEntries) {
  if (!files.length) {
    return []
  }

  const messages = files
    .flatMap(tokenWarnings)
    .map(
      ({ path, line, kind, value }) =>
        `${path}:${line} ${kind} ${value} 대신 디자인 토큰을 사용할 수 있는지 확인합니다.`
    )

  const stories = new Map()
  let catalog

  try {
    const entries = loadEntries()
    catalog = buildCatalog(root, entries)

    for (const entry of entries) {
      for (const tag of entry.tags ?? []) {
        if (isCatalogStory(entry) && tag.startsWith('ui-example-')) {
          stories.set(tag, entry.id)
        }
      }
    }
  } catch (error) {
    messages.push('Storybook 인덱스를 읽지 못해 화면 추천을 생략합니다. ' + error.message)
    catalog = buildCatalog(root, [])
  }

  const targets = []

  for (const file of files) {
    for (const { path, line, kind, name, importPath, usage } of duplicateWarnings(file, catalog)) {
      messages.push(
        `${path}:${line} ${kind} 후보. ${importPath}의 ${name} 사용을 검토합니다. 예시 ${usage}`
      )
    }

    targets.push(...reviewTargets(file, catalog, stories))
  }

  if (targets.length) {
    messages.push(
      '390px와 1280px에서 비교할 후보입니다. 실제 변경과 관련 있는지 검토하세요.',
      ...targets
    )
  }

  return messages
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('../../../', import.meta.url))
  for (const message of reviewUi(root, changedUiFiles(root, process.argv[2]))) {
    console.log(message)
  }
}
