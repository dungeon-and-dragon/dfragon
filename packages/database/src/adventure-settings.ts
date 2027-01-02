import { isRecord } from '@dfragon/lib/utils/shape-check'
import {
  type AdventureCharacterVisibility,
  activeSettledAdventureCharacter,
  publicAdventureCharacter,
  settledAdventureCharacter
} from './adventure-guild.js'
import { endAdventureOwnership } from './adventure-identity.js'
import type { DatabaseClient, DatabaseTransaction } from './client.js'
import { Prisma } from './generated/prisma/client.js'
import {
  type RankedStoredCharacter,
  readAdventureSetCharacters,
  readAdventureWeeklyCharacters,
  readManagedAdventureSetCharacters
} from './ranking-stats.js'

interface CharacterKey {
  readonly serverId: string
  readonly characterId: string
}

function characterKey({ serverId, characterId }: CharacterKey): string {
  return JSON.stringify([serverId, characterId])
}

function characterOrderRanks(value: unknown): Map<string, number> | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null
  }
  const ranks = new Map<string, number>()
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.serverId !== 'string' ||
      typeof item.characterId !== 'string'
    ) {
      return null
    }
    const key = characterKey({ serverId: item.serverId, characterId: item.characterId })
    if (ranks.has(key)) {
      return null
    }
    ranks.set(key, ranks.size)
  }

  return ranks
}

function applyCharacterOrder<Row extends CharacterKey>(
  characters: Row[],
  ranks: Map<string, number> | null
) {
  if (ranks === null) {
    return characters
  }

  return characters.toSorted(
    (left, right) =>
      (ranks.get(characterKey(left)) ?? ranks.size) - (ranks.get(characterKey(right)) ?? ranks.size)
  )
}

export interface AdventureSettingsPatch {
  readonly alias?: string | null
  readonly color?: string
  readonly defaultVisible?: boolean
}

export interface AdventureCharacterSettingsPatch {
  readonly targets: 'all' | readonly CharacterKey[]
  readonly visibility?: AdventureCharacterVisibility
  readonly visible?: boolean
}

export interface OwnedAdventure {
  readonly adventureId: bigint
  readonly adventureName: string
  readonly needsVerification: boolean
  readonly alias: string | null
  readonly color: string
  readonly defaultVisible: boolean
  readonly defaultWeekly: boolean
}

export interface PublicAdventureLink {
  readonly adventureId: bigint
  readonly adventureName: string
  readonly hasVisibleCharacters: boolean
}

const publicLinkColumns = Prisma.sql`a.id AS "adventureId", a.name AS "adventureName", EXISTS (
  SELECT 1 FROM characters c
  WHERE c.adventure_id = a.id AND ${publicAdventureCharacter}
) AS "hasVisibleCharacters"`

export async function readPublicAdventureCharacterKeys(
  client: DatabaseTransaction,
  adventureId: bigint
): Promise<CharacterKey[] | null> {
  const rows = await client.$queryRaw<({ serverId: null; characterId: null } | CharacterKey)[]>`
    SELECT c.server_id AS "serverId", c.character_id AS "characterId"
    FROM adventures a
    LEFT JOIN characters c ON c.adventure_id = a.id AND ${publicAdventureCharacter}
    WHERE a.id = ${adventureId}
  `
  if (rows.length === 0) {
    return null
  }

  return rows.filter((row) => row.serverId !== null)
}

async function readPublicLink(
  client: DatabaseClient,
  fromAndWhere: Prisma.Sql
): Promise<PublicAdventureLink | null> {
  const [link] = await client.$queryRaw<
    PublicAdventureLink[]
  >`SELECT ${publicLinkColumns} ${fromAndWhere}`
  if (link === undefined) {
    return null
  }

  return link
}

type OwnerScope = Awaited<ReturnType<typeof readOwnerScope>>
type WriteResult = 'saved' | 'notFound' | 'needsVerification' | 'invalidSelection'

const hasSettledOwnerAnchor = Prisma.sql`EXISTS (
  SELECT 1 FROM characters c
  WHERE c.adventure_id = a.id
    AND c.server_id = owner.anchor_server_id AND c.character_id = owner.anchor_character_id
    AND ${settledAdventureCharacter}
)`

