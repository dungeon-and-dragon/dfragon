import {
  NEOPLE_CHARACTER_SECTIONS,
  type NeopleCharacter,
  type NeopleClient,
  NeopleRequestFailure
} from '@dfragon/neople'
import type { CharacterIdentity } from '@dfragon/server-core/domain/character-detail/index.js'
import type { FetchedEquipment, FetchEquipment } from '#application/equipment-refetch/ports.js'

const EQUIPMENT_SECTIONS = ['equipment', 'avatar', 'creature', 'oath'] as const

const EQUIPMENT_FIELDS: ReadonlySet<string> = new Set(NEOPLE_CHARACTER_SECTIONS.equipment.fields)

// 섹션 응답마다 기본 정보 섹션과 같은 캐릭터 헤더(전직, 명성 등)가 붙어 오므로, 기본 정보를 따로 부르지 않고 장비 응답의 헤더를 쓴다.
function headerOf(equipment: NeopleCharacter): NeopleCharacter {
  return Object.fromEntries(
    Object.entries(equipment).filter(([key]) => !EQUIPMENT_FIELDS.has(key))
  ) as NeopleCharacter
}

// job은 도중에 취소하지 않으므로 끝내 abort되지 않는 signal을 넘긴다.
const NEVER_ABORTED = AbortSignal.any([])

async function fetchEquipment(
  character: CharacterIdentity,
  neople: Pick<NeopleClient, 'character'>,
  now: () => Date
): Promise<FetchedEquipment> {
  const identity = { serverId: character.serverId, characterId: character.characterId }

  try {
    const [equipment, avatar, creature, oath] = await Promise.all(
      EQUIPMENT_SECTIONS.map((section) => neople.character(identity, section, NEVER_ABORTED))
    )
    const sameCharacter = [equipment, avatar, creature, oath].every(
      (body) => body.serverId === identity.serverId && body.characterId === identity.characterId
    )

    if (!sameCharacter) {
      return { status: 'skipped' }
    }

    const basic = headerOf(equipment)
    const payloads = { basic, equipment, avatar, creature, oath }
    const fetchedAt = now()

    return { status: 'fetched', payloads, fetchedAt }
  } catch (error) {
    if (!(error instanceof NeopleRequestFailure)) {
      throw error
    }

    // 한도 초과, 점검, timeout은 캐릭터 문제가 아니라 쉬었다가 같은 캐릭터를 다시 부른다.
    if (error.kind === 'unavailable' || error.kind === 'timeout') {
      return { status: 'unavailable' }
    }

    return { status: 'skipped' }
  }
}

export function createNeopleEquipment(neople: Pick<NeopleClient, 'character'>): FetchEquipment {
  return (character, now) => fetchEquipment(character, neople, now)
}
