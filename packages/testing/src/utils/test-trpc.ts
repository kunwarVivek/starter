import { initTRPC } from '@trpc/server';
import { CreateTRPCContextOptions } from '@trpc/server';
import { TestContext } from './test-context';

export interface TestTRPCOptions {
  context?: TestContext;
  router?: any;
}

export class TestTRPC {
  private t: ReturnType<typeof initTRPC.create>;
  private context: TestContext;
  private router: any;

  constructor(options: TestTRPCOptions = {}) {
    this.t = initTRPC.create();
    this.context = options.context || new TestContext();
    this.router = options.router;
  }

  // Create a test caller for a tRPC router
  createCaller() {
    if (!this.router) {
      throw new Error('Router not provided. Use withRouter() to set the router.');
    }

    const createContext = async (opts: CreateTRPCContextOptions) => {
      return this.context.createTRPCContext();
    };

    return this.router.createCaller(createContext);
  }

  // Set the router for testing
  withRouter(router: any): TestTRPC {
    return new TestTRPC({
      ...this,
      router,
    });
  }

  // Set the context for testing
  withContext(context: TestContext): TestTRPC {
    return new TestTRPC({
      ...this,
      context,
    });
  }

  // Test a tRPC procedure
  async testProcedure(
    procedureName: string,
    input?: any,
    contextOptions?: Partial<TestContextOptions>
  ) {
    const caller = this.createCaller();
    const context = contextOptions
      ? this.context.withOptions(contextOptions)
      : this.context;

    try {
      const result = await caller[procedureName](input);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error };
    }
  }

  // Test multiple procedures in sequence
  async testProcedures(
    procedures: Array<{
      name: string;
      input?: any;
      context?: Partial<TestContextOptions>;
    }>
  ) {
    const results = [];

    for (const procedure of procedures) {
      const result = await this.testProcedure(
        procedure.name,
        procedure.input,
        procedure.context
      );
      results.push({
        name: procedure.name,
        ...result,
      });
    }

    return results;
  }

  // Test error scenarios
  async testErrorScenario(
    procedureName: string,
    input: any,
    expectedError: string | RegExp,
    contextOptions?: Partial<TestContextOptions>
  ) {
    const result = await this.testProcedure(procedureName, input, contextOptions);

    if (result.success) {
      throw new Error(`Expected procedure ${procedureName} to throw an error, but it succeeded`);
    }

    const errorMessage = result.error instanceof Error ? result.error.message : String(result.error);

    if (expectedError instanceof RegExp) {
      if (!expectedError.test(errorMessage)) {
        throw new Error(
          `Expected error message to match ${expectedError}, but got: ${errorMessage}`
        );
      }
    } else {
      if (!errorMessage.includes(expectedError)) {
        throw new Error(
          `Expected error message to include "${expectedError}", but got: ${errorMessage}`
        );
      }
    }

    return true;
  }

  // Test authorization scenarios
  async testAuthorization(
    procedureName: string,
    input: any,
    requiredPermissions: string[]
  ) {
    const results = {
      admin: await this.testProcedure(procedureName, input, { roles: ['admin'] }),
      user: await this.testProcedure(procedureName, input, { roles: ['user'] }),
      guest: await this.testProcedure(procedureName, input, { roles: ['guest'] }),
    };

    // Admin should always succeed
    if (!results.admin.success) {
      throw new Error(`Admin access failed for procedure ${procedureName}`);
    }

    // Check if user access is properly restricted
    if (requiredPermissions.includes('admin') && results.user.success) {
      throw new Error(`User should not have access to admin-only procedure ${procedureName}`);
    }

    // Check if guest access is properly restricted
    if (requiredPermissions.length > 0 && results.guest.success) {
      throw new Error(`Guest should not have access to protected procedure ${procedureName}`);
    }

    return results;
  }

  get context(): TestContext {
    return this.context;
  }

  get router(): any {
    return this.router;
  }
}

// Factory functions for tRPC testing
export function createTestTRPC(options?: TestTRPCOptions): TestTRPC {
  return new TestTRPC(options);
}

export function testTRPCProcedure(
  router: any,
  procedureName: string,
  input?: any,
  context?: TestContext
) {
  const testTRPC = new TestTRPC({ router, context });
  return testTRPC.testProcedure(procedureName, input);
}

export function testTRPCError(
  router: any,
  procedureName: string,
  input: any,
  expectedError: string | RegExp,
  context?: TestContext
) {
  const testTRPC = new TestTRPC({ router, context });
  return testTRPC.testErrorScenario(procedureName, input, expectedError);
}

export function testTRPCAuthorization(
  router: any,
  procedureName: string,
  input: any,
  requiredPermissions: string[]
) {
  const testTRPC = new TestTRPC({ router });
  return testTRPC.testAuthorization(procedureName, input, requiredPermissions);
}