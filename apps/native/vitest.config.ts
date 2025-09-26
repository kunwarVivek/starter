import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    // Native app test configuration
    globals: true,
    environment: 'jsdom',
    setupFiles: [
      '../../packages/testing/src/setup-tests.ts',
      './src/test/setup.ts'
    ],
    include: [
      '**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/ios/**',
      '**/android/**',
      '**/coverage/**',
    ],
    // Coverage configuration for native app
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
        'app.json',
        'babel.config.js',
        'metro.config.js',
      ],
      thresholds: {
        global: {
          branches: 80,
          functions: 80,
          lines: 80,
          statements: 80,
        },
      },
    },
    // React Native Testing Library configuration
    environmentOptions: {
      jsdom: {
        resources: 'usable',
      },
    },
    // Test timeout for native operations
    testTimeout: 15000,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
      '@boilerplate/testing': path.resolve(__dirname, '../../packages/testing/src'),
      // React Native specific aliases
      'react-native': 'react-native-web',
      'react-native$': 'react-native-web',
    },
  },
});