import { isRecord } from '@dfragon/lib/utils/shape-check'
import type { DatabaseClient, DatabaseTransaction } from './client.js'
import { type RankedStoredCharacter, readAdventureSetCharacters } from './ranking-stats.js'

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

export interface AdventureSettingsPatch {
  readonly alias?: string | null
  readonly color?: string
  readonly defaultVisible?: boolean
  readonly defaultWeekly?: boolean
}

export interface AdventureCharacterSettingsPatch {
  readonly targets: 'all' | readonly CharacterKey[]
  readonly visible?: boolean
  readonly weekly?: boolean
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

type OwnerScope = Awaited<ReturnType<typeof readOwnerScope>>
type WriteResult = 'saved' | 'notFound' | 'needsVerification' | 'invalidSelection'

async function readOwnerScope(
  client: DatabaseTransaction,
  accountId: bigint,
  adventureId: bigint
): Promise<{ adventureName: string; needsVerification: boolean } | undefined> {
  const [scope] = await client.$queryRaw<{ adventureName: string; needsVerification: boolean }[]>`
    SELECT a.name AS "adventureName",
      NOT EXISTS (
        SELECT 1 FROM characters c
        WHERE c.adventure_id = a.id
          AND c.server_id = owner.anchor_server_id AND c.character_id = owner.anchor_character_id
          AND NOT EXISTS (
            SELECT 1 FROM adventure_pending_memberships pending
            WHERE pending.server_id = c.server_id AND pending.character_id = c.character_id
          )
      ) AS "needsVerification"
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
  const [settings] = await client.$queryRaw<
    {
      accountId: bigint
      defaultVisible: boolean
      defaultWeekly: boolean
    }[]
  >`
    SELECT settings.account_id AS "accountId", settings.default_visible AS "defaultVisible",
      settings.default_weekly AS "defaultWeekly"
    FROM adventure_owners owner
    JOIN adventure_settings settings
      ON settings.account_id = owner.account_id AND settings.adventure_id = owner.adventure_id
    WHERE owner.adventure_id = ${adventureId}
    FOR KEY SHARE OF settings
  `
  if (settings === undefined) {
    return
  }

  if (!settings.defaultVisible) {
    await client.adventureHiddenCharacter.createMany({
      data: [{ adventureId, ...identity }],
      skipDuplicates: true
    })
  }

  if (!settings.defaultWeekly) {
    await client.adventureExcludedCharacter.createMany({
      data: [{ accountId: settings.accountId, adventureId, ...identity }],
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
          COALESCE(settings.default_weekly, TRUE) AS "defaultWeekly",
          NOT EXISTS (
            SELECT 1 FROM characters c
            WHERE c.adventure_id = a.id
              AND c.server_id = owner.anchor_server_id AND c.character_id = owner.anchor_character_id
          AND NOT EXISTS (
            SELECT 1 FROM adventure_pending_memberships pending
            WHERE pending.server_id = c.server_id AND pending.character_id = c.character_id
          )
          ) AS "needsVerification"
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

    async publicLinkForCharacter({ serverId, characterId }: CharacterKey) {
      const [link] = await client.$queryRaw<
        {
          adventureId: bigint
          adventureName: string
          hasVisibleCharacters: boolean
        }[]
      >`
        SELECT a.id AS "adventureId", a.name AS "adventureName", EXISTS (
          SELECT 1 FROM characters member
          WHERE member.adventure_id = a.id
            AND NOT EXISTS (
              SELECT 1 FROM adventure_pending_memberships pending
              WHERE pending.server_id = member.server_id AND pending.character_id = member.character_id
            )
            AND NOT EXISTS (
              SELECT 1 FROM adventure_hidden_characters hidden
              WHERE hidden.adventure_id = a.id
                AND hidden.server_id = member.server_id AND hidden.character_id = member.character_id
            )
        ) AS "hasVisibleCharacters"
        FROM characters c JOIN adventures a ON a.id = c.adventure_id
        WHERE c.server_id = ${serverId} AND c.character_id = ${characterId}
          AND NOT EXISTS (
            SELECT 1 FROM adventure_pending_memberships pending
            WHERE pending.server_id = c.server_id AND pending.character_id = c.character_id
          )
      `
      if (link === undefined) {
        return null
      }

      return link
    },

    async publicCharacters(adventureId: bigint) {
      const adventure = await client.adventure.findUnique({
        where: { id: adventureId },
        select: { name: true }
      })
      if (adventure === null) {
        return null
      }
      const characters = await readAdventureSetCharacters(client, adventureId, { publicOnly: true })

      return { adventureId, adventureName: adventure.name, characters }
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
        await transaction.adventureSettings.upsert({
          where: { accountId_adventureId: { accountId, adventureId } },
          create: { accountId, adventureId, ...patch },
          update: patch
        })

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
      { targets, visible, weekly }: AdventureCharacterSettingsPatch
    ): Promise<WriteResult> {
      return client.$transaction(
        async (transaction) => {
          const scope = await lockOwnerScope(transaction, accountId, adventureId)
          if (scope === undefined) {
            return 'notFound'
          }

          if (scope.needsVerification) {
            return 'needsVerification'
          }
          const filter = targets === 'all' ? undefined : [...targets]
          const characters = await transaction.character.findMany({
            where: { adventureId, pendingMembership: null, OR: filter },
            select: { serverId: true, characterId: true }
          })
          if (filter !== undefined && characters.length !== filter.length) {
            return 'invalidSelection'
          }

          if (visible === true) {
            await transaction.adventureHiddenCharacter.deleteMany({
              where: { adventureId, OR: characters }
            })
          }

          if (visible === false) {
            await transaction.adventureHiddenCharacter.createMany({
              data: characters.map((character) => ({ adventureId, ...character })),
              skipDuplicates: true
            })
          }

          if (weekly === true) {
            await transaction.adventureExcludedCharacter.deleteMany({
              where: { accountId, adventureId, OR: characters }
            })
          }

          if (weekly === false && characters.length > 0) {
            await transaction.adventureSettings.upsert({
              where: { accountId_adventureId: { accountId, adventureId } },
              create: { accountId, adventureId },
              update: {}
            })
            await transaction.adventureExcludedCharacter.createMany({
              data: characters.map((character) => ({ accountId, adventureId, ...character })),
              skipDuplicates: true
            })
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
        await transaction.adventureOwner.delete({ where: { adventureId } })
        await transaction.adventureVerification.updateMany({
          where: { adventureId, resolvedAt: null },
          data: { resolvedAt: new Date() }
        })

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
  const [characters, hiddenRows, excludedRows, settings] = await Promise.all([
    readAdventureSetCharacters(client, adventureId),
    client.adventureHiddenCharacter.findMany({
      where: { adventureId },
      select: { serverId: true, characterId: true }
    }),
    client.adventureExcludedCharacter.findMany({
      where: { accountId, adventureId },
      select: { serverId: true, characterId: true }
    }),
    client.adventureSettings.findUnique({
      where: { accountId_adventureId: { accountId, adventureId } },
      select: { characterOrder: true }
    })
  ])
  const hidden = new Set(hiddenRows.map(characterKey))
  const excluded = new Set(excludedRows.map(characterKey))
  const ranks = characterOrderRanks(settings?.characterOrder)
  const customOrder = ranks !== null
  const ordered =
    ranks !== null
      ? characters.toSorted(
          (left, right) =>
            (ranks.get(characterKey(left)) ?? ranks.size) -
            (ranks.get(characterKey(right)) ?? ranks.size)
        )
      : characters
  const rows = ordered.map((character) => {
    const key = characterKey(character)
    const visible = !hidden.has(key)
    const weekly = !excluded.has(key)

    return { ...character, visible, weekly }
  })

  return { characters: rows, customOrder }
}
