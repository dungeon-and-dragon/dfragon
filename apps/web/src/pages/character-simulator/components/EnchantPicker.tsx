import { LAB_ITEM_TIERS } from '@dfragon/lib/lab-items'
import { Tooltip } from '@dfragon/ui'
import { type EnchantOption, ItemIcon, ItemName, itemRarityOfGrade } from '#entities/character'
import type { LabEnchantCard } from '#entities/item'
import {
  sameEnchantLabels,
  type SimulatorSlot,
  type SlotDraft
} from '#pages/character-simulator/model/simulator-draft'
import { ItemPrice } from './ItemPriceRow'
import { EnchantText } from './SlotControls'

function EnchantCandidate({
  options,
  cards,
  selected,
  worn,
  onSelect
}: {
  options: readonly EnchantOption[]
  cards: readonly LabEnchantCard[]
  selected: boolean
  worn: boolean
  onSelect: () => void
}) {
  const card = cards[0]
  const rarity = itemRarityOfGrade(card?.itemRarity)
  const primary = options.filter(({ emphasized }) => emphasized)
  const summary = primary.length ? primary : options

  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        disableTouch
        render={
          <button
            type="button"
            aria-pressed={selected}
            onClick={onSelect}
            className="focus-ring-inset flex min-w-0 cursor-pointer items-center gap-3 rounded-control border border-line bg-canvas px-3 py-2 text-left transition-colors hover:border-line-strong aria-pressed:border-signal aria-pressed:bg-surface aria-pressed:shadow-selected"
          >
            <ItemIcon itemId={card?.itemId ?? null} src={card?.iconUrl} rarity={rarity} size="sm" />
            <span className="flex min-w-0 grow flex-col gap-1 text-xs">
              <span className="flex items-center gap-2">
                <span className="min-w-0 truncate font-medium text-fg">
                  {summary.length ? (
                    summary.map(({ label }) => label).join(', ')
                  ) : (
                    <EnchantText options={summary} />
                  )}
                </span>
                {worn && (
                  <span className="shrink-0 rounded-badge bg-inset px-2 py-1 text-2xs font-medium text-signal">
                    착용 중
                  </span>
                )}
              </span>
              {cards.length > 0 && (
                <span className="flex flex-wrap items-center gap-2 text-2xs text-fg-muted">
                  {cards.map((price, index) => (
                    <span
                      key={price.itemName}
                      className={index === 0 ? 'text-fg-warning' : undefined}
                    >
                      <ItemPrice price={price} />
                    </span>
                  ))}
                </span>
              )}
            </span>
          </button>
        }
      />
      {card && (
        <Tooltip.Popup>
          <div className="flex flex-col gap-1 py-1 text-left">
            {cards.map(({ itemName, itemRarity }) => (
              <ItemName key={itemName} name={itemName} rarity={itemRarityOfGrade(itemRarity)} />
            ))}
            <EnchantText options={options} />
          </div>
        </Tooltip.Popup>
      )}
    </Tooltip.Root>
  )
}

export function EnchantPicker({
  slot,
  draft,
  onChange
}: {
  slot: SimulatorSlot
  draft: SlotDraft
  onChange: (patch: Partial<SlotDraft>) => void
}) {
  const worn = slot.enchants.length
    ? slot.enchantChoices.find(({ options }) => sameEnchantLabels(slot.enchants, options))
    : undefined
  const selected = draft.enchantId ?? worn?.id ?? null
  const chooseWorn = () => onChange({ enchantId: null })

  return (
    <Tooltip.Provider>
      <div
        className="flex flex-col gap-3 p-4"
        role="group"
        aria-label={`${slot.slotName ?? slot.slotId} 마법부여`}
      >
        {!worn && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-fg-subtle">현재</span>
            <EnchantCandidate
              options={slot.enchants}
              cards={[]}
              selected={selected === null}
              worn
              onSelect={chooseWorn}
            />
          </div>
        )}
        {slot.enchantChoicesStatus === 'error' && (
          <p className="m-0 text-xs text-fg-subtle">마법부여 목록을 불러오지 못했습니다.</p>
        )}
        {LAB_ITEM_TIERS.map((tier) => {
          const choices = slot.enchantChoices.filter((choice) => choice.tier === tier)
          if (choices.length === 0) {
            return null
          }

          return (
            <div key={tier} className="flex flex-col gap-2">
              <span className="text-xs font-medium text-fg-subtle">{tier}</span>
              <div
                className="grid gap-2 md:grid-cols-2"
                role="group"
                aria-label={`${tier} 마법부여`}
              >
                {choices.map((choice) => {
                  const isWorn = worn?.id === choice.id
                  const choose = isWorn ? chooseWorn : () => onChange({ enchantId: choice.id })

                  return (
                    <EnchantCandidate
                      key={choice.id}
                      options={choice.options}
                      cards={choice.cards}
                      selected={selected === choice.id}
                      worn={isWorn}
                      onSelect={choose}
                    />
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </Tooltip.Provider>
  )
}
