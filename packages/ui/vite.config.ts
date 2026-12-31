import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { uiNotices } from '@dfragon/licenses/vite'

function isExternal(id: string) {
  const isBaseUi = id === '@base-ui/react' || id.startsWith('@base-ui/react/')
  const isReact = id === 'react' || id.startsWith('react/')
  const isReactDom = id === 'react-dom' || id.startsWith('react-dom/')
  const isSharedLib = id === '@dfragon/lib' || id.startsWith('@dfragon/lib/')
  const isReactTable = id === '@tanstack/react-table'
  const isGsap = id === 'gsap' || id.startsWith('gsap/')
  const isPhosphor = id.startsWith('@phosphor-icons/react/')
  const isRuntimeDependency =
    isPhosphor || isBaseUi || isReact || isReactDom || isReactTable || isSharedLib || isGsap

  return isRuntimeDependency
}

export default defineConfig({
  plugins: [react(), uiNotices()],
  build: {
    lib: {
      entry: { index: 'src/index.tsx' },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.js`
    },
    rolldownOptions: { external: isExternal }
  }
})
