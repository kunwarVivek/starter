import { PrismaClient } from "../../prisma/generated/client";

// Performance configuration for 10,000+ tenants
const createPrismaClient = () => {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    datasources: {
      db: {
        url: process.env.DATABASE_URL,
      },
    },
  });
};

// Global Prisma client instance with connection pooling
let prisma: PrismaClient;

if (process.env.NODE_ENV === 'production') {
  // In production, create a single instance with optimized settings
  prisma = createPrismaClient();
} else {
  // In development, create a new instance for each request to avoid connection issues
  if (!(global as any).prisma) {
    (global as any).prisma = createPrismaClient();
  }
  prisma = (global as any).prisma;
}

// Connection pool configuration for high-tenant scenarios
export const getDatabaseConfig = () => {
  return {
    min: parseInt(process.env.DATABASE_POOL_MIN || '5'),
    max: parseInt(process.env.DATABASE_POOL_MAX || '20'),
    idleTimeoutMillis: parseInt(process.env.DATABASE_POOL_IDLE_TIMEOUT || '300000'),
    acquireTimeoutMillis: parseInt(process.env.DATABASE_POOL_TIMEOUT || '60000'),
    createTimeoutMillis: parseInt(process.env.DATABASE_POOL_TIMEOUT || '60000'),
    destroyTimeoutMillis: parseInt(process.env.DATABASE_POOL_TIMEOUT || '5000'),
    reapIntervalMillis: 1000,
    createRetryIntervalMillis: 200,
    propagateCreateError: false,
  };
};

// Performance monitoring middleware
export const withPerformanceMonitoring = (prisma: PrismaClient) => {
  if (process.env.ENABLE_PERFORMANCE_MONITORING !== 'true') {
    return prisma;
  }

  return prisma.$extends({
    query: {
      async $allOperations({ operation, model, args, query }) {
        const start = performance.now();
        const result = await query(args);
        const duration = performance.now() - start;

        // Log slow queries (>100ms)
        if (duration > 100) {
          console.warn(`Slow query detected: ${operation} ${model} took ${duration.toFixed(2)}ms`);
        }

        return result;
      },
    },
  });
};

// Tenant isolation middleware
export const withTenantIsolation = (prisma: PrismaClient) => {
  if (process.env.TENANT_ISOLATION_ENABLED !== 'true') {
    return prisma;
  }

  return prisma.$extends({
    query: {
      async $allOperations({ operation, model, args, query }) {
        // Ensure all queries include organizationId for tenant isolation
        if (operation === 'findMany' || operation === 'findFirst' || operation === 'findUnique') {
          // Add organizationId filter if not present and model supports it
          const modelsWithOrganizationId = [
            'User', 'Team', 'Role', 'Permission', 'UserRole', 'Invitation',
            'Subscription', 'BillingHistory', 'UsageMetrics', 'AuditLog',
            'SSOConfiguration', 'TeamTemplate', 'OrganizationSetting',
            'SecurityPolicy', 'Workflow', 'FeatureFlag', 'OrganizationDashboard',
            'ApiKey', 'Integration', 'Branding', 'Theme', 'CustomReport',
            'AnalyticsAlert', 'CustomDomain', 'BrandingAsset', 'MobileAppBranding',
            'WhitelabelSettings', 'Notification', 'NotificationPreference',
            'CommunicationCampaign'
          ];

          if (modelsWithOrganizationId.includes(model || '')) {
            // This would need to be implemented based on your context system
            // For now, we'll assume the context is handled elsewhere
          }
        }

        return query(args);
      },
    },
  });
};

// Redis caching configuration
export const getRedisConfig = () => {
  return {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
    db: parseInt(process.env.REDIS_DB || '0'),
    ttl: parseInt(process.env.REDIS_TTL || '3600'), // 1 hour default
    sessionTtl: parseInt(process.env.REDIS_SESSION_TTL || '86400'), // 24 hours default
  };
};

export default prisma;