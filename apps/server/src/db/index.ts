import { PrismaClient } from "../../prisma/generated/client";
import { withPerformanceMonitoring, withTenantIsolation } from "./config";

// Create base Prisma client
const basePrisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});

// Apply performance monitoring and tenant isolation middleware
const prisma = process.env.NODE_ENV === 'production'
  ? withTenantIsolation(withPerformanceMonitoring(basePrisma))
  : basePrisma;

// Graceful shutdown
process.on('beforeExit', async () => {
  await prisma.$disconnect();
});

export default prisma;
