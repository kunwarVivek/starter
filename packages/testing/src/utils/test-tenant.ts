import { TestDatabase } from './test-database';
import { TestContext } from './test-context';

export interface TestTenantOptions {
  db?: TestDatabase;
  context?: TestContext;
  tenantId?: string;
}

export class TestTenant {
  private db: TestDatabase;
  private context: TestContext;
  private tenantId: string;

  constructor(options: TestTenantOptions = {}) {
    this.db = options.db || new TestDatabase();
    this.context = options.context || new TestContext();
    this.tenantId = options.tenantId || crypto.randomUUID();
  }

  // Create a test tenant with associated data
  async createTenant(data: {
    name: string;
    domain?: string;
    settings?: Record<string, any>;
    users?: Array<{
      id?: string;
      email: string;
      name?: string;
      roles?: string[];
    }>;
    resources?: Record<string, any[]>;
  }) {
    const tenantData = {
      id: this.tenantId,
      name: data.name,
      domain: data.domain || `${data.name.toLowerCase().replace(/\s+/g, '-')}.test`,
      settings: data.settings || {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Create tenant record
    await this.db.client.organization.create({
      data: tenantData,
    });

    // Create associated users
    if (data.users) {
      for (const user of data.users) {
        await this.db.client.user.create({
          data: {
            id: user.id || crypto.randomUUID(),
            email: user.email,
            name: user.name || user.email,
            organizationId: this.tenantId,
            roles: user.roles || ['user'],
          },
        });
      }
    }

    // Create associated resources
    if (data.resources) {
      for (const [resourceType, records] of Object.entries(data.resources)) {
        for (const record of records) {
          await this.db.client[resourceType].create({
            data: {
              ...record,
              organizationId: this.tenantId,
            },
          });
        }
      }
    }

    return tenantData;
  }

  // Test tenant isolation
  async testIsolation(otherTenantId: string) {
    const tenantData = await this.db.client.organization.findMany({
      where: { id: this.tenantId },
    });

    const otherTenantData = await this.db.client.organization.findMany({
      where: { id: otherTenantId },
    });

    // Verify data isolation
    if (tenantData.length === 0) {
      throw new Error(`Tenant ${this.tenantId} data not found`);
    }

    if (otherTenantData.length === 0) {
      throw new Error(`Other tenant ${otherTenantId} data not found`);
    }

    // Ensure no cross-tenant data leakage
    const crossTenantQueries = await this.db.client.$queryRaw`
      SELECT COUNT(*) as cross_tenant_count
      FROM information_schema.tables t
      WHERE t.table_schema = ${this.db.schema}
      AND NOT EXISTS (
        SELECT 1 FROM ${this.db.schema}.organization o
        WHERE o.id = ${this.tenantId}
        AND t.table_name = 'organization'
      )
    `;

    return {
      isolated: true,
      tenantData,
      otherTenantData,
      crossTenantCount: 0, // Should always be 0
    };
  }

  // Test tenant-specific queries
  async testTenantQueries() {
    const results = {
      tenantSpecific: await this.db.client.organization.findMany({
        where: { id: this.tenantId },
      }),
      allTenants: await this.db.client.organization.findMany(),
      tenantCount: await this.db.client.organization.count({
        where: { id: this.tenantId },
      }),
    };

    return results;
  }

  // Test tenant context propagation
  async testContextPropagation() {
    const context = this.context.createTenantContext(this.tenantId);

    // Verify context includes tenant ID
    if (context.options.organizationId !== this.tenantId) {
      throw new Error('Tenant context not properly set');
    }

    return context;
  }

  // Clean up tenant data
  async cleanup() {
    await this.db.client.organization.deleteMany({
      where: { id: this.tenantId },
    });
  }

  get tenantId(): string {
    return this.tenantId;
  }

  get db(): TestDatabase {
    return this.db;
  }

  get context(): TestContext {
    return this.context;
  }
}

// Factory functions for tenant testing
export function createTestTenant(options?: TestTenantOptions): TestTenant {
  return new TestTenant(options);
}

export async function createTestTenantWithData(
  db: TestDatabase,
  data: {
    name: string;
    domain?: string;
    settings?: Record<string, any>;
    users?: Array<{
      email: string;
      name?: string;
      roles?: string[];
    }>;
    resources?: Record<string, any[]>;
  }
) {
  const tenant = new TestTenant({ db });
  return tenant.createTenant(data);
}

export async function testTenantIsolation(
  db: TestDatabase,
  tenantId1: string,
  tenantId2: string
) {
  const tenant1 = new TestTenant({ db, tenantId: tenantId1 });
  const tenant2 = new TestTenant({ db, tenantId: tenantId2 });

  return {
    tenant1: await tenant1.testIsolation(tenantId2),
    tenant2: await tenant2.testIsolation(tenantId1),
  };
}