import { CreateTRPCContextOptions } from '@trpc/server';
import { betterAuth } from 'better-auth';

export interface TestContextOptions {
  userId?: string;
  organizationId?: string;
  sessionId?: string;
  roles?: string[];
  permissions?: string[];
  headers?: Record<string, string>;
}

export class TestContext {
  private options: TestContextOptions;

  constructor(options: TestContextOptions = {}) {
    this.options = options;
  }

  // Create a mock tRPC context for testing
  createTRPCContext(): CreateTRPCContextOptions {
    const headers = new Headers({
      'content-type': 'application/json',
      ...this.options.headers,
    });

    if (this.options.sessionId) {
      headers.set('authorization', `Bearer ${this.options.sessionId}`);
    }

    return {
      req: {
        headers,
        method: 'POST',
        query: {},
        body: null,
      } as any,
      res: {
        setHeader: () => {},
        end: () => {},
        writeHead: () => {},
      } as any,
    };
  }

  // Create a mock auth context
  createAuthContext() {
    return {
      userId: this.options.userId,
      organizationId: this.options.organizationId,
      sessionId: this.options.sessionId,
      roles: this.options.roles || [],
      permissions: this.options.permissions || [],
    };
  }

  // Create a tenant context for multi-tenant testing
  createTenantContext(tenantId: string) {
    return new TestContext({
      ...this.options,
      organizationId: tenantId,
    });
  }

  // Create an admin context
  createAdminContext() {
    return new TestContext({
      ...this.options,
      roles: ['admin', 'user'],
      permissions: ['read', 'write', 'delete', 'admin'],
    });
  }

  // Create a user context
  createUserContext() {
    return new TestContext({
      ...this.options,
      roles: ['user'],
      permissions: ['read', 'write'],
    });
  }

  // Create a guest context
  createGuestContext() {
    return new TestContext({
      ...this.options,
      roles: ['guest'],
      permissions: ['read'],
    });
  }

  // Update context options
  withOptions(options: Partial<TestContextOptions>): TestContext {
    return new TestContext({
      ...this.options,
      ...options,
    });
  }

  get options(): TestContextOptions {
    return this.options;
  }
}

// Factory functions for common test contexts
export function createTestContext(options?: TestContextOptions): TestContext {
  return new TestContext(options);
}

export function createTenantContext(tenantId: string, options?: TestContextOptions): TestContext {
  return new TestContext({
    ...options,
    organizationId: tenantId,
  });
}

export function createAdminContext(options?: TestContextOptions): TestContext {
  return new TestContext({
    ...options,
    roles: ['admin', 'user'],
    permissions: ['read', 'write', 'delete', 'admin'],
  });
}

export function createUserContext(options?: TestContextOptions): TestContext {
  return new TestContext({
    ...options,
    roles: ['user'],
    permissions: ['read', 'write'],
  });
}

export function createGuestContext(options?: TestContextOptions): TestContext {
  return new TestContext({
    ...options,
    roles: ['guest'],
    permissions: ['read'],
  });
}