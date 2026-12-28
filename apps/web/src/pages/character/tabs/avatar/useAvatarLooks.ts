import { AVATAR_LOOK_SLOTS, avatarLookOf } from '@dfragon/lib/avatar-look'
import { useQueries } from '@tanstack/react-query'
import { type CharacterDetailView, itemRarityOfGrade } from '#entities/character'
import { itemDetailQuery } from '#widgets/item-tooltip'

export type EquippedAvatar = CharacterDetailView['avatar'][number]

export type AvatarSlotId = (typeof AVATAR_LOOK_SLOTS)[number]

const SLOT_LABELS = {
  HEADGEAR: '모자',
  HAIR: '머리',
  FACE: '얼굴',
  JACKET: '상의',
  PANTS: '하의',
  SHOES: '신발',
  BREAST: '목가슴',
  WAIST: '허리',
  SKIN: '피부',
  AURORA: '오라',
  WEAPON: '무기'
} satisfies Record<AvatarSlotId, string>

type LookItem = Readonly<{ itemId: string; itemName: string | null }>

export type AvatarLook = (LookItem & Readonly<{ status: 'visible' | 'loading' | 'error' }>) | null

function lookCandidate(equipped: EquippedAvatar | undefined, auraSkin: EquippedAvatar | undefined) {
  const candidate = avatarLookOf(equipped, auraSkin)
  if (candidate === null) {
    return null
  }

  const rarity =
    candidate.source === 'clone'
      ? candidate.item.itemDetail?.data?.itemRarity
      : candidate.item.itemRarity

  return {
    itemId: candidate.item.itemId,
    itemName: candidate.item.itemName,
    rarity: itemRarityOfGrade(rarity ?? null)
  }
}

export function useAvatarLooks(avatars: readonly EquippedAvatar[]) {
  const slots = AVATAR_LOOK_SLOTS.map((id) => {
    const equipped = avatars.find((avatar) => avatar.slotId === id)
    const auraSkin =
      id === 'AURORA' ? avatars.find((avatar) => avatar.slotId === 'AURA_SKIN') : undefined

    return { id, equipped, candidate: lookCandidate(equipped, auraSkin) }
  })
  const unknownIds = new Set(
    slots.flatMap(({ candidate }) => (candidate?.rarity === null ? [candidate.itemId] : []))
  )
  const queries = useQueries({ queries: Array.from(unknownIds, itemDetailQuery) })
  const details = new Map(Array.from(unknownIds, (id, index) => [id, queries[index]]))

  return slots.map(({ id, equipped, candidate }) => {
    const detail = candidate !== null ? details.get(candidate.itemId) : undefined
    const rarity = candidate?.rarity ?? itemRarityOfGrade(detail?.data?.rarity ?? null)
    let look: AvatarLook = null
    if (candidate !== null && rarity !== 'rare') {
      const unresolved = detail?.isPending ? 'loading' : 'error'
      const status = rarity !== null ? 'visible' : unresolved
      look = {
        itemId: candidate.itemId,
        itemName: candidate.itemName ?? detail?.data?.name ?? null,
        status
      }
    }

    return { id, label: SLOT_LABELS[id], equipped, look }
  })
}
