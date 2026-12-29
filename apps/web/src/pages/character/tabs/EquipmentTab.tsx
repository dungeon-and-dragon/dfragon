import { matchingOathSetId } from '@dfragon/lib/oath-set-options'
import { useOathCatalog } from '#entities/catalog'
import {
  EQUIPMENT_SET_POINT_BONUS,
  type EquipmentView,
  ItemName,
  OATH_SET_POINT_BONUS,
  type OathView,
  toEquipmentView,
  toOathView
} from '#entities/character'
import { BuffStrip } from './buff/BuffStrip'
import { buffViewOf } from './buff/buff-view'
import type { CharacterTabProps } from './character-tab-props'
import { OathDetails } from './OathDetails'
import { EquipmentTable } from './equipment/EquipmentTable'
import { itemClasses, itemTableClasses } from './equipment/item-classes'
import { SetPoint } from './equipment/item-parts'

export function EquipmentTab({ detail }: CharacterTabProps): React.JSX.Element {
  const view = toEquipmentView(detail)
  const oath = detail.oath !== null ? toOathView(detail.oath) : null
  const oathSet = oath?.set ?? null
  const equipmentSet = view.set
  const buff = buffViewOf(detail)

  return (
    <div className={itemTableClasses.root}>
      {(equipmentSet !== null || oath !== null || buff !== null) && (
        <div className="@container border-b border-line">
          <div className="flex flex-col gap-2 px-4 py-3 md:px-3 @min-[1100px]:flex-row @min-[1100px]:items-center @min-[1100px]:gap-6 @min-[1100px]:py-2">
            {(equipmentSet !== null || oathSet !== null || buff !== null) && (
              <div className={itemClasses.stripGroup}>
                {equipmentSet !== null && <EquipmentStrip set={equipmentSet} />}
                {oathSet !== null && (
                  <OathSetStrip set={oathSet} setId={detail.oath?.setInfo?.setId ?? null} />
                )}
                {buff !== null && <BuffStrip view={buff} character={detail.character} />}
              </div>
            )}
            {detail.oath !== null && oath !== null && (
              <OathDetails oath={detail.oath} view={oath} />
            )}
          </div>
        </div>
      )}
      <EquipmentTable view={view} />
    </div>
  )
}

function SetIcon({ setId, label }: { setId: number | null; label: string }): React.JSX.Element {
  const catalog = useOathCatalog()
  const icon =
    catalog.status === 'success'
      ? catalog.value?.sets.find((set) => set.setId === setId)?.icon
      : null

  if (!icon) {
    return <span className="size-game-icon max-sm:mr-1" role="img" aria-label={label} />
  }

  return (
    <img
      src={icon}
      alt={label}
      className="size-game-icon rounded-icon [image-rendering:pixelated] max-sm:mr-1"
    />
  )
}

function EquipmentStrip({ set }: { set: NonNullable<EquipmentView['set']> }): React.JSX.Element {
  return (
    <div className={itemClasses.stripRow}>
      <SetIcon setId={matchingOathSetId(set.id)} label="장비" />
      <ItemName name={set.name} rarity={set.rarity} />
      {set.point !== null && <SetPoint point={set.point} rule={EQUIPMENT_SET_POINT_BONUS} />}
    </div>
  )
}

function OathSetStrip({
  set,
  setId
}: {
  set: NonNullable<OathView['set']>
  setId: number | null
}): React.JSX.Element {
  return (
    <div className={itemClasses.stripRow}>
      <SetIcon setId={setId} label="서약" />
      <ItemName name={set.name} rarity={set.rarity} />
      {set.point !== null && <SetPoint point={set.point} rule={OATH_SET_POINT_BONUS} />}
    </div>
  )
}
