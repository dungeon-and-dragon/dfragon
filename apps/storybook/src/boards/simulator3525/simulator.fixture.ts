import { buffSwitchingOf } from '@dfragon/lib/buff-switching'
import {
  EQUIPMENT_VARIANT_SLOTS,
  equipmentVariantsOf,
  findWeaponVariant,
  weaponVariantsOf,
  oathSets
} from '@dfragon/lib/equipment-variants'
import {
  enchantLabelsForDisplay,
  toEquipmentView,
  toItemView,
  type ItemView,
  type CharacterDetailView
} from '#entities/character'
import { storyCharacterDetail } from '#pages/character/api/character.fixture'
import { enchantOptionsFixture } from '#pages/character-simulator/api/enchant-options.fixture'
import { simulationScore } from '#pages/character-simulator/api/simulation.fixture'

export type Scene =
  | 'dealer'
  | 'changed'
  | 'bulk'
  | 'exchange'
  | 'save'
  | 'guest'
  | 'compare'
  | 'buffer'
  | 'emptyOath'
  | 'emptyWeapon'
  | 'loading'
  | 'error'
  | 'enhance'
  | 'tune'
  | 'avatar'
export const ARMOR = ['상의', '머리어깨', '하의', '신발', '벨트']
export const EMPTY = '미착용'
export const GRADES = ['유니크', '레전더리', '에픽', '태초']
export type Crystal = { grade: string; tune: number }
export type Row = {
  slot: string
  item: string
  items: ItemView[]
  enchant: string
  enchants: string[]
  kind: string
  level: number
  tune: number
}
const SLOT_IDS = ['WEAPON', ...EQUIPMENT_VARIANT_SLOTS] as const

function rowsOf(detail: CharacterDetailView, emptyWeapon: boolean): Row[] {
  const view = toEquipmentView(detail)
  const role = detail.card?.role === 'buffer' ? 'buffer' : 'dealer'

  return SLOT_IDS.flatMap((id) => {
    const worn = view.items.find((i) => i.slotId === id)
    if (!worn?.slotName || !worn.itemName) {
      return []
    }
    const weapon = id === 'WEAPON' ? findWeaponVariant(worn.itemId ?? '') : null
    const variants =
      id === 'WEAPON'
        ? weaponVariantsOf(weapon?.itemTypeDetail ?? '낫')
        : equipmentVariantsOf(view.set?.id ?? '', id)
    const enchant = worn.enchants[0]?.label ?? '없음'
    const options =
      enchantOptionsFixture.slots
        .find((s) => s.role === role && s.slotId === id)
        ?.tiers.flatMap((t) =>
          t.options.flatMap((o) =>
            enchantLabelsForDisplay(o.display, o.skillLevel, role)
              .slice(0, 1)
              .map((label) => label.label)
          )
        ) ?? []
    const empty = emptyWeapon && id === 'WEAPON'

    return [
      {
        slot: worn.slotName,
        item: empty ? EMPTY : worn.itemName,
        items: [worn, ...variants.map((v) => toItemView(v.item))],
        enchant: empty ? '없음' : enchant,
        enchants: [...new Set([enchant, ...options, '없음'])],
        kind: worn.reinforce?.kind === 'amplify' ? '증폭' : '강화',
        level: empty ? 0 : (worn.reinforce?.value ?? 0),
        tune: 0
      }
    ]
  })
}

function extrasOf(detail: CharacterDetailView) {
  const view = toEquipmentView(detail)
  const worn = {
    title: view.items.find((i) => i.slotId === 'TITLE'),
    creature: view.creature,
    aura: view.aura
  }
  const labels = { title: '칭호', creature: '크리쳐', aura: '오라' }

  return enchantOptionsFixture.slotItems.map(({ category, tiers }) => {
    const current = worn[category]
    const choices = tiers.flatMap((t) =>
      t.options.flatMap((o) =>
        o.cards.map((c) => toItemView({ ...c, itemName: c.gameItemName ?? c.itemName }))
      )
    )
    const item = current?.itemName ?? EMPTY
    const items = current ? [current, ...choices] : choices

    return { slot: labels[category], item, items }
  })
}

