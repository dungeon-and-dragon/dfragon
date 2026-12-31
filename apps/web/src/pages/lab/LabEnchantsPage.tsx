import { useMediaQuery } from '@base-ui/react/unstable-use-media-query'
import {
  isEnchantCategory,
  LAB_ITEM_CATEGORIES,
  LAB_ITEM_TIERS,
  type LabItemCategory,
  type LabItemTier
} from '@dfragon/lib/lab-items'
import { formatNumber, numberFormatter } from '@dfragon/lib/number-format'
import {
  Button,
  ChipGroup,
  CloseIcon,
  ExternalLinkIcon,
  IconButton,
  SearchIcon,
  Tooltip
} from '@dfragon/ui'
import { type Ref, useCallback, useId, useMemo, useRef, useState } from 'react'
import {
  type CharacterDetailView,
  CharacterSummary,
  type EnchantRole,
  displayJobName
} from '#entities/character'
import { isDevelopmentSite } from '#shared/config/development-site'
import { goldText } from '#shared/lib/gold-text'
import { MISSING_VALUE } from '#shared/lib/missing-value'
import { NEW_TAB_LINK } from '#shared/lib/navigation'
import { PageNote } from '#shared/ui/PageNote'
import { RelativeTime } from '#shared/ui/RelativeTime'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { useLabItems } from './api/useLabItems'
import { CharacterPickerDialog } from './CharacterPickerDialog'
import { developmentEnchantGroups } from './development-enchants'
import { EnchantComparison, EnchantScore } from './EnchantComparison'
import { EnchantGroup } from './EnchantGroup'
import {
  formatUnifiedGold,
  lastCheckedAtOf,
  type QuoteChanges,
  type ResolvedSlot,
  quoteOf,
  quoteOptionsOf
} from './enchant-quote'
import type { CharacterComparison } from './equipped-slot'
import './lab-enchants.css'

const integer = numberFormatter()

const ROLE_CHOICES = [
  { value: 'dealer', label: '딜러' },
  { value: 'buffer', label: '버퍼' }
] as const

function CharacterPickerTrigger({
  placeholder,
  onClick,
  ref
}: {
  placeholder: string
  onClick: () => void
  ref?: Ref<HTMLButtonElement>
}): React.JSX.Element {
  return (
    <button
      ref={ref}
      type="button"
      aria-haspopup="dialog"
      onClick={onClick}
      className="lab-enchants-picker-trigger focus-ring"
    >
      <span className="lab-enchants-picker-scope">전체 서버</span>
      <span className="lab-enchants-picker-divider" aria-hidden="true" />
      <span className="lab-enchants-picker-placeholder">{placeholder}</span>
      <span className="lab-enchants-picker-icon" aria-hidden="true">
        <SearchIcon className="size-icon-sm" />
      </span>
    </button>
  )
}

function MobileCharacterCard({
  detail,
  onClear
}: {
  detail: CharacterDetailView
  onClear: () => void
}): React.JSX.Element {
  const summaryId = useId()
  const { character } = detail
  const name = character.characterName?.trim()
  const detailHref = `/c/${encodeURIComponent(character.serverId)}/${encodeURIComponent(character.characterId)}`

  return (
    <div className="flex min-w-0 items-center gap-x-1 rounded-panel border border-line-input bg-canvas pe-1 max-[360px]:gap-x-0 max-[360px]:pe-0">
      <a
        href={detailHref}
        {...NEW_TAB_LINK}
        aria-label={name ? `${name} 캐릭터 상세 (새 탭)` : '캐릭터 상세 (새 탭)'}
        aria-describedby={summaryId}
        data-clarity-mask="true"
        className="box-border flex min-h-[56px] min-w-0 flex-1 items-center rounded-panel py-1 ps-2 text-fg no-underline transition-colors focus-ring-inset hover:bg-inset max-[360px]:ps-1"
      >
        <span id={summaryId} className="flex min-w-0 grow items-center gap-2 max-[375px]:gap-1">
          <CharacterSummary
            character={{
              ...character,
              characterName: name || MISSING_VALUE,
              role: detail.card?.role ?? null
            }}
            afterName={
              <ExternalLinkIcon
                aria-hidden="true"
                className="size-icon-sm shrink-0 text-fg-muted"
              />
            }
          />
        </span>
      </a>
      <IconButton
        type="button"
        size="md"
        aria-label="해제"
        icon={<CloseIcon className="size-icon-sm" />}
        onClick={onClear}
      />
    </div>
  )
}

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
  const result = useLabItems()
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
  const characterCounts = summary.counts
  const lastCheckedAt = lastCheckedAtOf(groups ?? [])
  const totalLabel = character !== null ? '추가 예상 비용' : '총 예상 비용'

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
      <CharacterPickerTrigger
        ref={pickerTriggerRef}
        placeholder="캐릭터 불러오기"
        onClick={openPicker}
      />
      {isCustomized && resetButton}
    </div>
  )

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
    <section aria-label="장비 마법부여" className="lab-enchants">
      {character !== null && (
        <section aria-label="선택한 캐릭터" className="lab-enchants-character">
          {mobile ? (
            <>
              <MobileCharacterCard detail={character} onClear={handleClearCharacter} />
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
        {mobile && picker}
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
        {!mobile && picker}
        {!picker && isCustomized && resetButton}
      </div>

      <CharacterPickerDialog
        open={pickerOpen}
        current={character?.character}
        onOpenChange={setPickerOpen}
        onCharacterLoaded={applyCharacter}
      />

      {result.status === 'loading' && (
        <div aria-busy="true" className="p-4">
          <span className="skeleton h-[280px]" />
        </div>
      )}
      {result.status === 'error' && (
        <p role="alert" className="section state state-error">
          마법부여 카드를 받지 못했습니다.
        </p>
      )}
      {items && (
        <div className="lab-enchants-overview">
          <EnchantComparison
            presets={presets}
            comparison={scoreComparison}
            role={role}
            active={isCustomized ? null : presetTier}
          />
          {showsPriceExamples && (
            <p className="lab-enchants-price-example m-0 px-4 text-xs text-fg-muted">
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

                {isCustomized && scoreComparison && (
                  <div className="lab-enchants-total-block">
                    <span className="lab-enchants-metric-label">변경 후 점수</span>
                    <EnchantScore
                      debounceInitial
                      comparison={scoreComparison}
                      role={role}
                      sections={summary.sections}
                    />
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
              key={section.group.id}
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
