import { betterAuth } from 'better-auth';
import { TestContext } from './test-context';

export interface TestAuthOptions {
  context?: TestContext;
  authConfig?: any;
}

export class TestAuth {
  private context: TestContext;
  private auth: ReturnType<typeof betterAuth>;

  constructor(options: TestAuthOptions = {}) {
    this.context = options.context || new TestContext();
    this.auth = betterAuth(options.authConfig || {});
  }

  // Create a test session
  async createSession(userData: {
    id: string;
    email: string;
    name?: string;
    roles?: string[];
  }) {
    const session = await this.auth.api.createSession({
      userId: userData.id,
      attributes: {
        email: userData.email,
        name: userData.name || userData.email,
        roles: userData.roles || ['user'],
      },
    });

    return session;
  }

  // Create a test user
  async createUser(userData: {
    id?: string;
    email: string;
    name?: string;
    roles?: string[];
    organizationId?: string;
  }) {
    const userId = userData.id || crypto.randomUUID();

    const user = await this.auth.api.createUser({
      userId,
      email: userData.email,
      name: userData.name || userData.email,
      emailVerified: true,
      attributes: {
        roles: userData.roles || ['user'],
        organizationId: userData.organizationId,
      },
    });

    return user;
  }

  // Test authentication flow
  async testLogin(email: string, password: string) {
    try {
      const result = await this.auth.api.signInEmail({
        email,
        password,
      });
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error };
    }
  }

  // Test authorization
  async testAuthorization(
    sessionId: string,
    requiredPermissions: string[]
  ) {
    try {
      const session = await this.auth.api.getSession({ sessionId });

      if (!session) {
        return { authorized: false, reason: 'No session found' };
      }

      const userRoles = session.user.attributes?.roles || [];
      const userPermissions = this.getPermissionsFromRoles(userRoles);

      const hasPermission = requiredPermissions.every(permission =>
        userPermissions.includes(permission)
      );

      return {
        authorized: hasPermission,
        user: session.user,
        roles: userRoles,
        permissions: userPermissions,
        missingPermissions: requiredPermissions.filter(p => !userPermissions.includes(p)),
      };
    } catch (error) {
      return { authorized: false, reason: error };
    }
  }

  // Get permissions from roles
  private getPermissionsFromRoles(roles: string[]): string[] {
    const rolePermissions: Record<string, string[]> = {
      guest: ['read'],
      user: ['read', 'write'],
      admin: ['read', 'write', 'delete', 'admin'],
      superadmin: ['read', 'write', 'delete', 'admin', 'superadmin'],
    };

    const permissions = new Set<string>();

    for (const role of roles) {
      const rolePerms = rolePermissions[role] || [];
      for (const perm of rolePerms) {
        permissions.add(perm);
      }
    }

    return Array.from(permissions);
  }

  // Test password validation
  async testPasswordValidation(password: string, rules?: {
    minLength?: number;
    requireUppercase?: boolean;
    requireLowercase?: boolean;
    requireNumbers?: boolean;
    requireSpecialChars?: boolean;
  }) {
    const defaultRules = {
      minLength: 8,
      requireUppercase: true,
      requireLowercase: true,
      requireNumbers: true,
      requireSpecialChars: true,
      ...rules,
    };

    const errors: string[] = [];

    if (password.length < defaultRules.minLength) {
      errors.push(`Password must be at least ${defaultRules.minLength} characters long`);
    }

    if (defaultRules.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }

    if (defaultRules.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }

    if (defaultRules.requireNumbers && !/\d/.test(password)) {
      errors.push('Password must contain at least one number');
    }

    if (defaultRules.requireSpecialChars && !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  // Test session management
  async testSessionManagement(sessionId: string) {
    const session = await this.auth.api.getSession({ sessionId });

    if (!session) {
      return { valid: false, reason: 'Session not found' };
    }

    const now = new Date();
    const expiresAt = new Date(session.session.expiresAt);

    return {
      valid: expiresAt > now,
      session,
      expiresAt,
      timeUntilExpiry: expiresAt.getTime() - now.getTime(),
    };
  }

  get context(): TestContext {
    return this.context;
  }
}

// Factory functions for auth testing
export function createTestAuth(options?: TestAuthOptions): TestAuth {
  return new TestAuth(options);
}

export async function createTestUser(
  auth: TestAuth,
  userData: {
    email: string;
    name?: string;
    roles?: string[];
    organizationId?: string;
  }
) {
  return auth.createUser(userData);
}

export async function createTestSession(
  auth: TestAuth,
  userData: {
    id: string;
    email: string;
    name?: string;
    roles?: string[];
  }
) {
  return auth.createSession(userData);
}