# 🧪 Testing Package

Comprehensive testing utilities and shared test infrastructure for the B2B SaaS platform, designed to ensure 90%+ test coverage with enterprise-grade testing practices.

## 🎯 Overview

This package provides a complete testing ecosystem with:
- **Test utilities** for common testing patterns
- **Factory functions** for test data generation
- **Mock implementations** for external dependencies
- **Test helpers** for database and API testing
- **Performance testing** utilities
- **SOC2 compliance** testing tools

## 🏗️ Architecture

### Testing Philosophy
- **Test-Driven Development (TDD)** approach
- **90%+ code coverage** requirement
- **Integration testing** for critical paths
- **Performance testing** for scalability
- **Security testing** for compliance

### Technology Stack
- **Test Runner**: Vitest with TypeScript support
- **Coverage**: @vitest/coverage-v8
- **Database**: Prisma with test database isolation
- **API Testing**: tRPC with test client
- **Mocking**: Vitest mocking utilities
- **Assertions**: Native assertions with custom matchers

## 🚀 Quick Start

### Installation
```bash
# Package is already included in the monorepo
pnpm install
```

### Basic Usage
```typescript
// Import testing utilities
import { setupTestDatabase, createTestUser } from '@boilerplate/testing'

// Set up test database
beforeEach(async () => {
  await setupTestDatabase()
})

// Create test data
const user = await createTestUser({
  email: 'test@example.com',
  name: 'Test User',
})
```

## 📁 Package Structure

```
packages/testing/
├── src/
│   ├── index.ts              # Main exports
│   ├── setup-tests.ts        # Test setup utilities
│   ├── factories/            # Test data factories
│   ├── mocks/               # Mock implementations
│   ├── utils/                # Testing utilities
│   │   ├── test-audit.ts    # Audit testing utilities
│   │   ├── test-auth.ts     # Authentication testing
│   │   ├── test-context.ts  # Context testing
│   │   ├── test-database.ts # Database testing
│   │   ├── test-performance.ts # Performance testing
│   │   ├── test-tenant.ts   # Multi-tenant testing
│   │   └── test-trpc.ts     # tRPC testing
│   └── helpers/             # Test helpers
└── package.json
```

## 🛠️ Test Setup

### Database Setup
```typescript
// src/setup-tests.ts
import { setupTestDatabase, teardownTestDatabase } from './utils/test-database'

beforeAll(async () => {
  await setupTestDatabase()
})

afterAll(async () => {
  await teardownTestDatabase()
})

beforeEach(async () => {
  await resetTestDatabase()
})
```

### tRPC Test Client
```typescript
// src/utils/test-trpc.ts
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client'
import { AppRouter } from '../../apps/server/src/lib/trpc'

export const createTestTRPCClient = () => {
  return createTRPCProxyClient<AppRouter>({
    links: [
      httpBatchLink({
        url: 'http://localhost:3000/trpc',
        headers: {
          'Authorization': 'Bearer test-token',
        },
      }),
    ],
  })
}
```

### Authentication Testing
```typescript
// src/utils/test-auth.ts
import { createTestUser, loginTestUser } from './test-auth'

describe('Authentication', () => {
  it('should authenticate user successfully', async () => {
    const user = await createTestUser({
      email: 'test@example.com',
      password: 'password123',
    })

    const { token } = await loginTestUser({
      email: 'test@example.com',
      password: 'password123',
    })

    expect(token).toBeDefined()
    expect(user.id).toBeDefined()
  })
})
```

## 🏭 Test Factories

### User Factory
```typescript
// src/factories/user.ts
import { faker } from '@faker-js/faker'
import { prisma } from '../lib/prisma'

export const createTestUser = async (overrides: Partial<User> = {}) => {
  const user = await prisma.user.create({
    data: {
      email: faker.internet.email(),
      name: faker.person.fullName(),
      password: faker.internet.password(),
      ...overrides,
    },
  })

  return user
}

export const createTestTenant = async (overrides: Partial<Tenant> = {}) => {
  const tenant = await prisma.tenant.create({
    data: {
      name: faker.company.name(),
      slug: faker.helpers.slugify(faker.company.name()),
      ...overrides,
    },
  })

  return tenant
}
```

### Organization Factory
```typescript
// src/factories/organization.ts
import { faker } from '@faker-js/faker'
import { prisma } from '../lib/prisma'

export const createTestOrganization = async (overrides: Partial<Organization> = {}) => {
  const organization = await prisma.organization.create({
    data: {
      name: faker.company.name(),
      slug: faker.helpers.slugify(faker.company.name()),
      plan: 'PRO',
      ...overrides,
    },
  })

  return organization
}
```

## 🔧 Testing Utilities

