import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it.each([
  ['http://dfragon-api-dev:3000', true],
  ['http://dfragon-api:3000', false],
  ['https://api.dfragon.com', false],
  [undefined, false]
])('서버의 API 주소가 %s일 때 개발 사이트 판별은 %s다', async (origin, expected) => {
  vi.stubEnv('DFRAGON_API_ORIGIN', origin)

  const { isDevelopmentSite } = await import('./development-site')

  expect(isDevelopmentSite).toBe(expected)
})

it.each([
  ['dev.dfragon.com', true],
  ['dfragon.com', false],
  ['localhost', false],
  ['dev.dfragon.com.example.net', false]
])('브라우저의 호스트가 %s일 때 개발 사이트 판별은 %s다', async (hostname, expected) => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://dfragon-api-dev:3000')
  vi.stubGlobal('window', { location: { hostname } })

  const { isDevelopmentSite } = await import('./development-site')

  expect(isDevelopmentSite).toBe(expected)
})
