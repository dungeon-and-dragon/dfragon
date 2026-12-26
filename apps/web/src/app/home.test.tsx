import { createRequestHandler, defaultRenderHandler } from '@tanstack/react-router/ssr/server'
import { afterAll, expect, it, vi } from 'vitest'
import { server } from '#testing/test-support/msw-server'
import { getRouter } from './router'

const SELECTED_ALL_TAB = /<button[^>]*aria-selected="true"[^>]*>전체<\/button>/

vi.hoisted(() => {
  vi.stubEnv('DFRAGON_API_ORIGIN', 'http://api.internal.test:3000')
})

vi.mock('#app/site.css?url', () => ({ default: '/assets/site.css' }))

afterAll(() => {
  vi.unstubAllEnvs()
})

it.each(['/', '/?category=unknown'])(
  '홈 주소 %s를 열면 소식이 없는 전체 탭과 대표 주소, WebSite 구조화 데이터를 SSR하고 가격은 조회하지 않는다',
  async (pathname) => {
    const requested: string[] = []

    function captureRequest({ request }: { request: Request }): void {
      requested.push(new URL(request.url).pathname)
    }

    const request = new Request(`http://localhost${pathname}`)
    const handler = createRequestHandler({ createRouter: getRouter, request })
    server.events.on('request:start', captureRequest)

    try {
      const response = await handler(defaultRenderHandler)
      const html = await response.text()

      expect(response.status).toBe(200)
      expect(html).toContain('<title>최근 소식 - DFragon</title>')
      expect(html).toContain('href="https://dfragon.com/"')
      expect(html).toContain('"@type":"WebSite"')
      expect(html).toMatch(SELECTED_ALL_TAB)
      expect(html).toContain('아직 등록된 소식이 없습니다.')
      expect(html).not.toContain('href="/blog/professions-leveling"')
      expect(requested).not.toContain('/items/profession-prices')
      expect(html).not.toContain('직업별 스킬 채택률과 개화 분포 집계')
      expect(requested).not.toContain('/items/soul-prices')
    } finally {
      server.events.removeListener('request:start', captureRequest)
    }
  }
)