### Database Testing
```typescript
// src/utils/test-database.ts
import { PrismaClient } from '@prisma/client'

export const setupTestDatabase = async () => {
  // Create test database connection
  const testPrisma = new PrismaClient({
    datasources: {
      db: {
        url: process.env.TEST_DATABASE_URL,
      },
    },
  })

  // Run migrations
  await testPrisma.$migrate()

  return testPrisma
}

export const resetTestDatabase = async () => {
  // Reset all data while keeping schema
  await testPrisma.$transaction([
    testPrisma.user.deleteMany(),
    testPrisma.tenant.deleteMany(),
    testPrisma.organization.deleteMany(),
  ])
}
```

### Multi-Tenant Testing
```typescript
// src/utils/test-tenant.ts
import { createTestOrganization, createTestUser } from '../factories'

export const setupMultiTenantTest = async () => {
  // Create test organization
  const organization = await createTestOrganization({
    name: 'Test Organization',
    plan: 'ENTERPRISE',
  })

  // Create test user
  const user = await createTestUser({
    email: 'test@example.com',
    organizationId: organization.id,
  })

  return { organization, user }
}

export const testTenantIsolation = async () => {
  const { organization: org1 } = await setupMultiTenantTest()
  const { organization: org2 } = await setupMultiTenantTest()

  // Ensure data isolation
  const org1Users = await prisma.user.findMany({
    where: { organizationId: org1.id },
  })

  const org2Users = await prisma.user.findMany({
    where: { organizationId: org2.id },
  })

  expect(org1Users.length).toBe(1)
  expect(org2Users.length).toBe(1)
  expect(org1Users[0].organizationId).toBe(org1.id)
  expect(org2Users[0].organizationId).toBe(org2.id)
}
```

### Performance Testing
```typescript
// src/utils/test-performance.ts
import { performance } from 'perf_hooks'

export const measurePerformance = async (fn: () => Promise<void>) => {
  const start = performance.now()
  await fn()
  const end = performance.now()

  return end - start
}

export const expectPerformance = async (
  fn: () => Promise<void>,
  maxDuration: number
) => {
  const duration = await measurePerformance(fn)
  expect(duration).toBeLessThan(maxDuration)
}

export const loadTest = async (
  fn: () => Promise<void>,
  iterations: number = 100
) => {
  const durations: number[] = []

  for (let i = 0; i < iterations; i++) {
    const duration = await measurePerformance(fn)
    durations.push(duration)
  }

  const average = durations.reduce((a, b) => a + b, 0) / durations.length
  const max = Math.max(...durations)
  const min = Math.min(...durations)

  return { average, max, min, durations }
}
```

### Audit Testing
```typescript
// src/utils/test-audit.ts
import { prisma } from '../lib/prisma'

export const expectAuditLog = async (
  action: string,
  entityType: string,
  entityId: string,
  userId: string
) => {
  const auditLog = await prisma.auditLog.findFirst({
    where: {
      action,
      entityType,
      entityId,
      userId,
    },
    orderBy: {
      createdAt: 'desc',
    },
  })

  expect(auditLog).toBeDefined()
  expect(auditLog?.action).toBe(action)
  expect(auditLog?.entityType).toBe(entityType)
  expect(auditLog?.entityId).toBe(entityId)
  expect(auditLog?.userId).toBe(userId)
}

export const testAuditCompliance = async () => {
  // Test that all data modifications are audited
  const user = await createTestUser()

  // Update user
  await prisma.user.update({
    where: { id: user.id },
    data: { name: 'Updated Name' },
  })

  // Check audit log
  await expectAuditLog('UPDATE', 'USER', user.id, user.id)
}
```

## 🎭 Mock Implementations

### External Service Mocks
```typescript
// src/mocks/external-services.ts
export const mockEmailService = () => ({
  sendEmail: jest.fn().mockResolvedValue(true),
  sendTemplate: jest.fn().mockResolvedValue(true),
})

export const mockPaymentService = () => ({
  createSubscription: jest.fn().mockResolvedValue({ id: 'sub_123' }),
  cancelSubscription: jest.fn().mockResolvedValue(true),
  getSubscription: jest.fn().mockResolvedValue({
    id: 'sub_123',
    status: 'active',
  }),
})

export const mockAnalyticsService = () => ({
  trackEvent: jest.fn().mockResolvedValue(true),
  trackUser: jest.fn().mockResolvedValue(true),
})
```

### Database Mocks
```typescript
// src/mocks/database.ts
export const mockPrismaClient = () => ({
  user: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  tenant: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  $transaction: jest.fn((fn) => fn(mockPrismaClient())),
})
```

## 🧪 Test Examples

