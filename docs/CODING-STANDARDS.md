# Coding Standards and Best Practices

## Overview

This document outlines the coding standards, best practices, and architectural patterns for the B2B Enterprise SaaS platform. These standards ensure code quality, maintainability, security, and compliance with SOC2 Type II requirements while supporting 10,000+ concurrent tenants.

## Table of Contents

- [Language and Framework Standards](#language-and-framework-standards)
- [Code Organization](#code-organization)
- [TypeScript Standards](#typescript-standards)
- [Multi-Tenant Architecture Patterns](#multi-tenant-architecture-patterns)
- [Security and Compliance](#security-and-compliance)
- [Performance Optimization](#performance-optimization)
- [Error Handling](#error-handling)
- [Testing Standards](#testing-standards)
- [Documentation Standards](#documentation-standards)

## Language and Framework Standards

### Technology Stack Requirements

#### Backend (Node.js/TypeScript)
- **Runtime**: Node.js 18+ (LTS)
- **Language**: TypeScript with strict mode enabled
- **Framework**: tRPC for type-safe APIs
- **ORM**: Prisma with PostgreSQL
- **Authentication**: Better Auth
- **Validation**: Zod for schema validation

#### Frontend (React/TypeScript)
- **Framework**: React 18+ with hooks
- **Routing**: TanStack Router (file-based routing)
- **Styling**: Tailwind CSS with custom design system
- **State Management**: Zustand for client state
- **Forms**: React Hook Form with Zod validation

#### Development Tools
- **Linting/Formatting**: Biome (replaces ESLint/Prettier)
- **Build System**: Turbo for monorepo management
- **Package Manager**: pnpm for workspace management
- **Testing**: Vitest with React Testing Library

### Project Structure

```
apps/
├── server/                 # Backend API server
│   ├── src/
│   │   ├── routers/       # tRPC routers
│   │   ├── lib/           # Business logic and utilities
│   │   └── index.ts       # Server entry point
├── web/                   # Frontend web application
│   ├── src/
│   │   ├── routes/        # TanStack Router routes
│   │   ├── components/    # Reusable components
│   │   └── lib/           # Utilities and configurations
└── native/                # Mobile application (React Native)

packages/
└── testing/              # Shared testing utilities

docs/                     # Documentation
scripts/                  # Build and deployment scripts
```

## TypeScript Standards

### Strict Mode Configuration

TypeScript strict mode must be enabled with the following configuration:

```typescript
// tsconfig.json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "strictFunctionTypes": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true
  }
}
```

### Type Safety Requirements

#### 1. Explicit Any Types
```typescript
// ❌ Avoid
const processData = (data: any) => { ... }

// ✅ Correct
const processData = (data: UserData): ProcessedData => { ... }
```

#### 2. Null and Undefined Handling
```typescript
// ✅ Correct - Explicit null checks
const getUser = (id: string): User | null => {
  const user = users.find(u => u.id === id);
  return user ?? null;
};

// ✅ Correct - Non-null assertion with justification
const processUser = (user: User | null): void => {
  if (!user) return;
  // user is now User (not User | null)
  const email = user.email!; // Non-null assertion justified by check above
};
```

#### 3. Union Types vs Optional Properties
```typescript
// ✅ Prefer union types for better type safety
type UserStatus = 'active' | 'inactive' | 'suspended';

// ❌ Avoid optional properties when possible
type User = {
  status?: 'active' | 'inactive' | 'suspended';
};
```

### Interface vs Type Aliases

#### Use Interfaces for Object Types
```typescript
// ✅ Correct - Use interfaces for object shapes
interface User {
  id: string;
  email: string;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}

// ✅ Correct - Use type aliases for unions and complex types
type UserStatus = 'active' | 'inactive' | 'suspended';
type UserWithPermissions = User & { permissions: Permission[] };
```

#### Generic Constraints
```typescript
// ✅ Correct - Proper generic constraints
interface Repository<T extends { id: string }> {
  findById(id: string): Promise<T | null>;
  findMany(criteria: Partial<T>): Promise<T[]>;
  create(data: Omit<T, 'id'>): Promise<T>;
  update(id: string, data: Partial<T>): Promise<T>;
  delete(id: string): Promise<void>;
}
```

## Multi-Tenant Architecture Patterns

### Tenant Context Management

#### 1. Tenant Context Interface
```typescript
interface TenantContext {
  tenantId: string;
  organizationId: string;
  userId: string;
  permissions: Permission[];
  features: FeatureFlags[];
}
```

#### 2. Context Provider Pattern
```typescript
// ✅ Correct - Context provider for tenant isolation
class TenantContextProvider {
  private static context: TenantContext | null = null;

  static setContext(context: TenantContext): void {
    this.context = context;
  }

  static getContext(): TenantContext {
    if (!this.context) {
      throw new Error('Tenant context not set');
    }
    return this.context;
  }

  static getTenantId(): string {
    return this.getContext().tenantId;
  }
}
```

### Database Query Patterns

#### 1. Tenant-Filtered Queries
```typescript
// ✅ Correct - Always include tenant filter
const getUsers = async (tenantId: string): Promise<User[]> => {
  return await prisma.user.findMany({
    where: { organizationId: tenantId },
    include: { profile: true }
  });
};

// ✅ Correct - Complex tenant queries
const getUserWithPermissions = async (
  userId: string,
  tenantId: string
): Promise<UserWithPermissions | null> => {
  return await prisma.user.findFirst({
    where: {
      id: userId,
      organizationId: tenantId
    },
    include: {
      permissions: {
        where: { organizationId: tenantId }
      },
      role: {
        include: {
          permissions: {
            where: { organizationId: tenantId }
          }
        }
      }
    }
  });
};
```

#### 2. Cross-Tenant Validation
```typescript
// ✅ Correct - Prevent cross-tenant access
const validateTenantAccess = async (
  resourceId: string,
  tenantId: string,
  resourceType: 'user' | 'organization' | 'project'
): Promise<boolean> => {
  const resource = await getResourceById(resourceId, resourceType);

  if (!resource) return false;

  // Ensure resource belongs to the requesting tenant
  return resource.organizationId === tenantId;
};
```

### Service Layer Patterns

#### 1. Base Service Class
```typescript
abstract class BaseTenantService {
  protected tenantId: string;

  constructor(tenantId: string) {
    this.tenantId = tenantId;
  }

  protected async executeQuery<T>(
    query: () => Promise<T>
  ): Promise<T> {
    try {
      return await query();
    } catch (error) {
      await this.logError(error);
      throw error;
    }
  }

  private async logError(error: any): Promise<void> {
    await auditService.log({
      action: 'SERVICE_ERROR',
      entityType: 'SYSTEM',
      organizationId: this.tenantId,
      metadata: { error: error.message, service: this.constructor.name }
    });
  }
}
```

#### 2. Specific Service Implementation
```typescript
class UserService extends BaseTenantService {
  async getUsers(): Promise<User[]> {
    return this.executeQuery(async () => {
      return await prisma.user.findMany({
        where: { organizationId: this.tenantId }
      });
    });
  }

  async createUser(data: CreateUserData): Promise<User> {
    return this.executeQuery(async () => {
      const user = await prisma.user.create({
        data: {
          ...data,
          organizationId: this.tenantId
        }
      });

      // Audit log the creation
      await auditService.log({
        action: 'USER_CREATED',
        entityType: 'USER',
        entityId: user.id,
        organizationId: this.tenantId,
        metadata: { email: user.email }
      });

      return user;
    });
  }
}
```

## Security and Compliance

### SOC2 Type II Compliance

#### 1. Audit Logging Requirements

All data modifications must include comprehensive audit logging:

```typescript
// ✅ Correct - Complete audit logging
const updateUser = async (
  userId: string,
  updates: Partial<User>,
  context: TenantContext
): Promise<User> => {
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      organizationId: context.tenantId
    }
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  // Log before changes
  await auditService.log({
    action: 'USER_UPDATED',
    entityType: 'USER',
    entityId: userId,
    organizationId: context.tenantId,
    userId: context.userId,
    metadata: {
      before: user,
      after: { ...user, ...updates }
    },
    complianceFlags: ['SOC2', 'GDPR'],
    riskScore: 'MEDIUM'
  });

  // Perform update
  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: updates
  });

  return updatedUser;
};
```

#### 2. Compliance Flags and Risk Scoring

```typescript
type ComplianceFlag = 'SOC2' | 'GDPR' | 'HIPAA' | 'PCI';
type RiskScore = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

interface AuditEvent {
  action: string;
  entityType: string;
  entityId: string;
  organizationId: string;
  userId: string;
  metadata: Record<string, any>;
  complianceFlags: ComplianceFlag[];
  riskScore: RiskScore;
  timestamp: Date;
  ipAddress?: string;
  userAgent?: string;
}
```

### Input Validation and Sanitization

#### 1. Schema Validation with Zod
```typescript
import { z } from 'zod';

// ✅ Correct - Comprehensive input validation
const CreateUserSchema = z.object({
  email: z.string().email('Invalid email format'),
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  role: z.enum(['admin', 'user', 'viewer']),
  organizationId: z.string().uuid('Invalid organization ID')
});

export const createUser = async (data: unknown): Promise<User> => {
  const validatedData = CreateUserSchema.parse(data);

  // Additional business logic validation
  const existingUser = await prisma.user.findFirst({
    where: {
      email: validatedData.email,
      organizationId: validatedData.organizationId
    }
  });

  if (existingUser) {
    throw new ValidationError('User with this email already exists');
  }

  return await prisma.user.create({
    data: validatedData
  });
};
```

#### 2. SQL Injection Prevention
```typescript
// ✅ Correct - Parameterized queries only
const getUsersByRole = async (
  tenantId: string,
  role: string
): Promise<User[]> => {
  return await prisma.user.findMany({
    where: {
      organizationId: tenantId,
      role: role as UserRole // Type-safe enum
    }
  });
};

// ❌ Never use raw SQL with string interpolation
// const users = await prisma.$queryRaw`SELECT * FROM users WHERE role = '${role}'`;
```

## Performance Optimization

### Database Optimization

#### 1. Query Optimization
```typescript
// ✅ Correct - Optimized query with proper indexing
const getActiveUsersWithProfiles = async (tenantId: string): Promise<User[]> => {
  return await prisma.user.findMany({
    where: {
      organizationId: tenantId,
      status: 'ACTIVE'
    },
    include: {
      profile: true,
      _count: {
        select: { sessions: true }
      }
    },
    orderBy: { lastLoginAt: 'desc' },
    take: 100 // Pagination support
  });
};
```

#### 2. Connection Pooling
```typescript
// ✅ Correct - Proper connection pool configuration
const prismaConfig = {
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
  generator: {
    client: {
      engineType: "binary",
    },
  },
};

// PgBouncer configuration for production
const pgbouncerConfig = {
  pool_mode: 'transaction',
  max_client_conn: 2000,
  default_pool_size: 50,
  min_pool_size: 10,
  reserve_pool_size: 10,
  reserve_pool_timeout: 5,
  max_db_connections: 200,
  server_idle_timeout: 600,
  server_lifetime: 3600,
  server_connect_timeout: 15,
  server_login_retry: 3
};
```

### Caching Strategies

#### 1. Multi-Level Caching
```typescript
// ✅ Correct - Multi-level caching implementation
class CacheManager {
  private memoryCache = new Map<string, any>();
  private redisClient: Redis;

  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    ttl: number = 3600
  ): Promise<T> {
    // Level 1: Memory cache
    if (this.memoryCache.has(key)) {
      return this.memoryCache.get(key);
    }

    // Level 2: Redis cache
    const cached = await this.redisClient.get(key);
    if (cached) {
      const parsed = JSON.parse(cached);
      this.memoryCache.set(key, parsed);
      return parsed;
    }

    // Level 3: Database/source
    const value = await factory();

    // Set in both caches
    this.memoryCache.set(key, value);
    await this.redisClient.setex(key, ttl, JSON.stringify(value));

    return value;
  }
}
```

#### 2. Tenant-Specific Caching
```typescript
// ✅ Correct - Tenant-isolated caching
const getTenantConfiguration = async (tenantId: string): Promise<TenantConfig> => {
  const cacheKey = `tenant:config:${tenantId}`;

  return await cacheManager.getOrSet(cacheKey, async () => {
    return await prisma.tenantConfiguration.findFirst({
      where: { organizationId: tenantId }
    });
  }, 1800); // 30-minute TTL for tenant config
};
```

### API Performance

#### 1. Response Time Optimization
```typescript
// ✅ Correct - Optimized API response
const getDashboardData = async (tenantId: string): Promise<DashboardData> => {
  // Parallel data fetching for better performance
  const [users, projects, analytics] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: tenantId },
      select: { id: true, status: true }
    }),
    prisma.project.findMany({
      where: { organizationId: tenantId },
      select: { id: true, status: true, updatedAt: true }
    }),
    getCachedAnalytics(tenantId)
  ]);

  return {
    userCount: users.length,
    activeUsers: users.filter(u => u.status === 'ACTIVE').length,
    projectCount: projects.length,
    recentActivity: projects.filter(p =>
      p.updatedAt > new Date(Date.now() - 24 * 60 * 60 * 1000)
    ).length,
    analytics
  };
};
```

## Error Handling

### Structured Error Handling

#### 1. Custom Error Classes
```typescript
// ✅ Correct - Structured error hierarchy
export class BaseError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public isOperational: boolean = true
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends BaseError {
  constructor(message: string, public field?: string) {
    super(message, 'VALIDATION_ERROR', 400);
  }
}

export class NotFoundError extends BaseError {
  constructor(resource: string) {
    super(`${resource} not found`, 'NOT_FOUND', 404);
  }
}

export class TenantAccessError extends BaseError {
  constructor() {
    super('Access denied for this tenant', 'TENANT_ACCESS_DENIED', 403);
  }
}
```

#### 2. Error Handling Middleware
```typescript
// ✅ Correct - Comprehensive error handling
export const errorHandler = async (
  error: Error,
  context: TenantContext
): Promise<void> => {
  // Log structured error
  await auditService.log({
    action: 'ERROR_OCCURRED',
    entityType: 'SYSTEM',
    organizationId: context.tenantId,
    userId: context.userId,
    metadata: {
      error: error.message,
      stack: error.stack,
      type: error.constructor.name
    },
    complianceFlags: ['SOC2'],
    riskScore: 'HIGH'
  });

  // Determine if error should be exposed to client
  if (error instanceof BaseError && error.isOperational) {
    // Safe to expose to client
    throw error;
  } else {
    // Internal server error - don't expose details
    throw new BaseError('An unexpected error occurred', 'INTERNAL_ERROR', 500);
  }
};
```

## Testing Standards

### Test Organization

#### 1. Test File Structure
```
apps/server/src/
├── __tests__/
│   ├── unit/              # Unit tests
│   ├── integration/       # Integration tests
│   ├── e2e/              # End-to-end tests
│   └── fixtures/         # Test data fixtures
├── lib/
│   └── __tests__/        # Tests for lib functions
└── routers/
    └── __tests__/        # Tests for API routers
```

#### 2. Test Naming Convention
```typescript
// ✅ Correct - Descriptive test names
describe('UserService', () => {
  describe('getUsers', () => {
    it('should return users for valid tenant', async () => {
      // Test implementation
    });

    it('should throw error for invalid tenant', async () => {
      // Test implementation
    });

    it('should filter users by status when specified', async () => {
      // Test implementation
    });
  });
});
```

### Test Coverage Requirements

#### 1. Coverage Thresholds
```typescript
// vitest.config.ts
export default {
  test: {
    coverage: {
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'dist/', '__tests__/'],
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

#### 2. Critical Path Coverage
```typescript
// ✅ Correct - 100% coverage for critical paths
describe('Authentication', () => {
  it('should authenticate valid credentials', async () => {
    // Test valid login
  });

  it('should reject invalid credentials', async () => {
    // Test invalid login
  });

  it('should handle rate limiting', async () => {
    // Test rate limiting
  });
});
```

## Documentation Standards

### Code Documentation

#### 1. Function Documentation
```typescript
/**
 * Creates a new user in the specified tenant
 *
 * @param data - User creation data
 * @param context - Tenant context for audit logging
 * @returns Promise resolving to created user
 * @throws {ValidationError} When user data is invalid
 * @throws {TenantAccessError} When tenant access is denied
 *
 * @example
 * ```typescript
 * const user = await createUser({
 *   email: 'user@example.com',
 *   firstName: 'John',
 *   lastName: 'Doe'
 * }, tenantContext);
 * ```
 */
const createUser = async (
  data: CreateUserData,
  context: TenantContext
): Promise<User> => {
  // Implementation
};
```

#### 2. Class Documentation
```typescript
/**
 * Service class for managing users within a tenant
 *
 * Handles user CRUD operations with proper tenant isolation
 * and comprehensive audit logging for SOC2 compliance.
 *
 * @example
 * ```typescript
 * const userService = new UserService(tenantId);
 * const users = await userService.getUsers();
 * ```
 */
class UserService extends BaseTenantService {
  // Implementation
}
```

### API Documentation

#### 1. tRPC Router Documentation
```typescript
/**
 * User management router with tenant isolation
 *
 * All operations are automatically scoped to the requesting tenant
 * and include comprehensive audit logging.
 */
export const userRouter = createTRPCRouter({
  getUsers: publicProcedure
    .input(z.object({ limit: z.number().optional() }))
    .query(async ({ ctx, input }) => {
      // Implementation
    }),

  createUser: protectedProcedure
    .input(CreateUserSchema)
    .mutation(async ({ ctx, input }) => {
      // Implementation
    })
});
```

---

These coding standards ensure our platform maintains high quality, security, and performance while supporting the complex requirements of a multi-tenant B2B SaaS platform. All code must adhere to these standards to ensure consistency and maintainability.