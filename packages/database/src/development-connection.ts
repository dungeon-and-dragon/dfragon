import { createDatabaseClient } from './client.js'
import type { DatabaseConfiguration } from './configuration.js'

export async function verifyDevelopmentConnection(configuration: DatabaseConfiguration) {
  const client = createDatabaseClient(configuration, {
    maxConnections: 1,
    connectionTimeoutMs: 5_000,
    statementTimeoutMs: 5_000
  })
  try {
    const [identity] = await client.$queryRaw<
      { database_name: string; role_name: string; login_name: string }[]
    >`SELECT current_database() AS database_name, current_user AS role_name, session_user AS login_name`
    if (
      identity.database_name !== configuration.database ||
      identity.role_name !== configuration.username ||
      identity.login_name !== configuration.username
    ) {
      throw new Error('Unexpected database identity')
    }
  } catch {
    throw new Error('Could not verify development database identity')
  } finally {
    await client.$disconnect()
  }
}
