import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import {
  isEnchantCategory,
  LAB_ITEM_CATEGORIES,
  LAB_ITEM_TIERS,
  type LabItemCategory,
  type LabItemTier
} from '@dfragon/lib/lab-items'
import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import { Button, ChipGroup, Tooltip } from '@dfragon/ui'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useRef, useState } from 'react'
import {
  type CharacterIdentity,
  type EnchantRole,
  SelectedCharacterCard,
  displayJobName
} from '#entities/character'
import { characterDetailQuery } from '#entities/character-detail'
import { enchantOptionsQuery } from '#entities/item'
import { isDevelopmentSite } from '#shared/config/development-site'
import { goldText } from '#shared/lib/gold-text'
import { PageNote } from '#shared/ui/PageNote'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { SimulatorSummaryBar, useScrolledPast } from '#widgets/character-page-header'
import { CharacterPickerDialog, CharacterPickerTrigger } from '#widgets/character-table'
import { CharacterSearchBox } from '#widgets/global-bar'
import { useLabItems } from './api/useLabItems'
import { developmentEnchantGroups } from './development-enchants'
import { EnchantComparison, EnchantScoreValue } from './EnchantComparison'
import { EnchantGroup } from './EnchantGroup'
import {
  EnchantPickerSkeleton,
  EnchantPresetsSkeleton,
  EnchantQuoteSkeleton
} from './EnchantLoading'
import {
  formatUnifiedGold,
  lastCheckedAtOf,
  presetComparisonSections,
  type QuoteChanges,
  type ResolvedSlot,
  quoteOf,
  quoteOptionsOf
} from './enchant-quote'
import type { CharacterComparison } from './equipped-slot'
import { useEnchantScore } from './useEnchantScore'
import './lab-enchants.css'

const integer = numberFormatter()

const ROLE_CHOICES = [
  { value: 'dealer', label: '딜러' },
  { value: 'buffer', label: '버퍼' }
] as const

function PresetButton({
  tier,
  active,
  total,
  onSelect
}: {
  tier: LabItemTier
  active: boolean
  total: number
  onSelect: (tier: LabItemTier) => void
}): React.JSX.Element {
  function handleClick(): void {
    onSelect(tier)
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={handleClick}
      className="lab-enchants-preset focus-ring"
    >
      <span className="lab-enchants-preset-inner">
        <span>{tier}</span>
        <span className="lab-enchants-preset-price">{formatUnifiedGold(total)}</span>
      </span>
    </button>
  )
}

