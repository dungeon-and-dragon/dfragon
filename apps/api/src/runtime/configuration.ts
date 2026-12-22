import { readFile } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { createSecureContext } from 'node:tls'
import {
  isDevelopmentDeployment,
  readDatabaseConfiguration,
  readSecretInput,
  requireDevelopmentDatabase
} from '@dfragon/database'
import { parsePort } from '@dfragon/lib/port'

const invalidConfiguration = 'Invalid API runtime configuration'

async function readLocalHttps(environment: NodeJS.ProcessEnv, port: number, apiOrigin: string) {
  const certPath = environment.LOCAL_HTTPS_CERT_FILE
  const keyPath = environment.LOCAL_HTTPS_KEY_FILE
  if (certPath === undefined && keyPath === undefined) {
    return undefined
  }

  if (
    certPath === undefined ||
    keyPath === undefined ||
    !isAbsolute(certPath) ||
    !isAbsolute(keyPath)
  ) {
    throw new Error(invalidConfiguration)
  }

  const localOrigins = [
    new URL(`https://localhost:${port}`).origin,
    new URL(`https://127.0.0.1:${port}`).origin
  ]
  if (!localOrigins.includes(apiOrigin)) {
    throw new Error(invalidConfiguration)
  }
  const cert = await readFile(certPath)
  const key = await readFile(keyPath)
  // PEM 파싱과 certificate/key 일치를 앱 시작 전에 확인한다.
  createSecureContext({ cert, key })

  return { cert, key }
}

export async function readRuntimeConfiguration(environment: NodeJS.ProcessEnv) {
  try {
    const development = isDevelopmentDeployment(environment)
    const port = parsePort(environment.PORT)
    const apiKey = readSecretInput(environment.NEOPLE_API_KEY, environment.NEOPLE_API_KEY_FILE)
    if (apiKey === undefined) {
      throw new Error(invalidConfiguration)
    }
    const database = readDatabaseConfiguration(environment)
    if (development) {
      requireDevelopmentDatabase(database)
    }
    const localHttps = await readLocalHttps(environment, port, environment.API_ORIGIN ?? '')
    const scoreLibraryPath = environment.SCORE_LIBRARY_FILE ?? null
    if (scoreLibraryPath !== null && !isAbsolute(scoreLibraryPath)) {
      throw new Error(invalidConfiguration)
    }

    const skillRatesModuleDirectory = environment.SKILL_RATES_MODULE_DIR ?? null
    if (skillRatesModuleDirectory !== null && !isAbsolute(skillRatesModuleDirectory)) {
      throw new Error(invalidConfiguration)
    }

    return {
      port,
      localHttps,
      apiKey,
      database,
      development,
      scoreLibraryPath,
      skillRatesModuleDirectory
    }
  } catch {
    // FS/JSON/crypto의 error와 cause는 파일 경로나 값을 포함할 수 있다.
    throw new Error(invalidConfiguration)
  }
}
