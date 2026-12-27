import { http, passthrough } from 'msw'
import { expect, it } from 'vitest'
import { candidatesSchema } from '#entities/character/model/character-schemas'
import { characterDetailViewSchema } from '#entities/character/model/character-detail-view'
import { server } from '#testing/test-support/msw-server'
import { localApi } from './local-api'

it('기본 대역에서 검색 결과의 주소로 상세 응답을 받고 없는 경로는 404로 끝낸다', async () => {
  const api = await localApi(undefined)
  try {
    const target = new URL(api.baseUrl)
    expect(target.hostname).toBe('127.0.0.1')
    expect(target.protocol).toBe('http:')
    expect(api.proxy).toBe(`${api.baseUrl}/**`)
    server.use(http.get(`${api.baseUrl}/*`, () => passthrough()))
    const search = await fetch(`${api.baseUrl}/characters?characterName=캐릭터&serverId=all`)
    const { rows } = candidatesSchema.parse(await search.json())
    expect(rows.map((row) => row.characterName)).toEqual(['캐릭터1', '캐릭터2'])

    for (const { serverId, characterId, characterName } of rows) {
      const response = await fetch(`${api.baseUrl}/characters/${serverId}/${characterId}`)
      const detail = characterDetailViewSchema.parse(await response.json())
      expect(detail.character).toMatchObject({ serverId, characterId, characterName })
    }

    const missing = await fetch(`${api.baseUrl}/characters/cain/unknown`)
    expect(missing.status).toBe(404)
  } finally {
    api.close?.()
  }
})

it('개발 API를 선택하면 SSR과 프록시가 같은 개발 주소에 /api를 한 번만 붙인다', async () => {
  const api = await localApi('dev')
  expect(api.baseUrl).toBe('https://dev.dfragon.com/api')
  expect(api.proxy).toBe('https://dev.dfragon.com/api/**')
})

it('운영 API 주소를 로컬 모드로 지정하면 시작하지 않는다', async () => {
  await expect(localApi('https://api.dfragon.com')).rejects.toThrow('DFRAGON_LOCAL_API')
})
