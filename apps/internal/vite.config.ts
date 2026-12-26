import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { CSS_TARGET } from '@dfragon/design/css-target'
import { clientNotices, uiNotices } from '@dfragon/licenses/vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { workspaceAliases } from './workspace-aliases.ts'

// 운영에서는 host의 reverse proxy가 /api를 그대로 운영 app으로 넘기므로, 개발 서버도 경로를 바꾸지 않고 넘긴다.
const DEFAULT_OPS_PORT = '3444'
const opsPort = process.env.OPS_PORT ?? DEFAULT_OPS_PORT

const CATALOG_FILE = 'professions.v1.json'

function localProfessions(directory: string | undefined): Plugin {
  return {
    name: 'local-professions',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const [path] = request.url?.split('?') ?? []

        if (path !== `/professions/${CATALOG_FILE}`) {
          next()

          return
        }

        const file = directory
          ? await readFile(join(directory, CATALOG_FILE)).catch(() => null)
          : null

        if (file === null) {
          response.statusCode = 404
          response.end()

          return
        }

        response.setHeader('Content-Type', 'application/json')
        response.end(file)
      })
    }
  }
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    uiNotices(),
    clientNotices(),
    localProfessions(process.env.DFRAGON_PROFESSIONS_DIR)
  ],
  build: { cssTarget: CSS_TARGET },
  resolve: { alias: workspaceAliases, dedupe: ['react', 'react-dom'] },
  server: { port: 5174, proxy: { '/api/': { target: `http://localhost:${opsPort}` } } }
})
