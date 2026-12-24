import { defineConfig } from 'vitest/config'

export default defineConfig({
  server: {
    port: 5173,
    host: true,
    proxy: { '/socket.io': { target: 'http://localhost:3000', ws: true } },
  },
  build: { chunkSizeWarningLimit: 2000, target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60000 },
})
