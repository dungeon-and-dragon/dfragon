import { Chip, Tooltip } from '@dfragon/ui'
import { ItemIcon, ItemName } from '#entities/character'
import {
  blackFangConversionOf,
  selectedWeaponItem,
  type SimulatorSlot,
  type SlotDraft,
  type VariantChoice
} from '#pages/character-simulator/model/simulator-draft'
import { ConversionPriceRow } from './SlotControls'

const WEAPON_GRADES = ['유니크', '레전더리', '에픽', '태초']
const EQUIPMENT_GRADES = [
  '레어',
  '유니크',
  '레전더리',
  '에픽',
  '잠식',
  '축성',
  '흑아',
  '태초',
  '유일'
]

function gradeOf({ variant, weapon }: VariantChoice): string {
  if (variant && variant.kind !== '일반') {
    return variant.kind
  }

  if (weapon) {
    return weapon.rarity
  }

  if (variant) {
    return variant.rarity
  }

  return ''
}

export function EquipmentPicker({
  slot,
  draft,
  narrow,
  onChange
}: {
  slot: SimulatorSlot
  draft: SlotDraft
  narrow: boolean
  onChange: (next: Partial<SlotDraft>) => void
}) {
  const chosen = slot.variants.find(({ id }) => id === draft.variantId)
  const weaponItem = selectedWeaponItem(chosen, draft)
  const name = weaponItem?.itemName ?? chosen?.name ?? slot.itemName
  const itemId = weaponItem?.itemId ?? chosen?.itemId ?? slot.itemId
  const rarity = chosen?.rarity ?? slot.rarity
  const labels = slot.weaponTypes.length ? WEAPON_GRADES : EQUIPMENT_GRADES
  const activeConversion = chosen ? blackFangConversionOf(slot, chosen.id) : null
  const groups = Map.groupBy(
    slot.variants.filter(({ weapon }) => !weapon?.tuned),
    gradeOf
  )
  const order = [...new Set([...labels, ...groups.keys()])]
  const reset = () => onChange({ variantId: null })

  return (
    <Tooltip.Provider>
      <div className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-canvas px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <ItemIcon itemId={itemId} rarity={rarity} size="sm" />
            <ItemName name={name} rarity={rarity} />
            {chosen && (
              <span className="text-fg-subtle">
                {gradeOf(chosen)} {chosen.weapon ? chosen.name : ''}
              </span>
            )}
          </div>
          {activeConversion && <ConversionPriceRow name={activeConversion} />}
        </div>
        <div
          className={narrow ? 'flex flex-col gap-3' : 'flex flex-wrap gap-6'}
          role="group"
          aria-label={`${slot.slotName ?? slot.slotId} 교체`}
        >
          {slot.wornVariantId === null && slot.variants.length > 0 && (
            <Chip pressed={draft.variantId === null} onPressedChange={reset}>
              <ItemIcon itemId={slot.itemId} rarity={slot.rarity} />
              <ItemName name={slot.itemName} rarity={slot.rarity} weight="normal" />
            </Chip>
          )}
          {order.map((grade) => {
            const variants = groups.get(grade)
            if (!variants?.length) {
              return null
            }

            return (
              <div key={grade} className="flex flex-col gap-2">
                <span className="text-xs font-medium text-fg-subtle">{grade}</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label={grade}>
                  {variants.map((variant) => {
                    const selected =
                      draft.variantId === variant.id ||
                      (chosen?.weapon?.tuned === true &&
                        variant.weapon?.line === '기본' &&
                        variant.rarity === chosen.rarity)
                    const itemName = variant.weapon?.item.itemName ?? variant.name
                    const choose = () => onChange({ variantId: variant.id })
                    const icon = <ItemIcon itemId={variant.itemId} rarity={variant.rarity} />
                    const conversion = blackFangConversionOf(slot, variant.id)

                    if (narrow) {
                      return (
                        <Chip key={variant.id} pressed={selected} onPressedChange={choose}>
                          {icon}
                          <ItemName
                            name={variant.weapon ? `${variant.name} (${itemName})` : itemName}
                            rarity={variant.rarity}
                            weight="normal"
                          />
                        </Chip>
                      )
                    }

                    return (
                      <Tooltip.Root key={variant.id}>
                        <Tooltip.Trigger
                          disableTouch
                          render={
                            <button
                              type="button"
                              aria-label={
                                variant.weapon ? `${grade} ${variant.name} ${itemName}` : itemName
                              }
                              aria-pressed={selected}
                              onClick={choose}
                              className="focus-ring-inset flex cursor-pointer flex-col items-center gap-1 rounded-control border border-line bg-canvas p-2 transition-colors hover:border-line-strong aria-pressed:border-signal aria-pressed:bg-surface aria-pressed:shadow-selected"
                            >
                              {icon}
                              {variant.weapon && (
                                <span className="text-xs text-fg-muted">{variant.name}</span>
                              )}
                            </button>
                          }
                        />
                        <Tooltip.Popup>
                          <div className="flex flex-col gap-1 py-1 text-left">
                            <ItemName name={itemName} rarity={variant.rarity} />
                            <span className="text-xs text-fg-muted">
                              {grade} {variant.weapon ? variant.name : ''}
                              {variant.weapon?.line === '해방' && ', 개방률 0~100%'}
                              {variant.weapon?.line === '기본' &&
                                variant.rarity === 'primordial' &&
                                ', 조율 0~III, 완료'}
                            </span>
                            {conversion && <ConversionPriceRow name={conversion} />}
                          </div>
                        </Tooltip.Popup>
                      </Tooltip.Root>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </Tooltip.Provider>
  )
}
