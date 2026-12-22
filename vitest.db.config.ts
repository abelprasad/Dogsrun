import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Database-backed checks (need the LOCAL Supabase stack): npm run test:db
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['src/**/*.dbtest.ts'],
    fileParallelism: false,
  },
})
