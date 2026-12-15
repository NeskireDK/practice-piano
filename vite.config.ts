import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import devtoolsJson from 'vite-plugin-devtools-json'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  build: { license: { fileName: 'third-party-licenses.txt' } },
  plugins: [devtoolsJson(), tailwindcss(), reactRouter(), tsconfigPaths()],
})
