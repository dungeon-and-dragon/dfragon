import {
  EQUIPMENT_SET_POINT_BONUS,
  type EquipmentView,
  ItemName,
  itemPartClasses,
  OATH_SET_POINT_BONUS,
  type OathView,
  RarityBadge,
  toEquipmentView,
  toOathView
} from '#entities/character'
import { BuffStrip } from './buff/BuffStrip'
import { buffViewOf } from './buff/buff-view'
import type { CharacterTabProps } from './character-tab-props'
import { EquipmentTable } from './equipment/EquipmentTable'
import { itemClasses, itemTableClasses } from './equipment/item-classes'
import { SetPoint } from './equipment/item-parts'

export function EquipmentTab({ detail }: CharacterTabProps): React.JSX.Element {
  const view = toEquipmentView(detail)
  const oathSet = detail.oath !== null ? toOathView(detail.oath).set : null
  const buff = buffViewOf(detail)
  const hasEquipmentStrip = view.set !== null || view.mistLevel !== null

  return (
    <div className={itemTableClasses.root}>
      {(hasEquipmentStrip || oathSet !== null || buff !== null) && (
        <div className={itemClasses.stripGroup}>
          {hasEquipmentStrip && <EquipmentStrip view={view} />}
          {oathSet !== null && <OathSetStrip set={oathSet} />}
          {buff !== null && <BuffStrip view={buff} character={detail.character} />}
        </div>
      )}
      <EquipmentTable view={view} />
    </div>
  )
}

function EquipmentStrip({ view: { set, mistLevel } }: { view: EquipmentView }): React.JSX.Element {
  return (
    <div className={`${itemClasses.stripRow} max-sm:contents`}>
      {set !== null && (
        <>
          <span className="label">장비</span>
          <ItemName name={set.name} rarity={set.rarity} />
          {set.rarityName !== null && (
            <RarityBadge rarity={set.rarity}>{set.rarityName}</RarityBadge>
          )}
          {set.point !== null && <SetPoint point={set.point} rule={EQUIPMENT_SET_POINT_BONUS} />}
        </>
      )}
      {mistLevel !== null && (
        <span
          className={`${itemClasses.itemText} justify-self-end max-sm:order-last max-sm:col-span-full sm:col-start-6`}
        >
          <span className="label">안개 융화</span>
          <b className={`${itemPartClasses.name} num`}>{`Lv ${mistLevel}`}</b>
        </span>
      )}
    </div>
  )
}

function OathSetStrip({ set }: { set: NonNullable<OathView['set']> }): React.JSX.Element {
  return (
    <div className={itemClasses.stripRow}>
      <span className="label">서약</span>
      <ItemName name={set.name} rarity={set.rarity} />
      {set.rarityName !== null && <RarityBadge rarity={set.rarity}>{set.rarityName}</RarityBadge>}
      {set.point !== null && <SetPoint point={set.point} rule={OATH_SET_POINT_BONUS} />}
    </div>
  )
}
