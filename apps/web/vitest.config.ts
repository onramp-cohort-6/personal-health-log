import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Read the `@/` paths from tsconfig.json, so they are listed only there
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['./test/setup.ts'],
    // Not a real address: a request that escapes the fake API can't reach the dev one
    // One time zone, so a time on screen is the same on every computer
    env: { NEXT_PUBLIC_API_URL: 'http://api.test', TZ: 'UTC' },
    restoreMocks: true,
  },
});
