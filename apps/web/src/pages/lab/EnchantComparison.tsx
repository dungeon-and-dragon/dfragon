import { isEnchantCategory, LAB_ITEM_TIERS, type LabItemTier } from '@dfragon/lib/lab-items'
import { numberFormatter } from '@dfragon/lib/number-format'
import { type EnchantRole, SCORE_TONES } from '#entities/character'
import { useEnchantOptions } from '#entities/item'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { valueDelta } from '#shared/ui/value-delta'
import type { QuoteSection } from './enchant-quote'
import { enchantStats } from './enchant-stats'
import type { CharacterComparison } from './equipped-slot'
import { type EnchantScoreResult, useEnchantScore } from './useEnchantScore'

const APPROXIMATE = 'border-0 border-b border-dotted border-fg-subtle'
const decimal = numberFormatter({ maximumFractionDigits: 2 })
const integer = numberFormatter({ maximumFractionDigits: 0 })

const COMPARISON_ROWS = {
  dealer: [
    ['최종 데미지', 'finalDamage', '%'],
    ['모든 속성 강화', 'allElements', ''],
    ['공격력 증폭', 'amplification', '%']
  ],
  buffer: [
    ['버프 패시브 스킬', 'passive', 'Lv'],
    ['올스탯', 'allStats', '']
  ]
} as const

export function EnchantComparisonSkeleton({ role }: { role: EnchantRole }) {
  return (
    <div className="lab-enchants-comparison lab-enchants-comparison-skeleton">
      <table>
        <thead>
          <tr>
            <th>
              <span className="skeleton-text skeleton-text-xs w-12" />
            </th>
            {LAB_ITEM_TIERS.map((tier) => (
              <th key={tier}>
                <span className="skeleton-text w-8" />
                <span className="lab-enchants-comparison-count">
                  <span className="skeleton-text skeleton-text-xs w-6" />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARISON_ROWS[role].map(([, key]) => (
            <tr key={key}>
              <th>
                <span className="skeleton-text w-4/5 max-w-[96px]" />
              </th>
              {LAB_ITEM_TIERS.map((tier) => (
                <td key={tier}>
                  <span className="skeleton-text w-8" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type ScoreProps = {
  comparison: CharacterComparison
  role: EnchantRole
  sections: readonly QuoteSection[]
}

export function EnchantScore({ comparison, role, sections }: ScoreProps) {
  const { score } = useEnchantScore(comparison, role, sections)

  return <EnchantScoreValue score={score} role={role} />
}

export function EnchantScoreValue({
  score,
  role
}: {
  score: EnchantScoreResult
  role: EnchantRole
}) {
  if (score.status === 'loading') {
    return <span aria-busy="true" className="skeleton inline-block h-4 w-12" />
  }

  if (score.status !== 'success') {
    return <span className="text-fg-subtle">{MISSING_VALUE}</span>
  }

  const delta = valueDelta(score)

  return (
    <span className="inline-flex flex-col items-end tabular-nums">
      <strong
        className={`${SCORE_TONES[role]} ${score.scoreNote ? APPROXIMATE : ''}`}
        title={score.scoreNote}
        aria-description={score.scoreNote}
      >
        {integer.format(score.simulated)}
      </strong>
      <span
        className={`${delta.tone} ${score.deltaNote ? APPROXIMATE : ''}`}
        title={score.deltaNote}
        aria-description={score.deltaNote}
      >
        ({delta.text})
      </span>
    </span>
  )
}

type Preset = { tier: LabItemTier; sections: readonly QuoteSection[] }

export function EnchantComparison({
  presets,
  role,
  comparison,
  active
}: {
  presets: readonly Preset[]
  role: EnchantRole
  comparison: CharacterComparison | null
  active: LabItemTier | null
}) {
  const options = useEnchantOptions()
  const slots = comparison?.slots ?? (options.status === 'success' ? options.value.slots : [])
  const buffer = role === 'buffer' ? comparison : null
  const baseline = buffer
    ? enchantStats(presets[0]?.sections ?? [], role, slots, buffer.detail, 'worn')
    : null
  const columns = presets.map(({ tier, sections }) => {
    const simulatedSections = buffer
      ? sections.map((section) => ({
          ...section,
          rows: section.rows.map((row) =>
            isEnchantCategory(row.category) && row.selected ? { ...row, included: true } : row
          )
        }))
      : sections

    return {
      tier,
      sections: simulatedSections,
      stats: enchantStats(simulatedSections, role, slots, comparison?.detail)
    }
  })
  const rows = COMPARISON_ROWS[role]

  return (
    <div className="lab-enchants-comparison">
      <table aria-label="핵심 옵션">
        <thead>
          <tr>
            <th scope="col">마법부여</th>
            {columns.map(({ tier, stats }) => (
              <th key={tier} scope="col" aria-current={active === tier}>
                {tier}
                <span className="lab-enchants-comparison-count font-normal text-fg-muted">
                  {integer.format(stats.count)}부위
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, key, unit]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              {columns.map(({ tier, stats }) => {
                if (!stats.count || !stats.complete) {
                  return (
                    <td key={tier} data-selected={active === tier}>
                      {MISSING_VALUE}
                    </td>
                  )
                }

                const delta = baseline
                  ? valueDelta({ baseline: baseline[key], simulated: stats[key] })
                  : null

                return (
                  <td key={tier} data-selected={active === tier}>
                    {decimal.format(stats[key]) + unit}
                    {delta && <span className={`block ${delta.tone}`}>({delta.text})</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
        {comparison && (
          <tfoot>
            <tr className="lab-enchants-score">
              <th scope="row">{role === 'dealer' ? '장비 점수' : '버프 점수'}</th>
              {columns.map(({ tier, sections }) => (
                <td key={tier} data-selected={active === tier}>
                  <EnchantScore comparison={comparison} role={role} sections={sections} />
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
