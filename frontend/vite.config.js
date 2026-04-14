import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        background: resolve(__dirname, 'src/background.js'),
        content: resolve(__dirname, 'src/content.js'),
        featureExtractor: resolve(__dirname, 'src/utils/featureExtractor.js') // Might not need as separate entry if bundled into content.js, but let's bundle it inside content.js
      },
      output: {
        entryFileNames: '[name].js', // Prevent hashing for extension scripts
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[ext]'
      }
    }
  }
})
