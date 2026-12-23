import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createDatabaseAccountStore } from '@dfragon/database'
import { CatalogService } from '@dfragon/server-core/application/character-catalog/index.js'
import {
  DatabaseAdventureGuildRepository,
  createAdventureSettingsRepository
} from './dist/infrastructure/database/index.js'
import { createApiHttpApp } from './dist/runtime/api-app.js'

export async function openContainerAdventureOwner(client, adventureId) {
  const anchor = await client.character.findFirstOrThrow({ where: { adventureId } })
  const origin = 'https://fixture.example'
  const token = randomBytes(32).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('base64url')
  const now = new Date()
  const account = await client.account.create({
    data: {
      discordUserId: randomUUID(),
      username: 'fixture',
      displayName: '합성 계정',
      termsAcceptedAt: now,
      privacyAcknowledgedAt: now,
      sessions: { create: { tokenHash, expiresAt: new Date(now.getTime() + 86_400_000) } },
      ownedAdventures: {
        create: {
          adventureId,
          anchorServerId: anchor.serverId,
          anchorCharacterId: anchor.characterId,
          verifiedAt: now
        }
      }
    }
  })
  const unused = async () => assert.fail('모험단 관리 검사에서 외부 공급자를 호출했다')
  const { app } = await createApiHttpApp({
    search: { searchCharacters: unused },
    details: { fetchDetails: unused, catalog: new CatalogService(unused) },
    todayGrade: { fetchShopGrade: unused },
    account: {
      repository: createDatabaseAccountStore(client),
      discord: { authorizeUrl: unused, fetchProfile: unused },
      webOrigin: origin
    },
    adventureGuild: new DatabaseAdventureGuildRepository(client),
    adventureSettings: createAdventureSettingsRepository(client, false),
    writeAccessLog: () => undefined
  })
  await app.listen(0, '127.0.0.1')
  const api = await app.getUrl()

  return {
    async request(path, method = 'GET') {
      const headers = {
        Cookie: `__Host-dfragon-session=${token}`,
        Origin: origin,
        'Content-Type': 'application/json',
        'X-DFragon-Account-Id': account.id.toString()
      }
      const body =
        method === 'POST' ? JSON.stringify({ accountId: account.id.toString() }) : undefined

      return fetch(`${api}/account/adventures/${adventureId}${path}`, { method, headers, body })
    },
    async close() {
      await app.close()
      await client.account.delete({ where: { id: account.id } })
    }
  }
}
