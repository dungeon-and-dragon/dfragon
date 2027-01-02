export { editArtifacts } from './artifacts.js'
export {
  simulatorCatalogChanges,
  type SimulationMeta,
  type SimulatorCatalogChanges
} from './catalog-changes.js'
export type { AppliedSimulation, OathUpgrade, WornCharacter } from './applied-simulation.js'
export { appliedSimulation, oathSection, records } from './applied-simulation.js'
export type { AvatarEdit, AvatarPresetChoice, AvatarPresetJob } from './avatar.js'
export {
  avatarItemIds,
  avatarPresetJobOf,
  editAvatar,
  editAvatarEmblems,
  editBuffPlatinum,
  hasAvatarEdit,
  needsAvatarMainStat,
  needsCatalogAvatarMainStat,
  simulatedAvatar
} from './avatar.js'
export {
  editBuffLevel,
  editSwitchingEquipment,
  simulatedBuff,
  validateLegendarySwitching
} from './buff.js'
export type { CardFameOf } from './fame.js'
export type { EnchantCardIndex, EnchantCardRow } from './enchant-card-fames.js'
export { enchantCardFame, indexEnchantCards } from './enchant-card-fames.js'
export type { SectionSnapshot } from './worn-card-history.js'
export {
  ambiguousWornCards,
  CARD_HISTORY_SECTIONS,
  wornCardFameFromHistory
} from './worn-card-history.js'
export { missingOathItemIds, simulatedFame, wornFame } from './fame.js'
export type { SimulationFeatures } from './engine-version.js'
export { supportsSimulation } from './engine-version.js'
export type { EquipmentChange, LabEnchantSlots } from './equipment.js'
export {
  changesEnchant,
  chosenCardNames,
  editEquipment,
  needsMainStat,
  simulatedEquipment,
  toNeopleEnchant,
  wornMainStat
} from './equipment.js'
export {
  addedItemSlots,
  editEquipmentItems,
  equipmentItemIds,
  withEquipmentItems
} from './equipment-items.js'
export { EquipmentSimulationFailure } from './failure.js'
export type { EquipmentSimulationFailureKind } from './failure.js'
export type { OathChanges, OathCrystalChange } from './oath.js'
export { editOath, hasOathEdit, simulatedOath } from './oath.js'
export type { LabSlotItemGroups, SimulatedSlotItems, SlotItemChanges } from './slot-items.js'
export {
  addsSlotItems,
  changesSlotItems,
  editSlotItems,
  hasSlotItemEdits,
  simulatedSlotItems,
  simulationInputOf,
  slotItemIds
} from './slot-items.js'
export { addedWeaponSlots, editWeapon, weaponItemIds, withWeapon } from './weapon.js'
export { simulatorPresetChanges, type SimulatorPresetChanges } from './preset.js'
