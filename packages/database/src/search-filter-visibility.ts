import type { DatabaseClient } from './client.js'
import type { SearchFilterKind, SearchFilterVisibility } from './generated/prisma/client.js'
import { readItemAdoption, type ItemAdoption } from './item-adoption.js'
import { readSetAdoption, type SetAdoption } from './set-adoption.js'

export type SearchFilterKey = {
  kind: SearchFilterKind
  id: string
  option: string | null
}

export type SearchFilterChange = SearchFilterKey & { shown: boolean }

export type SearchFilterChoice = SearchFilterChange & {
  name: string
  slotId: string | null
  typeDetail: string | null
  rarity: string | null
  level: number | null
  count: number
}

function choiceKey({ kind, id, option }: SearchFilterKey): string {
  return JSON.stringify([kind, id, option])
}

export async function readShownSearchFilters(client: DatabaseClient): Promise<SearchFilterKey[]> {
  return client.$queryRaw<SearchFilterKey[]>`
    SELECT choice.kind::text AS kind, choice.id, NULLIF(choice.option_name, '') AS option
    FROM search_filter_visibility choice
    WHERE choice.shown AND (
      choice.kind <> 'oathOption'
      OR EXISTS (
        SELECT 1 FROM search_filter_visibility parent
        WHERE parent.kind = 'oathSet' AND parent.id = choice.id AND parent.shown
      )
    )
    ORDER BY choice.kind, choice.id, choice.option_name`
}

function choiceFromSaved({ optionName, ...row }: SearchFilterVisibility): SearchFilterChoice {
  const option = optionName || null

  return { ...row, option, count: 0 }
}

function setChoice(
  kind: SearchFilterKind,
  id: string,
  name: string,
  count: number,
  option: string | null = null
): SearchFilterChoice {
  return {
    kind,
    id,
    option,
    name,
    count,
    slotId: null,
    typeDetail: null,
    rarity: null,
    level: null,
    shown: false
  }
}

function setChoices({ equipmentSets, oathSets }: SetAdoption): SearchFilterChoice[] {
  const choices: SearchFilterChoice[] = []

  for (const { setId, name, count } of equipmentSets) {
    if (setId !== null) {
      const choice = setChoice('equipmentSet', setId, name ?? setId, count)
      choices.push(choice)
    }
  }

  for (const { setId, name, count, options } of oathSets) {
    if (setId === null) {
      continue
    }

    const id = String(setId)
    const setName = name ?? id
    const choice = setChoice('oathSet', id, setName, count)
    choices.push(choice)

    for (const option of options) {
      if (option.name?.trim()) {
        const choice = setChoice('oathOption', id, setName, option.count, option.name)
        choices.push(choice)
      }
    }
  }

  return choices
}

const NON_SEARCH_ITEM_SLOTS = new Set(['TITLE', 'CREATURE', 'WEAPON_AVATAR'])

function itemChoices({ slots }: ItemAdoption): SearchFilterChoice[] {
  return slots.flatMap(({ slotId, items }) => {
    if (NON_SEARCH_ITEM_SLOTS.has(slotId)) {
      return []
    }

    const kind = slotId === 'WEAPON' ? 'weapon' : 'uniqueItem'

    return items.map(({ itemId, name, typeDetail, rarity, level, count }) => ({
      kind,
      id: itemId,
      option: null,
      name,
      slotId,
      typeDetail,
      rarity,
      level,
      count,
      shown: false
    }))
  })
}

export async function readSearchFilterChoices(
  client: DatabaseClient
): Promise<SearchFilterChoice[]> {
  const [sets, items, saved] = await Promise.all([
    readSetAdoption(client, { sample: 'all' }),
    readItemAdoption(client, { sample: 'all' }),
    client.searchFilterVisibility.findMany({
      orderBy: [{ kind: 'asc' }, { id: 'asc' }, { optionName: 'asc' }]
    })
  ])
  const choices = new Map<string, SearchFilterChoice>()

  for (const row of saved) {
    const choice = choiceFromSaved(row)
    choices.set(choiceKey(choice), choice)
  }

  for (const choice of [...setChoices(sets), ...itemChoices(items)]) {
    const key = choiceKey(choice)
    const stored = choices.get(key)
    const shown = stored?.shown ?? false
    choices.set(key, { ...choice, shown })
  }

  return [...choices.values()]
}

export async function changeSearchFilterVisibility(
  client: DatabaseClient,
  change: SearchFilterChange
): Promise<SearchFilterChange | null> {
  const choices = await readSearchFilterChoices(client)
  const key = choiceKey(change)
  const choice = choices.find((candidate) => choiceKey(candidate) === key)

  if (choice === undefined) {
    return null
  }

  const { kind, id, option, shown } = change
  const { name, slotId, typeDetail, rarity, level } = choice
  const optionName = option ?? ''
  const metadata = { name, slotId, typeDetail, rarity, level }

  await client.searchFilterVisibility.upsert({
    where: { kind_id_optionName: { kind, id, optionName } },
    create: { kind, id, optionName, shown, ...metadata },
    update: { shown, ...metadata }
  })

  return change
}
