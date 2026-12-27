import { defineConfig } from 'vitest/config'
import { workspaceAliases } from '../web/workspace-aliases.ts'

export default defineConfig({
  resolve: { tsconfigPaths: true, alias: workspaceAliases, dedupe: ['react', 'react-dom'] }
})
