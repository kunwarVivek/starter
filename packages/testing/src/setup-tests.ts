import { beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { setupTestDatabase, teardownTestDatabase } from './utils/test-database';

// Global test setup
beforeAll(async () => {
  // Set up test environment
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;

  // Initialize test database
  await setupTestDatabase();
});

afterAll(async () => {
  // Clean up test environment
  await teardownTestDatabase();
});

beforeEach(async () => {
  // Reset test state before each test
  await setupTestDatabase();
});

afterEach(async () => {
  // Clean up after each test
  await teardownTestDatabase();
});

// Global test utilities
global.testUtils = {
  // Database utilities
  db: () => setupTestDatabase(),

  // Auth utilities
  createTestUser: async (userData: any) => {
    // Implementation will be added later
    return userData;
  },

  // Tenant utilities
  createTestTenant: async (tenantData: any) => {
    // Implementation will be added later
    return tenantData;
  },

  // Mock utilities
  mockAuth: () => ({
    user: { id: 'test-user', email: 'test@example.com' },
    session: { id: 'test-session' },
  }),

  mockTenant: (tenantId: string) => ({
    id: tenantId,
    name: `Test Tenant ${tenantId}`,
  }),
};

// Type definitions for global utilities
declare global {
  var testUtils: {
    db: () => Promise<any>;
    createTestUser: (userData: any) => Promise<any>;
    createTestTenant: (tenantData: any) => Promise<any>;
    mockAuth: () => any;
    mockTenant: (tenantId: string) => any;
  };
}