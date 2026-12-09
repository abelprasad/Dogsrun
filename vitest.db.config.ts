import { defineConfig } from 'vitest/config'

// Database-backed checks (need the LOCAL Supabase stack): npm run test:db
export default defineConfig({
  test: {
    include: ['src/**/*.dbtest.ts'],
    fileParallelism: false,
  },
})