async function readPublicAdventureRoster<Row extends CharacterKey>(
  client: DatabaseTransaction,
  adventureId: bigint,
  readCharacters: (
    transaction: DatabaseTransaction,
    id: bigint,
    options: { publicOnly: true }
  ) => Promise<Row[]>
) {
  const [adventure] = await client.$queryRaw<{ adventureName: string; characterOrder: unknown }[]>`
    SELECT a.name AS "adventureName", settings.character_order AS "characterOrder"
    FROM adventures a
    LEFT JOIN adventure_owners owner ON owner.adventure_id = a.id AND ${hasSettledOwnerAnchor}
    LEFT JOIN adventure_settings settings
      ON settings.account_id = owner.account_id AND settings.adventure_id = a.id
    WHERE a.id = ${adventureId}
  `

  if (adventure === undefined) {
    return null
  }

  const characters = await readCharacters(client, adventureId, { publicOnly: true })
  const ranks = characterOrderRanks(adventure.characterOrder)

  return {
    adventureId,
    adventureName: adventure.adventureName,
    characters: applyCharacterOrder(characters, ranks)
  }
}

export function readPublicAdventureWeeklyRoster(client: DatabaseTransaction, adventureId: bigint) {
  return readPublicAdventureRoster(client, adventureId, readAdventureWeeklyCharacters)
}

async function readOwnerScope(
  client: DatabaseTransaction,
  accountId: bigint,
  adventureId: bigint
): Promise<{ adventureName: string; needsVerification: boolean } | undefined> {
  const [scope] = await client.$queryRaw<{ adventureName: string; needsVerification: boolean }[]>`
    SELECT a.name AS "adventureName", NOT ${hasSettledOwnerAnchor} AS "needsVerification"
    FROM adventure_owners owner
    JOIN adventures a ON a.id = owner.adventure_id
    WHERE owner.account_id = ${accountId} AND owner.adventure_id = ${adventureId}
    FOR SHARE OF owner
  `

  return scope
}

async function lockAccount(client: DatabaseTransaction, accountId: bigint) {
  const [account] = await client.$queryRaw<{ id: bigint }[]>`
    SELECT id FROM accounts WHERE id = ${accountId} FOR UPDATE
  `

  return account !== undefined
}

async function lockAdventure(client: DatabaseTransaction, adventureId: bigint) {
  const [adventure] = await client.$queryRaw<{ id: bigint }[]>`
    SELECT id FROM adventures WHERE id = ${adventureId} FOR UPDATE
  `

  return adventure !== undefined
}

async function lockOwnerScope(
  client: DatabaseTransaction,
  accountId: bigint,
  adventureId: bigint
): Promise<OwnerScope> {
  // 장비 인증과 같은 잠금 순서로 설정 변경과 소유권 이전을 직렬화한다.
  if (!(await lockAccount(client, accountId)) || !(await lockAdventure(client, adventureId))) {
    return undefined
  }

  return readOwnerScope(client, accountId, adventureId)
}

export async function applyNewAdventureCharacterDefaults(
  client: DatabaseTransaction,
  adventureId: bigint,
  identity: CharacterKey
): Promise<void> {
  const [settings] = await client.$queryRaw<{ defaultVisible: boolean }[]>`
    SELECT settings.default_visible AS "defaultVisible"
    FROM adventure_owners owner
    JOIN adventure_settings settings
      ON settings.account_id = owner.account_id AND settings.adventure_id = owner.adventure_id
    WHERE owner.adventure_id = ${adventureId}
      AND NOT EXISTS (
        SELECT 1 FROM adventure_removed_characters removed
        WHERE removed.adventure_id = owner.adventure_id
          AND removed.server_id = ${identity.serverId} AND removed.character_id = ${identity.characterId}
      )
    FOR KEY SHARE OF settings
  `
  if (settings?.defaultVisible === false) {
    await client.adventureHiddenCharacter.createMany({
      data: [{ adventureId, ...identity }],
      skipDuplicates: true
    })
  }
}

