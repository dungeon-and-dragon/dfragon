import { readFileSync } from 'node:fs'

// 컨테이너 검사에서만 단 한 개의 합성 키를 허용하고 외부 요청을 막는다.
const expectedKey = readFileSync('/run/secrets/neople_api_key', 'utf8').trim()

globalThis.fetch = async (request) => {
  if (request.headers.get('apikey') !== expectedKey) {
    throw new Error('Unexpected Neople key')
  }

  if (new URL(request.url).pathname.endsWith('/timeline')) {
    process.stdout.write('synthetic-timeline-request\n')
  }

  return Response.json({ error: { code: 'API002' } }, { status: 429 })
}
