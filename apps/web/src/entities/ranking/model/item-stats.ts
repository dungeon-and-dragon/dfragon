import { baseWeaponName } from '@dfragon/lib'
import { z } from 'zod'

export const WEAPON_SLOT = 'WEAPON'
export const TITLE_SLOT = 'TITLE'
export const CREATURE_SLOT = 'CREATURE'
// 무기 아바타는 장비 무기와 부위 id가 겹쳐 API가 이 부위 id로 준다.
export const WEAPON_AVATAR_SLOT = 'WEAPON_AVATAR'
// 이 부위의 아이템은 이름 끝 [30Lv]처럼 Lv+1을 받는 스킬 레벨이 붙어 와서, 직업 통계가 Lv별로 센다.
export const SKILL_LEVEL_SLOTS: readonly string[] = [TITLE_SLOT, CREATURE_SLOT, WEAPON_AVATAR_SLOT]

const count = z.number().int().nonnegative()

export const itemStatsSchema = z
  .object({
    computedAt: z.iso.datetime().nullable(),
    sampleSize: count,
    slots: z.array(
      z.object({
        slotId: z.string().min(1),
        items: z.array(
          z.object({
            itemId: z.string().min(1),
            name: z.string(),
            // Neople itemTypeDetail(무기는 도, 낫 같은 종류)이고, 모르면 null이다.
            typeDetail: z.string().nullable(),
            // 아이템 사전의 등급(태초, 에픽 등)이고, 사전에 없으면 null이다.
            rarity: z.string().nullable(),
            // 아이템 사전의 착용 레벨이고, 사전에 없으면 null이다.
            level: z.number().int().nullable(),
            count
          })
        )
      })
    ),
    // 묵언의 진의 단계마다 고른 선택지 이름(게임 원천의 선택지 이름)과 그 단계까지 고른 캐릭터 수다.
    oathUpgrades: z.array(
      z.object({
        step: z.number().int().positive(),
        options: z.array(z.object({ name: z.string().min(1), count }))
      })
    ),
    oathCombinations: z
      .array(
        z.object({
          choices: z.union([
            z.tuple([count, count]).refine(([damage, cooldown]) => damage + cooldown === 4),
            z
              .tuple([count, count, count])
              .refine(([speed, range, defense]) => speed + range + defense === 5)
          ]),
          count: count.positive()
        })
      )
      .optional()
  })
  .refine(
    ({ sampleSize, slots, oathUpgrades, oathCombinations = [] }) =>
      [2, 3].every(
        (size) =>
          oathCombinations
            .filter((row) => row.choices.length === size)
            .reduce((sum, row) => sum + row.count, 0) <= sampleSize
      ) &&
      slots.every(({ items }) => items.reduce((sum, item) => sum + item.count, 0) <= sampleSize) &&
      oathUpgrades.every(
        ({ options }) => options.reduce((sum, option) => sum + option.count, 0) <= sampleSize
      )
  )

export type ItemStats = z.infer<typeof itemStatsSchema>
export type ItemSlot = ItemStats['slots'][number]
export type ItemCount = ItemSlot['items'][number]

// 같은 이름이어도 종류, 등급, 레벨이 다른 무기가 있어, 접두사를 뗀 이름과 나머지 속성이 모두 같을 때만 합친다.
// 랭킹은 어느 itemId로도 묶음 전체를 찾는다. 묶음에 접두사 없는 무기가 있으면 그 itemId를 대표로 쓴다.
export function mergePrefixedWeapons(weapons: readonly ItemCount[]): ItemCount[] {
  const merged = new Map<string, ItemCount>()

  for (const weapon of weapons) {
    const name = baseWeaponName(weapon.name)
    const prefixed = name !== weapon.name
    const key = JSON.stringify([name, weapon.typeDetail, weapon.rarity, weapon.level])
    const current = merged.get(key)

    if (current === undefined) {
      merged.set(key, { ...weapon, name })
      continue
    }

    const itemId = prefixed ? current.itemId : weapon.itemId
    merged.set(key, { ...current, itemId, count: current.count + weapon.count })
  }

  return [...merged.values()]
}

const CURRENT_SEASON_WEAPON_RARITY = '태초'

// 지난 시즌 태초 무기(110레벨 첫 섬광, 金 : 각인된 상처의 무기 등)는 거의 끼지 않아, 태초 가운데 가장 높은 레벨의 무기만 둔다.
export function currentSeasonWeapons(weapons: readonly ItemCount[]): ItemCount[] {
  const primeval = weapons.filter(({ rarity }) => rarity === CURRENT_SEASON_WEAPON_RARITY)
  const levels = primeval.map(({ level }) => level).filter((level) => level !== null)
  const currentLevel = Math.max(...levels)

  return mergePrefixedWeapons(primeval.filter(({ level }) => level === currentLevel))
}

// Neople 장비 응답의 부위 이름(slotName)이다. 아이템 통계 응답에는 부위 id만 온다.
const SLOT_NAMES: Readonly<Record<string, string>> = {
  WEAPON: '무기',
  TITLE: '칭호',
  JACKET: '상의',
  SHOULDER: '머리어깨',
  PANTS: '하의',
  SHOES: '신발',
  WAIST: '벨트',
  AMULET: '목걸이',
  WRIST: '팔찌',
  RING: '반지',
  SUPPORT: '보조장비',
  MAGIC_STON: '마법석',
  EARRING: '귀걸이'
}

export function itemSlotName(slotId: string): string {
  const name = SLOT_NAMES[slotId]
  if (name === undefined) {
    return slotId
  }

  return name
}