export function createDatabaseAdventureSettingsStore(client: DatabaseClient) {
  return {
    listOwned(accountId: bigint): Promise<OwnedAdventure[]> {
      return client.$queryRaw<OwnedAdventure[]>`
        SELECT a.id AS "adventureId", a.name AS "adventureName",
          settings.alias, COALESCE(settings.color, 'blue') AS color,
          COALESCE(settings.default_visible, TRUE) AS "defaultVisible",
          TRUE AS "defaultWeekly",
          NOT ${hasSettledOwnerAnchor} AS "needsVerification"
        FROM adventure_owners owner
        JOIN adventures a ON a.id = owner.adventure_id
        LEFT JOIN adventure_settings settings
          ON settings.account_id = owner.account_id AND settings.adventure_id = owner.adventure_id
        WHERE owner.account_id = ${accountId}
        ORDER BY settings.sort_order NULLS LAST, owner.verified_at, a.id
      `
    },

    async legacyCharacters(adventureName: string): Promise<RankedStoredCharacter[] | null> {
      const adventures = await client.adventure.findMany({
        where: { name: adventureName },
        select: { id: true },
        take: 2
      })
      const [adventure] = adventures
      if (adventure === undefined) {
        return []
      }

      if (adventures.length !== 1) {
        return null
      }

      return readAdventureSetCharacters(client, adventure.id, { publicOnly: true })
    },

    publicLinkForCharacter({ serverId, characterId }: CharacterKey) {
      return readPublicLink(
        client,
        Prisma.sql`
        FROM characters c JOIN adventures a ON a.id = c.adventure_id
        WHERE c.server_id = ${serverId} AND c.character_id = ${characterId}
          AND ${activeSettledAdventureCharacter}
      `
      )
    },

    publicLinkForName(adventureName: string) {
      return readPublicLink(
        client,
        Prisma.sql`
        FROM adventures a
        WHERE a.name = ${adventureName}
          AND NOT EXISTS (
            SELECT 1 FROM adventures other WHERE other.name = a.name AND other.id <> a.id
          )
          AND EXISTS (
            SELECT 1 FROM characters c
            WHERE c.adventure_id = a.id AND ${activeSettledAdventureCharacter}
          )
      `
      )
    },

    publicCharacters(adventureId: bigint) {
      // 소유권이나 공개 설정이 바뀌어도 저장 순서와 공개 목록은 같은 스냅샷에서 읽는다.
      return client.$transaction(
        (transaction) =>
          readPublicAdventureRoster(transaction, adventureId, readAdventureSetCharacters),
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }
      )
    },

    async withOwned<Result>(
      accountId: bigint,
      adventureId: bigint,
      action: (transaction: DatabaseTransaction, adventureName: string) => Promise<Result>
    ) {
      return client.$transaction(
        async (transaction) => {
          const scope = await readOwnerScope(transaction, accountId, adventureId)
          if (scope === undefined) {
            return { kind: 'notFound' } as const
          }

          if (scope.needsVerification) {
            return { kind: 'needsVerification' } as const
          }
          const result = await action(transaction, scope.adventureName)

          return { kind: 'owned', result } as const
        },
        { timeout: 60_000 }
      )
    },

    async updateSettings(
      accountId: bigint,
      adventureId: bigint,
      patch: AdventureSettingsPatch
    ): Promise<WriteResult> {
      return client.$transaction(async (transaction) => {
        const scope = await lockOwnerScope(transaction, accountId, adventureId)
        if (scope === undefined) {
          return 'notFound'
        }

        if (scope.needsVerification) {
          return 'needsVerification'
        }

        if (Object.keys(patch).length > 0) {
          await transaction.adventureSettings.upsert({
            where: { accountId_adventureId: { accountId, adventureId } },
            create: { accountId, adventureId, ...patch },
            update: patch
          })
        }

        return 'saved'
      })
    },

    async reorder(accountId: bigint, adventureIds: readonly bigint[]): Promise<WriteResult> {
      return client.$transaction(async (transaction) => {
        if (!(await lockAccount(transaction, accountId))) {
          return 'notFound'
        }
        const ids = new Set(adventureIds)
        if (ids.size !== adventureIds.length) {
          return 'invalidSelection'
        }
        const orderedIds = adventureIds.toSorted((left, right) => (left < right ? -1 : 1))
        for (const adventureId of orderedIds) {
          if (!(await lockAdventure(transaction, adventureId))) {
            return 'invalidSelection'
          }
        }
        const owned = await transaction.adventureOwner.findMany({
          where: { accountId },
          select: { adventureId: true }
        })
        if (owned.length !== ids.size || owned.some(({ adventureId }) => !ids.has(adventureId))) {
          return 'invalidSelection'
        }
        for (const [sortOrder, adventureId] of adventureIds.entries()) {
          await transaction.adventureSettings.upsert({
            where: { accountId_adventureId: { accountId, adventureId } },
            create: { accountId, adventureId, sortOrder },
            update: { sortOrder }
          })
        }

        return 'saved'
      })
    },

    async reorderCharacters(
      accountId: bigint,
      adventureId: bigint,
      characters: readonly CharacterKey[]
    ): Promise<WriteResult> {
      return client.$transaction(async (transaction) => {
        const scope = await lockOwnerScope(transaction, accountId, adventureId)
        if (scope === undefined) {
          return 'notFound'
        }

        if (scope.needsVerification) {
          return 'needsVerification'
        }
        const stored = await transaction.character.findMany({
          where: { adventureId, pendingMembership: null },
          select: { serverId: true, characterId: true }
        })
        const keys = new Set(characters.map(characterKey))
        if (
          keys.size !== characters.length ||
          keys.size !== stored.length ||
          stored.some((character) => !keys.has(characterKey(character)))
        ) {
          return 'invalidSelection'
        }
        const characterOrder = characters.map(({ serverId, characterId }) => ({
          serverId,
          characterId
        }))
        await transaction.adventureSettings.upsert({
          where: { accountId_adventureId: { accountId, adventureId } },
          create: { accountId, adventureId, characterOrder },
          update: { characterOrder }
        })

        return 'saved'
      })
    },

    async updateCharacters(
      accountId: bigint,
      adventureId: bigint,
      { targets, visibility, visible }: AdventureCharacterSettingsPatch
    ): Promise<WriteResult | 'removalChanged'> {
      return client.$transaction(
        async (transaction) => {
          const scope = await lockOwnerScope(transaction, accountId, adventureId)
          if (scope === undefined) {
            return 'notFound'
          }

          if (scope.needsVerification) {
            return 'needsVerification'
          }

          if (visibility === undefined && visible === undefined) {
            return 'saved'
          }
          const filter = targets === 'all' ? undefined : [...targets]
          const characters = await transaction.character.findMany({
            where: { adventureId, pendingMembership: null, OR: filter },
            select: { serverId: true, characterId: true }
          })
          if (filter !== undefined && characters.length !== filter.length) {
            return 'invalidSelection'
          }

          const state = visibility ?? (visible ? 'public' : 'hidden')
          const where = { adventureId, OR: characters }

          if (state !== 'hidden') {
            await transaction.adventureHiddenCharacter.deleteMany({ where })
          }

          const data = characters.map((character) => ({ adventureId, ...character }))
          const removed =
            state === 'removed'
              ? await transaction.adventureRemovedCharacter.createMany({
                  data,
                  skipDuplicates: true
                })
              : await transaction.adventureRemovedCharacter.deleteMany({ where })

          if (state === 'hidden') {
            await transaction.adventureHiddenCharacter.createMany({ data, skipDuplicates: true })
          }

          if (state === 'removed' && removed.count > 0) {
            const resolvedAt = new Date()
            await transaction.adventureVerification.updateMany({
              where: { ...where, resolvedAt: null },
              data: { resolvedAt }
            })
          }

          if (removed.count > 0) {
            return 'removalChanged'
          }

          return 'saved'
        },
        { timeout: 30_000 }
      )
    },

    async unlink(accountId: bigint, adventureId: bigint): Promise<WriteResult> {
      return client.$transaction(async (transaction) => {
        const scope = await lockOwnerScope(transaction, accountId, adventureId)
        if (scope === undefined) {
          return 'notFound'
        }
        await endAdventureOwnership(transaction, adventureId)

        return 'saved'
      })
    }
  }
}

export async function readOwnedAdventureCharacters(
  client: DatabaseTransaction,
  accountId: bigint,
  adventureId: bigint
) {
  const [characters, settings] = await Promise.all([
    readManagedAdventureSetCharacters(client, adventureId),
    client.adventureSettings.findUnique({
      where: { accountId_adventureId: { accountId, adventureId } },
      select: { characterOrder: true }
    })
  ])

  const ranks = characterOrderRanks(settings?.characterOrder)
  const ordered = applyCharacterOrder(characters, ranks)
  const customOrder = ranks !== null

  return { characters: ordered, customOrder }
}