export function LabEnchantsPage(): React.JSX.Element {
  const client = useQueryClient()
  const result = useLabItems()
  const loading = result.status === 'loading'
  const mobile = useMediaQuery('(width < 768px)', {})
  const restorePickerFocus = useRef(false)
  const pickerTriggerRef = useCallback((button: HTMLButtonElement | null) => {
    if (button && restorePickerFocus.current) {
      restorePickerFocus.current = false
      button.focus()
    }
  }, [])
  const [comparison, setComparison] = useState<CharacterComparison | null>(null)
  const character = comparison?.detail ?? null
  const [pickerOpen, setPickerOpen] = useState(false)
  const [role, setRole] = useState<EnchantRole>('dealer')
  const characterRole = character?.card?.role
  const scoreComparison =
    characterRole && (characterRole === 'buffer' ? 'buffer' : 'dealer') === role ? comparison : null
  const [presetTier, setPresetTier] = useState<LabItemTier>('종결')
  const [changes, setChanges] = useState<QuoteChanges>({})
  const showsPriceExamples =
    isDevelopmentSite && result.status === 'success' && result.value.groups.length === 0
  const groups = result.status === 'success' ? result.value.groups : null
  const items = showsPriceExamples ? developmentEnchantGroups : groups
  const options = useMemo(
    () => quoteOptionsOf(items ?? [], role, comparison),
    [items, role, comparison]
  )
  const presets = useMemo(
    () =>
      LAB_ITEM_TIERS.map((tier) => {
        const { totalGold, sections } = quoteOf(options, tier)

        return { tier, total: totalGold, sections }
      }),
    [options]
  )
  const summary = useMemo(
    () => quoteOf(options, presetTier, changes),
    [options, presetTier, changes]
  )
  const isCustomized = summary.customized
  const hasQuote =
    isCustomized || summary.sections.some(({ rows }) => rows.some((row) => row.selected))
  const customComparison = items && hasQuote && isCustomized ? scoreComparison : null
  const [watchQuote, scrolledPastQuote] = useScrolledPast()
  const barComparison = items && scrolledPastQuote ? scoreComparison : null
  const simulationSections = isCustomized
    ? summary.sections
    : presetComparisonSections(summary.sections, role === 'buffer' && scoreComparison !== null)
  const { score, simulation } = useEnchantScore(
    customComparison ?? barComparison,
    role,
    simulationSections,
    true
  )
  const characterCounts = summary.counts
  const lastCheckedAt = lastCheckedAtOf(groups ?? [])
  const totalLabel = character !== null ? '추가 예상 비용' : '총 예상 비용'

  async function loadCharacterComparison(
    identity: CharacterIdentity
  ): Promise<CharacterComparison> {
    const [detail, options] = await Promise.all([
      client.fetchQuery(characterDetailQuery(identity)),
      client.fetchQuery(enchantOptionsQuery)
    ])

    return { detail, slots: options.slots, slotItems: options.slotItems }
  }

  function applyCharacter(selection: CharacterComparison): void {
    setComparison(selection)
    setRole(selection.detail.card?.role === 'buffer' ? 'buffer' : 'dealer')
    setChanges({})
    setPickerOpen(false)
  }

  function openPicker(): void {
    setPickerOpen(true)
  }

  function handleClearCharacter(): void {
    restorePickerFocus.current = mobile
    setComparison(null)
    setChanges({})
  }

  function handleRoleChange(nextRole: EnchantRole): void {
    setRole(nextRole)
    setChanges((previous) => {
      const next: QuoteChanges = {}
      for (const category of LAB_ITEM_CATEGORIES) {
        const change = previous[category]
        if (change) {
          const { itemName, ...rest } = change
          if (character && isEnchantCategory(category)) {
            delete rest.included
          }
          next[category] = rest
        }
      }

      return next
    })
  }

  function handlePresetClick(nextTier: LabItemTier): void {
    setPresetTier(nextTier)
    setChanges({})
  }

  function handleReset(): void {
    setChanges({})
  }

  function onInclude(slots: readonly ResolvedSlot[], included: boolean): void {
    setChanges((previous) => {
      const next = { ...previous }
      for (const { category, defaultIncluded } of slots) {
        const change = { ...previous[category] }
        if (included === defaultIncluded) {
          delete change.included
        } else {
          change.included = included
        }
        next[category] = change
      }

      return next
    })
  }

  function onTierChange(category: LabItemCategory, tier: LabItemTier): void {
    setChanges((previous) => {
      const included = previous[category]?.included
      const change = character === null && included !== undefined ? { tier, included } : { tier }

      return { ...previous, [category]: change }
    })
  }

  function onSelectCandidate(category: LabItemCategory, itemName: string): void {
    setChanges((previous) => ({ ...previous, [category]: { ...previous[category], itemName } }))
  }

  if (items && !items.some((group) => group.items.length)) {
    return <p className="section state">마법부여 카드가 없습니다.</p>
  }

  const resetButton = (
    <div className="max-sm:hidden">
      <Button type="button" variant="secondary" size="sm" onClick={handleReset}>
        초기화
      </Button>
    </div>
  )

  const picker = items && character === null && (
    <div className="flex items-center gap-2 max-[768px]:order-first">
      <CharacterPickerTrigger ref={pickerTriggerRef} onClick={openPicker} />
      {isCustomized && resetButton}
    </div>
  )

  const characterPicker = loading ? <EnchantPickerSkeleton /> : picker

  const statusBadges = (
    <div className="lab-enchants-status-badges">
      <span className="lab-enchants-owned-badge">보유 {formatNumber(characterCounts.owned)}</span>
      <span className="lab-enchants-upgrade-badge">
        업그레이드 {formatNumber(characterCounts.upgrade)}
      </span>
      {characterCounts.missing > 0 && (
        <span className="lab-enchants-missing-badge">
          미부여 {formatNumber(characterCounts.missing)}
        </span>
      )}
    </div>
  )

  return (
    <section
      aria-label="장비 마법부여"
      className="lab-enchants [--summary-height:var(--height-row)] max-md:[--summary-height:calc(var(--height-row)+var(--spacing-6))]"
    >
      {character !== null && (
        <section aria-label="선택한 캐릭터" className="lab-enchants-character">
          {mobile ? (
            <>
              <SelectedCharacterCard detail={character} onClear={handleClearCharacter} />
              {statusBadges}
            </>
          ) : (
            <>
              <div className="lab-enchants-character-active">
                <span className="lab-enchants-character-name">
                  {character.character.characterName}
                </span>
                <span className="lab-enchants-character-meta">
                  {[
                    character.character.serverName,
                    displayJobName(character.character, character.card?.role)
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
                {character.character.fame !== null && (
                  <span className="lab-enchants-character-fame">
                    명성 {formatNumber(character.character.fame)}
                  </span>
                )}
                {statusBadges}
              </div>
              <div className="lab-enchants-character-actions">
                <CharacterPickerTrigger placeholder="다른 캐릭터 검색" onClick={openPicker} />
                <Button type="button" variant="secondary" size="sm" onClick={handleClearCharacter}>
                  해제
                </Button>
              </div>
            </>
          )}
        </section>
      )}

      <div className="lab-enchants-controls">
        {mobile && characterPicker}
        <div className="lab-enchants-filters">
          <div className="lab-enchants-role-row">
            <SegmentedChips>
              <ChipGroup
                aria-label="역할"
                items={ROLE_CHOICES}
                value={role}
                onValueChange={handleRoleChange}
              />
            </SegmentedChips>
            {isCustomized && (
              <div className="sm:hidden">
                <Button type="button" variant="secondary" size="sm" onClick={handleReset}>
                  초기화
                </Button>
              </div>
            )}
          </div>
          {loading && <EnchantPresetsSkeleton />}
          {items && (
            <div role="group" aria-label="등급 프리셋" className="lab-enchants-presets">
              {presets.map(({ tier, total }) => (
                <PresetButton
                  key={tier}
                  tier={tier}
                  active={presetTier === tier}
                  total={total}
                  onSelect={handlePresetClick}
                />
              ))}
            </div>
          )}
        </div>
        {!mobile && characterPicker}
        {!picker && isCustomized && resetButton}
      </div>

      <CharacterPickerDialog
        open={pickerOpen}
        current={character?.character}
        onOpenChange={setPickerOpen}
        SearchBox={CharacterSearchBox}
        loadCharacter={loadCharacterComparison}
        onCharacterLoaded={applyCharacter}
      />

      {loading && <EnchantQuoteSkeleton role={role} />}
      {result.status === 'error' && (
        <p role="alert" className="section state state-error">
          마법부여 카드를 받지 못했습니다.
        </p>
      )}
      {items && (
        <div ref={watchQuote} className="lab-enchants-overview">
          <EnchantComparison
            presets={presets}
            comparison={scoreComparison}
            role={role}
            active={isCustomized ? null : presetTier}
          />
          {showsPriceExamples && (
            <p className="lab-enchants-price-example m-0 px-3 text-xs text-fg-muted">
              2026. 12. 22. 기준 가격 예시
            </p>
          )}
          {hasQuote ? (
            <section aria-label="예상 견적" className="lab-enchants-summary">
              <div className="lab-enchants-summary-metrics">
                <div className="lab-enchants-total-block">
                  <span className="lab-enchants-metric-label">
                    <span>{totalLabel}</span>
                    <span className="tabular-nums">{formatNumber(summary.includedCount)}부위</span>
                  </span>
                  <div className="lab-enchants-total-value-row">
                    <Tooltip.Root>
                      <Tooltip.Trigger
                        delay={0}
                        closeDelay={0}
                        render={
                          <span tabIndex={0} className="lab-enchants-total-value focus-ring">
                            {formatUnifiedGold(summary.totalGold)}
                          </span>
                        }
                      />
                      <Tooltip.Popup side="bottom" align="start" sideOffset={6}>
                        <span className="tooltip-card block px-2 py-1 tabular-nums">
                          {goldText(summary.totalGold)}
                        </span>
                      </Tooltip.Popup>
                    </Tooltip.Root>
                  </div>
                </div>

                {customComparison && (
                  <div className="lab-enchants-total-block">
                    <span className="lab-enchants-metric-label">변경 후 점수</span>
                    <EnchantScoreValue role={role} score={score} />
                  </div>
                )}

                <div className="lab-enchants-subtotals">
                  <div className="lab-enchants-subtotal">
                    <span className="lab-enchants-metric-label">마법부여</span>
                    <span className="lab-enchants-subtotal-value">
                      {formatUnifiedGold(summary.enchantGold)}
                    </span>
                  </div>
                  <div className="lab-enchants-subtotal">
                    <span className="lab-enchants-metric-label">칭호, 크리쳐, 오라</span>
                    <span className="lab-enchants-subtotal-value">
                      {formatUnifiedGold(summary.accessoryGold)}
                    </span>
                  </div>
                </div>
              </div>

              {summary.currencies.length > 0 && (
                <div className="lab-enchants-summary-meta">
                  {summary.currencies.map(([name, count]) => (
                    <span key={name} className="lab-enchants-currency-chip">
                      {name} {integer.format(count)}
                    </span>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <p className="section state">{presetTier} 마법부여 카드가 없습니다.</p>
          )}
        </div>
      )}

      {barComparison && (
        <SimulatorSummaryBar
          skillRates={false}
          shown={scrolledPastQuote}
          detail={barComparison.detail}
          simulation={simulation}
        />
      )}

      {items && hasQuote && (
        <>
          <div className="lab-enchants-colhead" aria-hidden="true">
            <span />
            <span>부위</span>
            <span>등급</span>
            <span>아이템</span>
            <span>핵심 옵션</span>
            <span className="text-right">명성</span>
            <span className="text-right">가격</span>
          </div>

          {summary.sections.map((section) => (
            <EnchantGroup
              key={`${section.group.id}-${mobile}`}
              mobile={mobile}
              section={section}
              role={role}
              actions={{ onInclude, onTierChange, onSelectCandidate }}
            />
          ))}
        </>
      )}

      {lastCheckedAt !== null && (
        <PageNote>
          {'마지막 업데이트 '}
          <RelativeTime at={lastCheckedAt} />
        </PageNote>
      )}
    </section>
  )
}