export function fixture(scene: Scene) {
  const role = scene === 'buffer' ? 'buffer' : 'dealer'
  const detail = storyCharacterDetail(role)
  const switching = buffSwitchingOf({
    role,
    jobName: detail.character.jobName,
    buff: detail.buff.equipment,
    skillStyle: detail.skillStyle
  })
  const oath = scene === 'emptyOath' ? null : detail.oath
  const crystals: Crystal[] = Array.from({ length: 11 }, (_, index) => {
    const crystal = oath?.crystal.find((c) => c.slotNo === index)
    const grade = crystal?.itemRarity ?? EMPTY
    const tune = crystal?.tune?.level ?? 0

    return { grade, tune }
  })
  const worn = {
    rows: rowsOf(detail, scene === 'emptyWeapon'),
    extras: extrasOf(detail),
    set: oath?.setInfo?.setName ?? oathSets()[0].name,
    body:
      oath?.info?.itemName === '영겁의 안개 서약'
        ? `${oath.info.itemName} (${oath.info.itemRarity})`
        : (oath?.info?.itemName ?? EMPTY),
    crystals,
    step: oath?.info?.oathUpgrade?.options.length ?? 0,
    avatar: '현재 착용 아바타',
    buff: switching?.level ?? 0,
    pieces: switching?.equipment?.count ?? 0
  }

  return {
    detail,
    role,
    switching,
    worn,
    score: simulationScore(role === 'dealer' ? 'equipment' : 'buff').value ?? 0
  } as const
}

export type Example = ReturnType<typeof fixture>
export type Draft = Example['worn']
export type EditProps = { draft: Draft; example: Example; edit: (patch: Partial<Draft>) => void }

export function amplified(worn: Draft): Draft {
  return {
    ...worn,
    rows: worn.rows.map((row) =>
      ARMOR.includes(row.slot) ? { ...row, kind: '증폭', level: 12 } : row
    )
  }
}

export function changed(worn: Draft): Draft {
  const bulk = amplified(worn)

  return {
    ...bulk,
    buff: worn.buff + 1,
    rows: bulk.rows.map((row, i) => {
      if (row.item === EMPTY) {
        return row
      }

      if (i === 0) {
        return { ...row, level: 13 }
      }

      if (i < 4) {
        return { ...row, tune: 3 }
      }

      return row
    })
  }
}

export function rowValue(row: Row) {
  return [row.item, row.kind, row.level, row.tune, row.enchant].join(' ')
}

export function changes(worn: Draft, draft: Draft) {
  const names = draft.rows
    .filter((row, i) => rowValue(row) !== rowValue(worn.rows[i]))
    .map((row) => row.slot)
  for (const [index, extra] of draft.extras.entries()) {
    if (extra.item !== worn.extras[index].item) {
      names.push(extra.slot)
    }
  }
  if (draft.set !== worn.set) {
    names.push('서약 세트')
  }

  if (draft.body !== worn.body) {
    names.push('서약 본체')
  }
  for (const [i, crystal] of draft.crystals.entries()) {
    const before = worn.crystals[i]
    if (crystal.grade !== before.grade || crystal.tune !== before.tune) {
      names.push(`결정 ${i + 1}`)
    }
  }
  if (draft.step !== worn.step) {
    names.push('묵언의 진의')
  }

  if (draft.avatar !== worn.avatar) {
    names.push('아바타')
  }

  if (draft.buff !== worn.buff || draft.pieces !== worn.pieces) {
    names.push('스위칭')
  }

  return names
}

// 시안에서는 조작에 따른 증감을 보여 주기 위해 합성 점수를 쓴다.
function points(draft: Draft) {
  const rows = draft.rows.reduce(
    (sum, r) =>
      sum +
      r.level * 3100 +
      r.tune * 4600 +
      (r.kind === '증폭' ? 12400 : 0) +
      (r.enchant === '없음' ? 0 : 8200),
    0
  )
  const crystals = draft.crystals.reduce(
    (sum, c) => sum + (GRADES.indexOf(c.grade) + 1) * 7200 + c.tune * 1200,
    0
  )

  return rows + crystals + draft.buff * 7400 + draft.pieces * 4100 + draft.step * 9100
}

export function metrics({ worn, score, detail }: Example, draft: Draft) {
  const items =
    draft.rows.filter((r, i) => r.item !== worn.rows[i].item).length +
    draft.extras.filter((r, i) => r.item !== worn.extras[i].item).length
  const enchants = draft.rows.filter(
    (r, i) =>
      r.enchant !== '없음' && worn.rows[i].enchant !== '없음' && r.enchant !== worn.rows[i].enchant
  ).length
  const delta =
    points(draft) -
    points(worn) +
    items * 15300 +
    enchants * 8200 +
    Number(draft.body !== worn.body) * 27300 +
    Number(draft.set !== worn.set) * 18900 +
    Number(draft.avatar !== worn.avatar) * 33800

  return {
    fame: (detail.character.fame ?? 0) + Math.round(delta / 100),
    score: score + delta,
    buff: draft.buff
  }
}
