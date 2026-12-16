import { resolve } from 'node:path'
import { expect, test } from 'vitest'
import { buildCatalog } from './ui-catalog.mjs'
import { duplicateWarnings } from './ui-duplicates.mjs'

const root = resolve(import.meta.dirname, '../../..')
const catalog = buildCatalog(root, [])
const path = 'apps/web/src/pages/lab-auction-orbs/OrbTable.tsx'

function check(source, changed = source.split('\n').map((_, i) => i + 1)) {
  return duplicateWarnings({ path, source, lines: new Set(changed) }, catalog)
}

const original = `function enchantText(item) {
  const labels = groupEnchant(item, role)
  return labels.map(({ label }) => label).join(', ')
}
function Row() {
  const fameValue = <ValueWithDelta display="baseline" {...fame} />
  return <td>
    <ServerBadge serverId={serverId} />
    <Link to="/c/$serverId/$characterId">{characterName}</Link>
    <span>{job}</span>
  </td>
}`

test('보주 표에서 주요 옵션 강조와 수치 색이 빠진 구현, 직접 조합한 셀에 공개 API와 사용처를 제안한다', () => {
  const warnings = check(original)
  expect(warnings).toMatchObject([
    {
      path,
      line: 3,
      name: 'EnchantLines',
      importPath: '#entities/character'
    },
    { line: 6, name: 'CharacterMetric', importPath: '#widgets/character-table' },
    { line: 7, name: 'CharacterCell', importPath: '#widgets/character-table' }
  ])
  for (const { name, importPath, usage } of warnings) {
    const entry = catalog.find((item) => item.name === name && item.importPath === importPath)
    expect(entry.uses).toContain(usage)
    expect(usage).not.toBe(path)
  }
  expect(check(original, [9])).toMatchObject([{ line: 9, name: 'CharacterCell' }])
  expect(check(original, [1])).toEqual([])
  expect(
    check(`const options = groupEnchant(item, role)
    const enchant = <EnchantLines options={options} />
    const cell = <CharacterCell character={row} />
    const value = <CharacterMetric kind="fame" value={row.fame} />`)
  ).toEqual([])
})

test('딜러와 버퍼 점수 색을 따로 매핑하거나 골드 단위를 계산한 줄을 찾는다', () => {
  expect(
    check(`const tones = {dealer: 'text-score-dealer', buffer: 'text-score-buffer'}
    function formatGold(price) {return Math.floor(price / 10_000) + '만'}`)
  ).toMatchObject([
    {
      line: 1,
      name: 'SCORE_TONES',
      importPath: '#entities/character',
      usage: 'apps/web/src/widgets/character-table/ui/CharacterMetric.tsx'
    },
    { line: 2, name: 'goldText', importPath: '#shared/lib/gold-text' }
  ])
})

test('등급별 명성, 차트 점유율, 정밀 단가, 일반 라벨 목록과 단일 색은 별도 표현으로 둔다', () => {
  expect(
    check(`const fameClass = tier ? tierClasses[tier] : 'text-game-fame'
    const share = delta > 0 ? 'text-chart-1' : 'text-chart-8'
    const price = integer.format(unitPrice) + ' 골드'
    const labels = items.map(item => item.label).join(', ')
    const tones = {
      dealer: 'text-score-dealer',
      // buffer: 'text-score-buffer'
    }
    const note = { sample: 'text-score-dealer text-score-buffer' }
    const example = "groupEnchant().map(o => o.label).join(', ')"`)
  ).toEqual([])
})

test('테스트가 기대값을 독립적으로 정의한 점수 색상표는 제품 중복에서 제외한다', () => {
  const source = "const tones = {dealer: 'text-score-dealer', buffer: 'text-score-buffer'}"
  const file = {
    path: 'apps/web/src/testing/test-support/score-tone-class.ts',
    source,
    lines: new Set([1])
  }
  expect(duplicateWarnings(file, catalog)).toEqual([])
})
