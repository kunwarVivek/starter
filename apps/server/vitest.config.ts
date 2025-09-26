import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    // Server-specific test configuration
    globals: true,
    environment: 'node',
    setupFiles: [
      '../../packages/testing/src/setup-tests.ts',
      './src/test/setup.ts'
    ],
    include: [
      'src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
    ],
    // Coverage configuration for server app
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      exclude: [
        'node_modules/**',
        'dist/**',
        'build/**',
        '**/*.d.ts',
        '**/*.config.{js,ts}',
        '**/setup-tests.{js,ts}',
        '**/test-*.{js,ts}',
        'src/index.ts',
        'prisma/**',
      ],
      thresholds: {
        global: {
          branches: 90,
          functions: 90,
          lines: 90,
          statements: 90,
        },
      },
    },
    // Performance settings for server tests
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: false,
        isolate: true,
      },
    },
    // Test timeout for server operations
    testTimeout: 30000,
    // Retry configuration for database operations
    retry: 2,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@boilerplate/testing': path.resolve(__dirname, '../../packages/testing/src'),
    },
  },
});