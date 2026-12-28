import { once } from 'node:events'
import { createServer } from 'node:http'
import { characterDetailResponse } from './scripts/character-response.ts'

function characterSample(role: 'dealer' | 'buffer', characterName: string) {
  const detail = characterDetailResponse(role)
  const characterId = `local-${role}`
  const character = { ...detail.character, serverId: 'cain', characterId, characterName }

  const imageUrl = `https://img-api.neople.co.kr/df/servers/cain/characters/${characterId}?zoom=1`

  return {
    row: { ...character, imageUrl },
    detail: { ...detail, character }
  }
}

const samples = [characterSample('dealer', '캐릭터1'), characterSample('buffer', '캐릭터2')]

function localResponse(url: URL) {
  if (url.pathname === '/auth/session') {
    return { account: null }
  }

  if (url.pathname === '/items/today-grade') {
    const expiresAt = new Date(Date.now() + 3_600_000).toISOString()

    return { percent: 85, expiresAt }
  }

  if (url.pathname === '/characters') {
    const name = url.searchParams.get('characterName') ?? ''
    const server = url.searchParams.get('serverId') ?? 'all'
    const rows = samples
      .map(({ row }) => row)
      .filter(
        (row) => (server === 'all' || server === row.serverId) && row.characterName.includes(name)
      )

    return { rows }
  }

  return samples.find(
    ({ row }) => url.pathname === `/characters/${row.serverId}/${row.characterId}`
  )?.detail
}

function apiTarget(baseUrl: string, close?: () => void) {
  const proxy = `${baseUrl}/**`

  return { baseUrl, proxy, close }
}

export async function localApi(mode: string | undefined) {
  if (mode === 'dev') {
    return apiTarget('https://dev.dfragon.com/api')
  }

  if (mode !== undefined && mode !== 'stub') {
    throw new Error('DFRAGON_LOCAL_API에는 stub 또는 dev를 입력하세요.')
  }

  const server = createServer((request, response) => {
    const url = URL.parse(`http://127.0.0.1${request.url}`)
    const body = url && request.method === 'GET' ? localResponse(url) : undefined
    response.writeHead(body ? 200 : 404, { 'Content-Type': 'application/json' })
    response.end(
      JSON.stringify(body ?? { error: { code: 'NOT_FOUND', message: '대역에 없는 요청입니다.' } })
    )
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  server.unref()
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('로컬 API 대역의 포트를 확인할 수 없습니다.')
  }

  return apiTarget(`http://127.0.0.1:${address.port}`, () => {
    server.close()
  })
}
