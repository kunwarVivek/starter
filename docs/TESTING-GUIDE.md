# Testing Guide

## Overview

This comprehensive testing guide outlines the testing strategies, methodologies, and best practices for the B2B Enterprise SaaS platform. The platform requires 90%+ test coverage with Test-Driven Development (TDD) mandatory to ensure SOC2 Type II compliance and maintain zero cross-tenant data leakage.

## Table of Contents

- [Testing Philosophy](#testing-philosophy)
- [Test-Driven Development (TDD)](#test-driven-development-tdd)
- [Testing Architecture](#testing-architecture)
- [Test Categories](#test-categories)
- [Multi-Tenant Testing](#multi-tenant-testing)
- [Performance Testing](#performance-testing)
- [Security Testing](#security-testing)
- [Testing Tools and Setup](#testing-tools-and-setup)
- [Test Data Management](#test-data-management)
- [Continuous Testing](#continuous-testing)

## Testing Philosophy

### Core Principles

1. **TDD Mandatory**: All new features must be developed using Test-Driven Development
2. **90%+ Coverage**: Minimum test coverage requirement across all services
3. **Multi-Tenant Focus**: Every test must validate tenant isolation
4. **SOC2 Compliance**: All tests must verify audit logging and compliance
5. **Performance Validation**: Tests must ensure sub-100ms response times
6. **Zero Trust**: Tests must verify no cross-tenant data leakage

### Testing Mindset

- **Fail Fast**: Tests should catch issues early in development
- **Comprehensive Coverage**: Test both happy path and edge cases
- **Realistic Scenarios**: Use production-like test data and scenarios
- **Continuous Validation**: Tests run on every commit and deployment

## Test-Driven Development (TDD)

### TDD Workflow

#### 1. Red Phase - Write Failing Test
```typescript
// ✅ Correct - Write test before implementation
describe('UserService', () => {
  describe('createUser', () => {
    it('should create a user with valid data', async () => {
      // Arrange
      const tenantId = 'tenant-123';
      const userData = {
        email: 'test@example.com',
        firstName: 'John',
        lastName: 'Doe'
      };

      // Act & Assert
      await expect(userService.createUser(userData, tenantId))
        .rejects.toThrow('Method not implemented');
    });
  });
});
```

#### 2. Green Phase - Implement Minimum Code
```typescript
// ✅ Correct - Minimum implementation to pass test
class UserService {
  async createUser(userData: CreateUserData, tenantId: string): Promise<User> {
    // Minimum implementation
    const user = {
      id: 'user-123',
      ...userData,
      organizationId: tenantId,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    return user;
  }
}
```

#### 3. Refactor Phase - Improve Implementation
```typescript
// ✅ Correct - Refactored implementation with proper validation
class UserService {
  async createUser(userData: CreateUserData, tenantId: string): Promise<User> {
    // Input validation
    const validatedData = CreateUserSchema.parse(userData);

    // Check for existing user
    const existingUser = await this.findUserByEmail(validatedData.email, tenantId);
    if (existingUser) {
      throw new ValidationError('User already exists');
    }

    // Create user with audit logging
    const user = await prisma.user.create({
      data: {
        ...validatedData,
        organizationId: tenantId
      }
    });

    // Audit log
    await auditService.log({
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: user.id,
      organizationId: tenantId,
      metadata: { email: user.email }
    });

    return user;
  }
}
```

### TDD Best Practices

#### 1. Test Structure
```typescript
// ✅ Correct - Clear test structure
describe('Feature/Component', () => {
  describe('Method/Functionality', () => {
    beforeEach(() => {
      // Setup test fixtures
    });

    afterEach(() => {
      // Cleanup test data
    });

    it('should handle success case', async () => {
      // Test implementation
    });

    it('should handle error case', async () => {
      // Test implementation
    });

    it('should validate input', async () => {
      // Test implementation
    });
  });
});
```

#### 2. Descriptive Test Names
```typescript
// ✅ Correct - Descriptive test names
it('should create user when valid data is provided', async () => { ... });
it('should throw validation error when email is invalid', async () => { ... });
it('should throw duplicate error when user already exists', async () => { ... });
it('should audit log user creation with SOC2 compliance', async () => { ... });
```

## Testing Architecture

### Test Organization

```
apps/server/src/
├── __tests__/
│   ├── unit/                    # Unit tests
│   │   ├── lib/                # Unit tests for utilities
│   │   ├── services/           # Unit tests for services
│   │   └── utils/              # Unit tests for helpers
│   ├── integration/            # Integration tests
│   │   ├── api/                # API endpoint tests
│   │   ├── database/           # Database integration tests
│   │   └── services/           # Service integration tests
│   ├── e2e/                    # End-to-end tests
│   │   ├── scenarios/          # Complete user scenarios
│   │   └── workflows/          # Business workflow tests
│   └── fixtures/               # Test data fixtures
│       ├── tenants.ts          # Tenant test data
│       ├── users.ts            # User test data
│       └── audit-logs.ts       # Audit log test data
└── test-setup/
    ├── database.ts             # Database test setup
    ├── redis.ts                # Redis test setup
    └── audit.ts                # Audit test setup
```

### Test Configuration

#### 1. Vitest Configuration
```typescript
// vitest.config.ts
export default {
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./src/__tests__/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      exclude: [
        'node_modules/',
        'dist/',
        '**/*.d.ts',
        '**/*.config.ts',
        '**/migrations/**'
      ],
      thresholds: {
        global: {
          branches: 90,
          functions: 90,
          lines: 90,
          statements: 90
        }
      }
    }
  }
};
```

#### 2. Test Setup
```typescript
// src/__tests__/setup.ts
import { beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { setupDatabase } from './test-setup/database';
import { setupRedis } from './test-setup/redis';
import { setupAuditService } from './test-setup/audit';

beforeAll(async () => {
  // Global test setup
  await setupDatabase();
  await setupRedis();
  await setupAuditService();
});

beforeEach(async () => {
  // Reset test state
  await resetDatabase();
  await clearRedisCache();
});

afterEach(async () => {
  // Cleanup after each test
  await cleanupTestData();
});

afterAll(async () => {
  // Global test cleanup
  await teardownDatabase();
  await teardownRedis();
});
```

## Test Categories

### Unit Tests

#### 1. Service Layer Testing
```typescript
// ✅ Correct - Unit test for service layer
describe('UserService', () => {
  let userService: UserService;
  let mockPrisma: any;
  let mockAuditService: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn()
      }
    };

    mockAuditService = {
      log: vi.fn()
    };

    userService = new UserService('tenant-123');
    // Inject mocks
    userService['prisma'] = mockPrisma;
    userService['auditService'] = mockAuditService;
  });

  describe('createUser', () => {
    it('should create user successfully', async () => {
      const userData = {
        email: 'test@example.com',
        firstName: 'John',
        lastName: 'Doe'
      };

      const mockUser = {
        id: 'user-123',
        ...userData,
        organizationId: 'tenant-123',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      mockPrisma.user.create.mockResolvedValue(mockUser);

      const result = await userService.createUser(userData);

      expect(result).toEqual(mockUser);
      expect(mockPrisma.user.create).toHaveBeenCalledWith({
        data: {
          ...userData,
          organizationId: 'tenant-123'
        }
      });
      expect(mockAuditService.log).toHaveBeenCalledWith({
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: 'user-123',
        organizationId: 'tenant-123',
        metadata: { email: 'test@example.com' }
      });
    });
  });
});
```

#### 2. Utility Function Testing
```typescript
// ✅ Correct - Unit test for utility functions
describe('validationUtils', () => {
  describe('validateEmail', () => {
    it('should return true for valid email', () => {
      expect(validateEmail('test@example.com')).toBe(true);
      expect(validateEmail('user.name@domain.co.uk')).toBe(true);
    });

    it('should return false for invalid email', () => {
      expect(validateEmail('invalid-email')).toBe(false);
      expect(validateEmail('@domain.com')).toBe(false);
      expect(validateEmail('test@')).toBe(false);
    });
  });
});
```

### Integration Tests

#### 1. API Endpoint Testing
```typescript
// ✅ Correct - Integration test for API endpoints
describe('User API', () => {
  let app: any;
  let tenantId: string;
  let authToken: string;

  beforeEach(async () => {
    app = createTestApp();
    tenantId = await createTestTenant();
    authToken = await getAuthToken(tenantId);
  });

  describe('POST /api/users', () => {
    it('should create user successfully', async () => {
      const userData = {
        email: 'test@example.com',
        firstName: 'John',
        lastName: 'Doe'
      };

      const response = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${authToken}`)
        .set('X-Tenant-ID', tenantId)
        .send(userData);

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        email: 'test@example.com',
        firstName: 'John',
        lastName: 'Doe'
      });

      // Verify audit log was created
      const auditLogs = await getAuditLogs(tenantId);
      expect(auditLogs).toContainEqual(
        expect.objectContaining({
          action: 'USER_CREATED',
          entityType: 'USER'
        })
      );
    });

    it('should reject request without tenant ID', async () => {
      const response = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ email: 'test@example.com' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID required');
    });
  });
});
```

#### 2. Database Integration Testing
```typescript
// ✅ Correct - Database integration test
describe('User Database Operations', () => {
  let prisma: PrismaClient;
  let tenantId: string;

  beforeEach(async () => {
    prisma = new PrismaClient();
    tenantId = await createTestTenant(prisma);
  });

  afterEach(async () => {
    await prisma.$disconnect();
  });

  it('should create user with tenant isolation', async () => {
    const userData = {
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      organizationId: tenantId
    };

    const user = await prisma.user.create({ data: userData });

    // Verify user was created
    expect(user.organizationId).toBe(tenantId);

    // Verify tenant isolation
    const usersInTenant = await prisma.user.findMany({
      where: { organizationId: tenantId }
    });
    expect(usersInTenant).toHaveLength(1);

    // Verify no cross-tenant leakage
    const otherTenantId = 'other-tenant-123';
    const usersInOtherTenant = await prisma.user.findMany({
      where: { organizationId: otherTenantId }
    });
    expect(usersInOtherTenant).toHaveLength(0);
  });
});
```

### End-to-End (E2E) Tests

#### 1. Complete User Workflows
```typescript
// ✅ Correct - E2E test for complete workflow
describe('User Management Workflow', () => {
  let browser: any;
  let page: any;
  let tenantId: string;

  beforeEach(async () => {
    browser = await chromium.launch();
    page = await browser.newPage();
    tenantId = await createTestTenant();
  });

  afterEach(async () => {
    await browser.close();
  });

  it('should complete user creation workflow', async () => {
    // Navigate to application
    await page.goto('/login');
    await page.fill('#email', 'admin@example.com');
    await page.fill('#password', 'password');
    await page.click('button[type="submit"]');

    // Navigate to user management
    await page.goto('/admin/users');
    await page.click('button:has-text("Create User")');

    // Fill user form
    await page.fill('#email', 'newuser@example.com');
    await page.fill('#firstName', 'Jane');
    await page.fill('#lastName', 'Doe');
    await page.selectOption('#role', 'user');
    await page.click('button[type="submit"]');

    // Verify user was created
    await page.waitForSelector('.success-message');
    expect(await page.textContent('.success-message'))
      .toContain('User created successfully');

    // Verify user appears in list
    await page.waitForSelector('table');
    const userRow = await page.locator('table tbody tr').first();
    expect(await userRow.textContent()).toContain('newuser@example.com');
  });
});
```

## Multi-Tenant Testing

### Tenant Isolation Testing

#### 1. Cross-Tenant Data Leakage Prevention
```typescript
// ✅ Correct - Test for tenant isolation
describe('Tenant Isolation', () => {
  let tenantAId: string;
  let tenantBId: string;
  let userServiceA: UserService;
  let userServiceB: UserService;

  beforeEach(async () => {
    tenantAId = await createTestTenant('tenant-a');
    tenantBId = await createTestTenant('tenant-b');
    userServiceA = new UserService(tenantAId);
    userServiceB = new UserService(tenantBId);
  });

  it('should prevent cross-tenant data access', async () => {
    // Create user in tenant A
    const userA = await userServiceA.createUser({
      email: 'user-a@example.com',
      firstName: 'User',
      lastName: 'A'
    });

    // Create user in tenant B
    const userB = await userServiceB.createUser({
      email: 'user-b@example.com',
      firstName: 'User',
      lastName: 'B'
    });

    // Verify tenant A cannot access tenant B's data
    const usersInA = await userServiceA.getUsers();
    expect(usersInA).toHaveLength(1);
    expect(usersInA[0].email).toBe('user-a@example.com');

    // Verify tenant B cannot access tenant A's data
    const usersInB = await userServiceB.getUsers();
    expect(usersInB).toHaveLength(1);
    expect(usersInB[0].email).toBe('user-b@example.com');

    // Verify no cross-contamination
    expect(usersInA[0].organizationId).toBe(tenantAId);
    expect(usersInB[0].organizationId).toBe(tenantBId);
  });
});
```

#### 2. Concurrent Tenant Operations
```typescript
// ✅ Correct - Test concurrent tenant operations
describe('Concurrent Tenant Operations', () => {
  it('should handle concurrent requests from multiple tenants', async () => {
    const tenantIds = await Promise.all([
      createTestTenant('tenant-1'),
      createTestTenant('tenant-2'),
      createTestTenant('tenant-3')
    ]);

    // Simulate concurrent user creation across tenants
    const results = await Promise.allSettled(
      tenantIds.map((tenantId, index) =>
        createUserInTenant({
          email: `user${index}@example.com`,
          firstName: `User${index}`,
          lastName: 'Test'
        }, tenantId)
      )
    );

    // Verify all operations succeeded
    results.forEach((result, index) => {
      expect(result.status).toBe('fulfilled');
      if (result.status === 'fulfilled') {
        expect(result.value.organizationId).toBe(tenantIds[index]);
      }
    });

    // Verify tenant isolation
    for (const tenantId of tenantIds) {
      const users = await getUsersInTenant(tenantId);
      expect(users).toHaveLength(1);
      expect(users[0].organizationId).toBe(tenantId);
    }
  });
});
```

### Performance Testing

#### 1. Response Time Testing
```typescript
// ✅ Correct - Performance testing for response times
describe('Performance Requirements', () => {
  it('should meet sub-100ms response time for tenant queries', async () => {
    const tenantId = await createTestTenant();
    await createTestUsers(tenantId, 1000); // Create test data

    const startTime = performance.now();

    const users = await getUsersInTenant(tenantId);

    const endTime = performance.now();
    const responseTime = endTime - startTime;

    expect(responseTime).toBeLessThan(100);
    expect(users).toHaveLength(1000);
  });

  it('should handle 10,000+ concurrent tenants', async () => {
    const tenantIds = await createMultipleTenants(10000);

    const startTime = performance.now();

    const results = await Promise.all(
      tenantIds.map(tenantId => getUsersInTenant(tenantId))
    );

    const endTime = performance.now();
    const totalTime = endTime - startTime;

    // Should complete within reasonable time
    expect(totalTime).toBeLessThan(5000); // 5 seconds for 10k tenants
    expect(results).toHaveLength(10000);
  });
});
```

#### 2. Load Testing
```typescript
// ✅ Correct - Load testing for high concurrency
describe('Load Testing', () => {
  it('should handle peak load with <70% resource utilization', async () => {
    const tenantId = await createTestTenant();
    await createTestUsers(tenantId, 10000);

    // Simulate peak load
    const concurrentRequests = 1000;
    const requests = Array(concurrentRequests).fill(null).map(() =>
      getUsersInTenant(tenantId)
    );

    const startTime = performance.now();
    const results = await Promise.allSettled(requests);
    const endTime = performance.now();

    const successCount = results.filter(r => r.status === 'fulfilled').length;
    const successRate = (successCount / concurrentRequests) * 100;
    const averageResponseTime = (endTime - startTime) / concurrentRequests;

    // Verify performance requirements
    expect(successRate).toBeGreaterThan(99.9); // 99.9% success rate
    expect(averageResponseTime).toBeLessThan(100); // <100ms average
  });
});
```

## Security Testing

### SOC2 Compliance Testing

#### 1. Audit Logging Verification
```typescript
// ✅ Correct - SOC2 audit logging tests
describe('SOC2 Compliance', () => {
  it('should create audit log for all data modifications', async () => {
    const tenantId = await createTestTenant();
    const userData = {
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe'
    };

    const user = await createUser(userData, tenantId);

    // Verify audit log was created
    const auditLogs = await getAuditLogs(tenantId);
    const userCreationLog = auditLogs.find(log =>
      log.action === 'USER_CREATED' &&
      log.entityId === user.id
    );

    expect(userCreationLog).toBeDefined();
    expect(userCreationLog).toMatchObject({
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: user.id,
      organizationId: tenantId,
      complianceFlags: ['SOC2', 'GDPR'],
      riskScore: 'LOW'
    });
  });
});
```

#### 2. Authentication Testing
```typescript
// ✅ Correct - Authentication security testing
describe('Authentication Security', () => {
  it('should achieve 99.9% authentication success rate', async () => {
    const tenantId = await createTestTenant();
    const validCredentials = {
      email: 'admin@example.com',
      password: 'correct-password'
    };

    // Test valid authentication
    const authAttempts = 1000;
    const results = await Promise.all(
      Array(authAttempts).fill(null).map(() =>
        authenticateUser(validCredentials, tenantId)
      )
    );

    const successCount = results.filter(r => r.success).length;
    const successRate = (successCount / authAttempts) * 100;

    expect(successRate).toBeGreaterThanOrEqual(99.9);
  });

  it('should handle authentication failures securely', async () => {
    const invalidCredentials = {
      email: 'invalid@example.com',
      password: 'wrong-password'
    };

    const response = await authenticateUser(invalidCredentials, 'tenant-123');

    expect(response.success).toBe(false);
    expect(response.error).toBe('Invalid credentials');

    // Verify no sensitive information leaked
    expect(response.error).not.toContain('password');
    expect(response.error).not.toContain('user');
  });
});
```

## Testing Tools and Setup

### Test Utilities

#### 1. Test Data Factories
```typescript
// ✅ Correct - Test data factories
export class UserFactory {
  static createUser(overrides: Partial<User> = {}): User {
    return {
      id: `user-${Date.now()}`,
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      organizationId: 'tenant-123',
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides
    };
  }

  static createUserData(overrides: Partial<CreateUserData> = {}): CreateUserData {
    return {
      email: 'test@example.com',
      firstName: 'John',
      lastName: 'Doe',
      ...overrides
    };
  }
}

export class TenantFactory {
  static createTenant(overrides: Partial<Tenant> = {}): Tenant {
    return {
      id: `tenant-${Date.now()}`,
      name: 'Test Tenant',
      domain: 'test-tenant.com',
      status: 'ACTIVE',
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides
    };
  }
}
```

#### 2. Test Database Setup
```typescript
// ✅ Correct - Test database setup
export class TestDatabase {
  private static prisma: PrismaClient;

  static async setup(): Promise<void> {
    this.prisma = new PrismaClient({
      datasources: {
        db: {
          url: process.env.TEST_DATABASE_URL
        }
      }
    });

    // Run migrations
    await this.prisma.$migrate();
  }

  static async reset(): Promise<void> {
    // Reset all tables
    await this.prisma.user.deleteMany();
    await this.prisma.tenant.deleteMany();
    await this.prisma.auditLog.deleteMany();
  }

  static async teardown(): Promise<void> {
    await this.prisma.$disconnect();
  }

  static getClient(): PrismaClient {
    return this.prisma;
  }
}
```

### Test Configuration

#### 1. Environment-Specific Testing
```typescript
// ✅ Correct - Environment-specific test configuration
export const testConfig = {
  development: {
    databaseUrl: process.env.TEST_DATABASE_URL,
    redisUrl: process.env.TEST_REDIS_URL,
    logLevel: 'debug'
  },
  staging: {
    databaseUrl: process.env.STAGING_DATABASE_URL,
    redisUrl: process.env.STAGING_REDIS_URL,
    logLevel: 'info'
  },
  production: {
    databaseUrl: process.env.PRODUCTION_DATABASE_URL,
    redisUrl: process.env.PRODUCTION_REDIS_URL,
    logLevel: 'warn'
  }
};

const currentEnv = process.env.NODE_ENV || 'development';
export const config = testConfig[currentEnv];
```

## Test Data Management

### Test Data Strategy

#### 1. Realistic Test Data
```typescript
// ✅ Correct - Realistic test data
export const testTenants = [
  {
    id: 'tenant-enterprise',
    name: 'Enterprise Corp',
    domain: 'enterprise.com',
    status: 'ACTIVE',
    userCount: 5000,
    features: ['advanced-analytics', 'custom-integrations']
  },
  {
    id: 'tenant-startup',
    name: 'Startup Inc',
    domain: 'startup.io',
    status: 'ACTIVE',
    userCount: 50,
    features: ['basic-plan']
  },
  {
    id: 'tenant-inactive',
    name: 'Inactive Company',
    domain: 'inactive.com',
    status: 'SUSPENDED',
    userCount: 0,
    features: []
  }
];
```

#### 2. Test Data Isolation
```typescript
// ✅ Correct - Test data isolation
export class TestDataManager {
  private static tenantData = new Map<string, any>();

  static async createTenantData(tenantId: string): Promise<void> {
    const tenant = await createTestTenant(tenantId);
    const users = await createTestUsers(tenantId, 100);
    const auditLogs = await createTestAuditLogs(tenantId, 50);

    this.tenantData.set(tenantId, {
      tenant,
      users,
      auditLogs
    });
  }

  static async cleanupTenantData(tenantId: string): Promise<void> {
    await deleteTenantData(tenantId);
    this.tenantData.delete(tenantId);
  }

  static getTenantData(tenantId: string): any {
    return this.tenantData.get(tenantId);
  }
}
```

## Continuous Testing

### CI/CD Integration

#### 1. GitHub Actions Configuration
```yaml
# .github/workflows/test.yml
name: Test Suite

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node-version: [18, 20]

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ matrix.node-version }}
          cache: 'pnpm'

      - name: Install dependencies
        run: pnpm install

      - name: Run linting
        run: pnpm run check

      - name: Run type checking
        run: pnpm run check-types

      - name: Run tests
        run: pnpm run test:coverage

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          token: ${{ secrets.CODECOV_TOKEN }}
```

#### 2. Coverage Reporting
```typescript
// ✅ Correct - Coverage reporting integration
export const coverageConfig = {
  thresholds: {
    global: {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90
    },
    // Critical paths require 100% coverage
    critical: {
      'src/lib/auth/**': 100,
      'src/lib/tenant-*/**': 100,
      'src/lib/audit-*/**': 100
    }
  },
  reporters: [
    'text',
    'json',
    'html',
    'lcov'
  ]
};
```

### Test Monitoring

#### 1. Test Performance Monitoring
```typescript
// ✅ Correct - Test performance monitoring
export class TestMetrics {
  private static metrics = new Map<string, number[]>();

  static recordTestTime(testName: string, duration: number): void {
    if (!this.metrics.has(testName)) {
      this.metrics.set(testName, []);
    }
    this.metrics.get(testName)!.push(duration);
  }

  static getAverageTime(testName: string): number {
    const times = this.metrics.get(testName) || [];
    return times.reduce((sum, time) => sum + time, 0) / times.length;
  }

  static getSlowTests(threshold: number = 1000): string[] {
    const slowTests: string[] = [];
    for (const [testName, times] of this.metrics) {
      const avgTime = this.getAverageTime(testName);
      if (avgTime > threshold) {
        slowTests.push(`${testName}: ${avgTime.toFixed(2)}ms`);
      }
    }
    return slowTests;
  }
}
```

---

This comprehensive testing guide ensures that all code meets the stringent requirements of the B2B Enterprise SaaS platform, including 90%+ test coverage, SOC2 Type II compliance, multi-tenant isolation, and performance requirements.