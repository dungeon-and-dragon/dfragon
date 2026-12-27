import assert from 'node:assert/strict'
import test from 'node:test'
import { generateKeyPairSync } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { readRuntimeConfiguration } from '../src/runtime/configuration.js'

// 로컬에서 생성한 합성 self-signed fixture이며 배포, 인증에 사용하지 않는다.
const certificatePem = `-----BEGIN CERTIFICATE-----
MIIBfDCCASOgAwIBAgIUTaPGOpDSt/GNpqe2mIuH+SRZ2oUwCgYIKoZIzj0EAwIw
FDESMBAGA1UEAwwJbG9jYWxob3N0MB4XDTI2MTAwMjE3MDEyMVoXDTM2MDkyOTE3
MDEyMVowFDESMBAGA1UEAwwJbG9jYWxob3N0MFkwEwYHKoZIzj0CAQYIKoZIzj0D
AQcDQgAEEf2pXtPgruXzVJkJH3LEn8Gjw79FnooFyOaCLPTG/7repqhmMsiAT8/w
7qDYpzShRJufniTuThvOl/rgugsK0aNTMFEwHQYDVR0OBBYEFOocbmvYUPDarg0W
tAttA7inijLFMB8GA1UdIwQYMBaAFOocbmvYUPDarg0WtAttA7inijLFMA8GA1Ud
EwEB/wQFMAMBAf8wCgYIKoZIzj0EAwIDRwAwRAIgQsQe22Bbkq9hxrqPtCpv2nmP
xd0YhIKteKAIzZ9wDxkCIFN5bQ0U9zkls9C0wsNNpGchsO3/6Gg2B0i4+c3JZiHM
-----END CERTIFICATE-----
`
const privateKeyPem = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQghnnmZX64Vmdk8B+M
IT8iFSoKKNx2FdL/9sw7dGivPgehRANCAAQR/ale0+Cu5fNUmQkfcsSfwaPDv0We
igXI5oIs9Mb/ut6mqGYyyIBPz/DuoNinNKFEm5+eJO5OG86X+uC6CwrR
-----END PRIVATE KEY-----
`

const environment = {
  PORT: '3000',
  NEOPLE_API_KEY: 'synthetic'
}

const databaseEnvironment = {
  DB_HOST: 'postgres',
  DB_PORT: '5432',
  DB_NAME: 'dfragon',
  DB_USERNAME: 'dfragon_api',
  DB_PASSWORD: 'synthetic-db-password'
}

test('API runtime 설정은 인증 secret, DB 입력 없이 읽고 이전 인증 입력과 프록시 모드를 무시한다', async () => {
  const baseline = await readRuntimeConfiguration(environment)
  assert.deepEqual(baseline, {
    port: 3000,
    apiKey: 'synthetic',
    localHttps: undefined,
    database: undefined,
    development: false,
    discord: undefined,
    scoreLibraryPath: null,
    packageMarketUrl: 'https://dfragon.com/data/package-market.v1.json',
    professionsCatalogUrl: 'https://dfragon.com/professions/professions.v1.json',
    skillRatesModuleDirectory: null
  })
  assert.deepEqual(
    await readRuntimeConfiguration({ ...environment, AUTH_CONFIG_FILE: '/missing/auth.json' }),
    baseline
  )
  // single-hop은 인프라 compose가 아직 넘기는 값이고, 그 밖의 값은 전에는 시작을 막았다.
  for (const proxyMode of ['single-hop', 'unsafe-proxy', '']) {
    assert.deepEqual(
      await readRuntimeConfiguration({ ...environment, SEARCH_TRUST_PROXY: proxyMode }),
      baseline,
      proxyMode
    )
  }
  assert.equal(Object.hasOwn(baseline, 'issueAccessJwt'), false)
  await assert.rejects(
    readRuntimeConfiguration({ ...environment, NEOPLE_API_KEY: '' }),
    /Invalid API runtime configuration/
  )
})

test('개발 배포는 전용 DB와 계정을 요구하고 알 수 없는 배포 입력을 거절한다', async () => {
  const deployment = { ...environment, DFRAGON_DEPLOYMENT: 'dev' }
  const accepted = {
    ...deployment,
    ...databaseEnvironment,
    DB_NAME: 'dfragon_dev',
    DB_USERNAME: 'dfragon_dev_api'
  }

  assert.equal((await readRuntimeConfiguration(accepted)).development, true)
  for (const candidate of [
    deployment,
    { ...accepted, DB_NAME: databaseEnvironment.DB_NAME },
    { ...accepted, DB_USERNAME: databaseEnvironment.DB_USERNAME },
    { ...accepted, DFRAGON_DEPLOYMENT: 'development' }
  ]) {
    await assert.rejects(
      readRuntimeConfiguration(candidate),
      new Error('Invalid API runtime configuration')
    )
  }
})

test('DB 설정은 다섯 입력이 모두 있을 때 읽고 비밀번호 파일은 끝 줄바꿈과 공백을 뺀다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'api-db-password-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, 'db_password')
  await writeFile(file, 'synthetic-file-password \r\n')

  const direct = await readRuntimeConfiguration({ ...environment, ...databaseEnvironment })
  const fromFile = await readRuntimeConfiguration({
    ...environment,
    ...databaseEnvironment,
    DB_PASSWORD: undefined,
    DB_PASSWORD_FILE: file
  })

  assert.deepEqual(direct.database, {
    host: 'postgres',
    port: 5432,
    database: 'dfragon',
    username: 'dfragon_api',
    password: 'synthetic-db-password'
  })
  assert.equal(fromFile.database?.password, 'synthetic-file-password')
})

test('DB 설정이 일부만 있거나 잘못되면 값 없이 시작 설정을 거절한다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'api-db-password-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const passwordFile = join(directory, 'db_password')
  await writeFile(passwordFile, 'synthetic-file-password')
  const cases = [
    { name: 'host 누락', change: { DB_HOST: undefined } },
    { name: 'host 빈 값', change: { DB_HOST: '' } },
    { name: 'host 공백', change: { DB_HOST: ' ' } },
    { name: 'username 공백', change: { DB_USERNAME: ' ' } },
    { name: 'port 누락', change: { DB_PORT: undefined } },
    { name: 'port 소수', change: { DB_PORT: '5.432' } },
    { name: 'port 범위 초과', change: { DB_PORT: '65536' } },
    { name: 'database 누락', change: { DB_NAME: undefined } },
    { name: 'username 누락', change: { DB_USERNAME: undefined } },
    { name: '비밀번호 누락', change: { DB_PASSWORD: undefined } },
    { name: '비밀번호 공백', change: { DB_PASSWORD: ' ' } },
    { name: '비밀번호 두 입력', change: { DB_PASSWORD_FILE: passwordFile } },
    {
      name: '비밀번호 파일만',
      change: {
        DB_HOST: undefined,
        DB_PORT: undefined,
        DB_NAME: undefined,
        DB_USERNAME: undefined,
        DB_PASSWORD: undefined,
        DB_PASSWORD_FILE: '/run/secrets/db_password'
      }
    }
  ]
  for (const { name, change } of cases) {
    await t.test(name, async () => {
      await assert.rejects(
        readRuntimeConfiguration({
          ...environment,
          ...databaseEnvironment,
          DB_PASSWORD: 'db-private-marker',
          ...change
        }),
        (error: unknown) => {
          assert(error instanceof Error)
          assert.equal(error.message, 'Invalid API runtime configuration')
          assert.equal(error.cause, undefined)
          assert.doesNotMatch(error.stack ?? '', /private-marker/)

          return true
        }
      )
    })
  }
})

test('운영 app으로 옮긴 운영 포트 입력은 값과 관계없이 무시하고 읽는다', async () => {
  const baseline = await readRuntimeConfiguration({ ...environment, ...databaseEnvironment })

  for (const opsPort of ['3001', '3000', '', '65536']) {
    assert.deepEqual(
      await readRuntimeConfiguration({ ...environment, ...databaseEnvironment, OPS_PORT: opsPort }),
      baseline,
      opsPort
    )
  }
})

test('점수 엔진 라이브러리는 절대 경로만 받고 파일이 없어도 시작 설정은 실패하지 않는다', async () => {
  const path = '/synthetic/missing/libdnfscore.so'

  const configuration = await readRuntimeConfiguration({ ...environment, SCORE_LIBRARY_FILE: path })

  assert.equal(configuration.scoreLibraryPath, path)
  for (const relativePath of ['', 'libdnfscore.so', './score/libdnfscore.so']) {
    await assert.rejects(
      readRuntimeConfiguration({ ...environment, SCORE_LIBRARY_FILE: relativePath }),
      /Invalid API runtime configuration/
    )
  }
})

test('스킬 계산 모듈 디렉터리는 절대 경로만 받는다', async () => {
  const path = '/synthetic/missing/skill-rates'

  const configured = await readRuntimeConfiguration({
    ...environment,
    SKILL_RATES_MODULE_DIR: path
  })

  assert.equal(configured.skillRatesModuleDirectory, path)

  for (const relativePath of ['', 'skill-rates', './models/skill-rates']) {
    await assert.rejects(
      readRuntimeConfiguration({ ...environment, SKILL_RATES_MODULE_DIR: relativePath }),
      /Invalid API runtime configuration/
    )
  }
})

test('runtime secret 파일은 원문을 유지하며 모호하거나 읽을 수 없는 입력을 거절한다', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'api-secret-input-'))
  try {
    const file = join(directory, 'secret')
    await writeFile(file, '\uFEFFsynthetic-file-secret \r\n\n')
    for (const name of ['NEOPLE_API_KEY']) {
      const fileName = `${name}_FILE`
      const configuration = await readRuntimeConfiguration({
        ...environment,
        [name]: undefined,
        [fileName]: file
      })
      assert.equal(configuration.apiKey, '\uFEFFsynthetic-file-secret \r')
      for (const candidate of [
        { [name]: 'synthetic-secret', [fileName]: file },
        { [name]: '', [fileName]: file },
        { [name]: '' },
        { [name]: undefined, [fileName]: '' },
        { [name]: undefined, [fileName]: 'relative-secret-path' },
        { [name]: undefined, [fileName]: `${file}.missing` },
        { [name]: undefined, [fileName]: directory }
      ]) {
        await assert.rejects(
          readRuntimeConfiguration({ ...environment, ...candidate }),
          new Error('Invalid API runtime configuration')
        )
      }
    }
    for (const name of ['NEOPLE_API_KEY']) {
      for (const contents of ['', ' \n', Buffer.from([0xff])]) {
        await writeFile(file, contents)
        await assert.rejects(
          readRuntimeConfiguration({
            ...environment,
            [name]: undefined,
            [`${name}_FILE`]: file
          }),
          new Error('Invalid API runtime configuration')
        )
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('runtime 필수 설정 오류는 secret과 원인 없이 정제한다', async (t) => {
  const cases = [
    { name: 'PORT 누락', change: { PORT: undefined } },
    { name: 'PORT 빈 값', change: { PORT: '' } },
    { name: 'PORT 범위 초과', change: { PORT: '65536' } },
    { name: 'Neople key 누락', change: { NEOPLE_API_KEY: undefined } },
    { name: 'Neople key 공백', change: { NEOPLE_API_KEY: ' \n' } }
  ]
  for (const { name, change } of cases) {
    await t.test(name, async () => {
      await assert.rejects(
        readRuntimeConfiguration({
          ...environment,
          NEOPLE_API_KEY: 'neople-private-marker',
          ...change
        }),
        (error: unknown) => {
          assert(error instanceof Error)
          assert.equal(error.message, 'Invalid API runtime configuration')
          assert.equal(error.cause, undefined)
          assert.doesNotMatch(error.stack ?? '', /private-marker/)

          return true
        }
      )
    })
  }
})

test('로컬 HTTPS는 두 절대 파일 경로, 일치하는 loopback origin, 유효한 PEM을 요구한다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'api-local-https-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const cert = join(directory, 'private-marker-cert.pem')
  const key = join(directory, 'private-marker-key.pem')
  const invalidCert = join(directory, 'private-marker-invalid.pem')
  const mismatchedKey = join(directory, 'private-marker-other-key.pem')
  await writeFile(cert, certificatePem)
  await writeFile(key, privateKeyPem)
  await writeFile(invalidCert, 'private-marker-invalid-certificate')
  await writeFile(
    mismatchedKey,
    generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' }
    }).privateKey
  )
  // 거절할 조건 하나만 바꾸므로 PEM 오류가 origin, 절대 경로 검사 누락을 가리지 않는다.
  for (const origin of ['https://localhost:3000', 'https://127.0.0.1:3000']) {
    const accepted = await readRuntimeConfiguration({
      ...environment,
      API_ORIGIN: origin,
      LOCAL_HTTPS_CERT_FILE: cert,
      LOCAL_HTTPS_KEY_FILE: key
    })
    assert.deepEqual(accepted.localHttps, {
      cert: Buffer.from(certificatePem),
      key: Buffer.from(privateKeyPem)
    })
  }
  const cases = [
    { name: '인증서만 제공', files: { LOCAL_HTTPS_CERT_FILE: cert } },
    { name: '키만 제공', files: { LOCAL_HTTPS_KEY_FILE: key } },
    {
      name: '상대 인증서 경로',
      files: { LOCAL_HTTPS_CERT_FILE: relative(process.cwd(), cert), LOCAL_HTTPS_KEY_FILE: key }
    },
    {
      name: '상대 키 경로',
      files: { LOCAL_HTTPS_CERT_FILE: cert, LOCAL_HTTPS_KEY_FILE: relative(process.cwd(), key) }
    },
    {
      name: '읽을 수 없는 파일',
      files: { LOCAL_HTTPS_CERT_FILE: cert + '.missing', LOCAL_HTTPS_KEY_FILE: key }
    },
    {
      name: '외부 origin',
      files: {
        LOCAL_HTTPS_CERT_FILE: cert,
        LOCAL_HTTPS_KEY_FILE: key,
        API_ORIGIN: 'https://example.invalid:3000'
      }
    },
    {
      name: '다른 포트의 origin',
      files: {
        LOCAL_HTTPS_CERT_FILE: cert,
        LOCAL_HTTPS_KEY_FILE: key,
        API_ORIGIN: 'https://localhost:3443'
      }
    },
    {
      name: '잘못된 PEM',
      files: { LOCAL_HTTPS_CERT_FILE: invalidCert, LOCAL_HTTPS_KEY_FILE: key }
    },
    {
      name: '인증서와 다른 키',
      files: { LOCAL_HTTPS_CERT_FILE: cert, LOCAL_HTTPS_KEY_FILE: mismatchedKey }
    }
  ]
  for (const { name, files } of cases) {
    await t.test(name, async () => {
      await assert.rejects(
        readRuntimeConfiguration({
          ...environment,
          API_ORIGIN: 'https://localhost:3000',
          ...files
        }),
        (error: unknown) => {
          assert(error instanceof Error)
          assert.equal(error.message, 'Invalid API runtime configuration')
          assert.equal(error.cause, undefined)
          assert.doesNotMatch(error.stack ?? '', /private-marker|ENOENT|PEM routines/)

          return true
        }
      )
    })
  }
})

test('Discord 로그인은 DB와 모든 OAuth 입력이 있고 HTTPS 웹 origin이 유효할 때 설정된다', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'api-discord-secret-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const secretPath = join(directory, 'discord-secret')
  await writeFile(secretPath, 'synthetic-discord-secret\n')

  const discord = {
    DISCORD_CLIENT_ID: '123',
    DISCORD_CLIENT_SECRET_FILE: secretPath,
    DISCORD_WEB_ORIGIN: 'https://dev.dfragon.example'
  }
  const configured = { ...environment, ...databaseEnvironment, ...discord }
  assert.deepEqual((await readRuntimeConfiguration(configured)).discord, {
    clientId: '123',
    clientSecret: 'synthetic-discord-secret',
    webOrigin: 'https://dev.dfragon.example',
    redirectUri: 'https://dev.dfragon.example/api/auth/discord/callback'
  })
  for (const candidate of [
    { ...environment, ...discord },
    { ...configured, DISCORD_CLIENT_ID: undefined },
    { ...configured, DISCORD_CLIENT_SECRET: 'synthetic-second-secret' },
    { ...configured, DISCORD_WEB_ORIGIN: 'http://dfragon.example' },
    { ...configured, DISCORD_WEB_ORIGIN: 'https://dfragon.example/callback' },
    { ...configured, DISCORD_WEB_ORIGIN: 'https://user@dfragon.example' }
  ]) {
    await assert.rejects(
      readRuntimeConfiguration(candidate),
      new Error('Invalid API runtime configuration')
    )
  }
})
