import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import { randomUUID } from 'crypto';

export interface TestDatabaseConfig {
  databaseUrl?: string;
  schema?: string;
  enableLogging?: boolean;
}

export class TestDatabase {
  private prisma: PrismaClient;
  private testSchema: string;
  private originalUrl: string;

  constructor(config: TestDatabaseConfig = {}) {
    this.testSchema = config.schema || `test_${randomUUID().replace(/-/g, '_')}`;
    this.originalUrl = process.env.DATABASE_URL || '';

    // Create a test database URL with a unique schema
    const url = new URL(this.originalUrl);
    url.searchParams.set('schema', this.testSchema);
    const testDatabaseUrl = url.toString();

    this.prisma = new PrismaClient({
      datasources: {
        db: {
          url: testDatabaseUrl,
        },
      },
      log: config.enableLogging ? ['query', 'error', 'warn'] : ['error'],
    });
  }

  async setup(): Promise<void> {
    // Create the test schema
    await this.prisma.$executeRaw`CREATE SCHEMA IF NOT EXISTS ${this.testSchema}`;

    // Run migrations on the test schema
    process.env.DATABASE_URL = this.prisma.$getDatabaseUrl();
    try {
      execSync('npx prisma db push --accept-data-loss', {
        env: { ...process.env, DATABASE_URL: this.prisma.$getDatabaseUrl() },
        stdio: 'pipe',
      });
    } catch (error) {
      console.warn('Migration failed, continuing with existing schema:', error);
    }
  }

  async teardown(): Promise<void> {
    try {
      // Drop the test schema
      await this.prisma.$executeRaw`DROP SCHEMA IF EXISTS ${this.testSchema} CASCADE`;
    } catch (error) {
      console.warn('Failed to drop test schema:', error);
    } finally {
      await this.prisma.$disconnect();
    }
  }

  async clean(): Promise<void> {
    // Clean all data from the test schema
    const tablenames = await this.prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename FROM pg_tables WHERE schemaname = ${this.testSchema}
    `;

    for (const { tablename } of tablenames) {
      if (tablename !== '_prisma_migrations') {
        await this.prisma.$executeRaw`TRUNCATE TABLE ${this.testSchema}.${tablename} CASCADE`;
      }
    }
  }

  get client(): PrismaClient {
    return this.prisma;
  }

  get schema(): string {
    return this.testSchema;
  }

  // Helper method to create test data with tenant isolation
  async createTenantData(tenantId: string, data: Record<string, any>) {
    return await this.prisma.$transaction(async (tx) => {
      // Ensure all operations include the tenant ID
      const results = {};

      for (const [table, records] of Object.entries(data)) {
        if (Array.isArray(records)) {
          results[table] = [];
          for (const record of records) {
            const tenantRecord = { ...record, organizationId: tenantId };
            results[table].push(await tx[table].create({ data: tenantRecord }));
          }
        } else {
          const tenantRecord = { ...records, organizationId: tenantId };
          results[table] = await tx[table].create({ data: tenantRecord });
        }
      }

      return results;
    });
  }
}

// Global test database instance
let globalTestDb: TestDatabase | null = null;

export function getTestDatabase(config?: TestDatabaseConfig): TestDatabase {
  if (!globalTestDb) {
    globalTestDb = new TestDatabase(config);
  }
  return globalTestDb;
}

// Test utilities for database operations
export async function setupTestDatabase(): Promise<TestDatabase> {
  const db = getTestDatabase();
  await db.setup();
  return db;
}

export async function cleanupTestDatabase(): Promise<void> {
  if (globalTestDb) {
    await globalTestDb.clean();
  }
}

export async function teardownTestDatabase(): Promise<void> {
  if (globalTestDb) {
    await globalTestDb.teardown();
    globalTestDb = null;
  }
}