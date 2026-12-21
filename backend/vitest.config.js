import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test', JWT_SECRET: 'test-secret' },
    // First run downloads a MongoDB binary for the in-memory server.
    testTimeout: 30000,
    hookTimeout: 120000,
    include: ['tests/**/*.test.js'],
  },
});
