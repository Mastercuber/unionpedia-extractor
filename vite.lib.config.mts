import {defineConfig} from 'vite'
import dts from 'vite-plugin-dts'
import {resolve} from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    dts({ include: ["src/extractor.cheerio.ts"] })
  ],
  build: {
    target: 'esnext',
    outDir: 'dist',
    lib: {
      entry: resolve(import.meta.dirname, 'src', 'extractor.cheerio.ts'),
      name: 'unionpediaExtractor',
      formats: ['es', 'cjs'],
      fileName: format => `unionpedia-extractor.${format}.js`
    },
    minify: false,
    ssr: false,
    rolldownOptions: {
      external: ['cheerio', 'follow-redirects', 'lru-cache']
    }
  }
})
