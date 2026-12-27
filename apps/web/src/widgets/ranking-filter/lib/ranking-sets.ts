import type { OathCatalog } from '#entities/catalog'
import {
  catalogOptionNamesOf,
  equipmentSetShortName,
  type FameRankingSetFilter,
  type IsFilterChoicePublic,
  oathOptionShortName,
  oathSetShortName,
  type RankedCharacter,
  type SetStats
} from '#entities/ranking'

export type SetChoice = Readonly<{ value: string; label: string }>

export type SetSelection = Readonly<{
  options: readonly SetChoice[]
  selectedLabel?: string
}>

export type SetChoices = Readonly<{
  equipment: SetSelection
  oath: SetSelection
  oathOption: SetSelection
}>

function byCountDesc<Item extends { count: number }>(a: Item, b: Item): number {
  return b.count - a.count
}

function oathNameOf(
  stats: SetStats | null,
  catalog: OathCatalog | null,
  setId: number
): string | null {
  const catalogSet = catalog?.sets.find((set) => set.setId === setId)
  if (catalogSet !== undefined) {
    return catalogSet.name
  }

  const counted = stats?.oathSets.find((set) => set.setId === setId)
  if (counted === undefined) {
    return null
  }

  return counted.name
}

function equipmentLabelOf(stats: SetStats | null, setId: string): string {
  const counted = stats?.equipmentSets.find((set) => set.setId === setId)
  const name = counted !== undefined ? counted.name : null

  return equipmentSetShortName(setId, name)
}

function oathLabelOf(stats: SetStats | null, catalog: OathCatalog | null, setId: number): string {
  const name = oathNameOf(stats, catalog, setId)
  if (name === null) {
    return String(setId)
  }

  return oathSetShortName(name)
}

function optionLabelOf(
  stats: SetStats | null,
  catalog: OathCatalog | null,
  setId: number,
  option: string
): string {
  const name = oathNameOf(stats, catalog, setId)
  const catalogNames = catalogOptionNamesOf(catalog, setId)

  return oathOptionShortName(name, option, catalogNames)
}

function optionChoicesOf(
  stats: SetStats | null,
  catalog: OathCatalog | null,
  setId: number,
  isChoicePublic: IsFilterChoicePublic
): SetChoice[] {
  const id = String(setId)

  if (!isChoicePublic('oathSet', id)) {
    return []
  }

  const catalogNames = catalogOptionNamesOf(catalog, setId)
  const counted = stats?.oathSets.find((set) => set.setId === setId)
  const countedNames = (counted?.options ?? []).flatMap(({ name }) => {
    if (name === null || catalogNames.includes(name)) {
      return []
    }

    return [name]
  })

  return [...catalogNames, ...countedNames]
    .filter((option) => isChoicePublic('oathOption', id, option))
    .map((option) => {
      const label = optionLabelOf(stats, catalog, setId, option)

      return { value: option, label }
    })
}

export function setChoicesOf(
  stats: SetStats | null,
  catalog: OathCatalog | null,
  { equipmentSetId, oathSetId, oathSetOption }: FameRankingSetFilter,
  isChoicePublic: IsFilterChoicePublic
): SetChoices {
  const equipment = (stats?.equipmentSets ?? [])
    .toSorted(byCountDesc)
    .flatMap(({ setId, name }) => {
      if (setId === null || !isChoicePublic('equipmentSet', setId)) {
        return []
      }

      const label = equipmentSetShortName(setId, name)

      return [{ value: setId, label }]
    })
  const oath = (stats?.oathSets ?? []).toSorted(byCountDesc).flatMap(({ setId }) => {
    if (setId === null || !isChoicePublic('oathSet', String(setId))) {
      return []
    }

    const label = oathLabelOf(stats, catalog, setId)
    const value = String(setId)

    return [{ value, label }]
  })

  const selectedEquipment =
    equipmentSetId !== undefined ? equipmentLabelOf(stats, equipmentSetId) : undefined
  const selectedOath = oathSetId !== undefined ? oathLabelOf(stats, catalog, oathSetId) : undefined
  const options =
    oathSetId !== undefined ? optionChoicesOf(stats, catalog, oathSetId, isChoicePublic) : []
  const selectedOption =
    oathSetId !== undefined && oathSetOption !== undefined
      ? optionLabelOf(stats, catalog, oathSetId, oathSetOption)
      : undefined

  return {
    equipment: { options: equipment, selectedLabel: selectedEquipment },
    oath: { options: oath, selectedLabel: selectedOath },
    oathOption: { options, selectedLabel: selectedOption }
  }
}

export function setFilterLabel(
  stats: SetStats | null,
  catalog: OathCatalog | null,
  { equipmentSetId, oathSetId, oathSetOption }: FameRankingSetFilter
): string | null {
  const labels: string[] = []
  if (equipmentSetId !== undefined) {
    labels.push(equipmentLabelOf(stats, equipmentSetId))
  }

  if (oathSetId !== undefined && oathSetOption !== undefined) {
    labels.push(optionLabelOf(stats, catalog, oathSetId, oathSetOption))
  } else if (oathSetId !== undefined) {
    labels.push(oathLabelOf(stats, catalog, oathSetId))
  }

  if (labels.length === 0) {
    return null
  }

  return labels.join(' ')
}

export type RankingSetLines = Readonly<{ equipment: string | null; oath: string | null }>

export function rankingSetLines(
  { equipmentSet, oathSet }: Pick<RankedCharacter, 'equipmentSet' | 'oathSet'>,
  catalog: OathCatalog | null
): RankingSetLines {
  const equipment =
    equipmentSet !== null ? equipmentSetShortName(equipmentSet.id, equipmentSet.name) : null
  if (oathSet === null) {
    return { equipment, oath: null }
  }

  if (oathSet.option === null) {
    const oath = oathSetShortName(oathSet.name)

    return { equipment, oath }
  }

  const catalogNames = catalogOptionNamesOf(catalog, oathSet.id)
  const oath = oathOptionShortName(oathSet.name, oathSet.option, catalogNames)

  return { equipment, oath }
}