### Unit Test Example
```typescript
// src/utils/__tests__/user-service.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { createTestUser } from '../factories'
import { userService } from '../user-service'

describe('UserService', () => {
  let testUser: User

  beforeEach(async () => {
    testUser = await createTestUser({
      email: 'test@example.com',
      name: 'Test User',
    })
  })

  it('should create user successfully', async () => {
    const user = await userService.create({
      email: 'new@example.com',
      name: 'New User',
    })

    expect(user).toBeDefined()
    expect(user.email).toBe('new@example.com')
    expect(user.name).toBe('New User')
  })

  it('should get user by id', async () => {
    const user = await userService.getById(testUser.id)

    expect(user).toBeDefined()
    expect(user?.id).toBe(testUser.id)
    expect(user?.email).toBe(testUser.email)
  })
})
```

### Integration Test Example
```typescript
// src/routers/__tests__/user-router.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client'
import { AppRouter } from '../../server/src/lib/trpc'
import { setupTestDatabase, teardownTestDatabase } from '../utils/test-database'

describe('User Router Integration', () => {
  let trpc: ReturnType<typeof createTRPCProxyClient<AppRouter>>

  beforeAll(async () => {
    await setupTestDatabase()

    trpc = createTRPCProxyClient<AppRouter>({
      links: [httpBatchLink({ url: 'http://localhost:3000/trpc' })],
    })
  })

  afterAll(async () => {
    await teardownTestDatabase()
  })

  it('should create and retrieve user', async () => {
    const createdUser = await trpc.users.create.mutate({
      email: 'test@example.com',
      name: 'Test User',
    })

    const retrievedUser = await trpc.users.getById.query(createdUser.id)

    expect(retrievedUser).toBeDefined()
    expect(retrievedUser.id).toBe(createdUser.id)
    expect(retrievedUser.email).toBe('test@example.com')
  })
})
```

### Performance Test Example
```typescript
// src/performance/__tests__/api-performance.test.ts
import { describe, it, expect } from 'vitest'
import { loadTest, expectPerformance } from '../utils/test-performance'
import { apiClient } from '../utils/api-client'

describe('API Performance', () => {
  it('should handle user creation within performance limits', async () => {
    await expectPerformance(async () => {
      await apiClient.createUser({
        email: 'test@example.com',
        name: 'Test User',
      })
    }, 100) // Max 100ms
  })

  it('should handle concurrent user creation', async () => {
    const { average, max } = await loadTest(async () => {
      await apiClient.createUser({
        email: `test${Math.random()}@example.com`,
        name: 'Test User',
      })
    }, 50) // 50 concurrent requests

    expect(average).toBeLessThan(200) // Average < 200ms
    expect(max).toBeLessThan(500)     // Max < 500ms
  })
})
```

## 📊 Coverage Requirements

### Coverage Targets
```json
{
  "coverage": {
    "global": {
      "branches": 90,
      "functions": 90,
      "lines": 90,
      "statements": 90
    },
    "thresholds": {
      "src/utils/": {
        "branches": 95,
        "functions": 95,
        "lines": 95,
        "statements": 95
      },
      "src/routers/": {
        "branches": 85,
        "functions": 85,
        "lines": 85,
        "statements": 85
      }
    }
  }
}
```

### Coverage Reporting
```bash
# Generate coverage report
pnpm test:coverage

# View coverage report
open coverage/index.html

# Fail build if coverage is below threshold
pnpm test:coverage --fail-under-threshold
```

## 🔧 Configuration

### Vitest Configuration
```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./src/setup-tests.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'dist/',
        '**/*.d.ts',
        '**/*.config.{ts,js}',
      ],
    },
  },
})
```

### Test Environment Variables
```bash
# .env.test
TEST_DATABASE_URL=postgresql://test:test@localhost:5432/boilerplate_test
TEST_REDIS_URL=redis://localhost:6379/1
TEST_SECRET_KEY=test-secret-key-for-testing
```

## 🤝 Contributing

### Testing Guidelines
1. **Write tests first** (TDD approach)
2. **Test edge cases** and error scenarios
3. **Use descriptive test names** that explain the behavior
4. **Keep tests isolated** and independent
5. **Mock external dependencies** appropriately
6. **Test performance** for critical paths
7. **Update tests** when changing code

### Best Practices
- **Arrange-Act-Assert** pattern for test structure
- **Given-When-Then** for BDD-style tests
- **One assertion per test** for focused tests
- **Descriptive error messages** for test failures
- **Test data factories** for consistent test data

## 📞 Support & Documentation

### Getting Help
- **Testing Documentation**: See Vitest and React Testing Library docs
- **Database Testing**: See Prisma testing documentation
- **API Testing**: See tRPC testing documentation
- **Performance Testing**: See performance testing best practices

### Resources
- [Vitest Documentation](https://vitest.dev)
- [React Testing Library](https://testing-library.com/docs/react-testing-library/intro)
- [Prisma Testing](https://www.prisma.io/docs/orm/prisma-client/testing)
- [tRPC Testing](https://trpc.io/docs/testing)

---

**Built for enterprise-grade testing**

*Last updated: $(date)*
*Version: 1.0.0*
*Environment: Testing-ready*