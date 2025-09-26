import { TestDatabase } from './test-database';

export interface TestAuditOptions {
  db?: TestDatabase;
  enableAuditLogging?: boolean;
}

export class TestAudit {
  private db: TestDatabase;
  private enableAuditLogging: boolean;

  constructor(options: TestAuditOptions = {}) {
    this.db = options.db || new TestDatabase();
    this.enableAuditLogging = options.enableAuditLogging ?? true;
  }

  // Create a test audit log entry
  async createAuditLog(data: {
    userId: string;
    organizationId: string;
    action: string;
    resource: string;
    resourceId?: string;
    oldValues?: Record<string, any>;
    newValues?: Record<string, any>;
    metadata?: Record<string, any>;
    complianceFlags?: string[];
    riskScore?: number;
  }) {
    const auditEntry = {
      id: crypto.randomUUID(),
      userId: data.userId,
      organizationId: data.organizationId,
      action: data.action,
      resource: data.resource,
      resourceId: data.resourceId,
      oldValues: data.oldValues || {},
      newValues: data.newValues || {},
      metadata: data.metadata || {},
      complianceFlags: data.complianceFlags || [],
      riskScore: data.riskScore || 0,
      timestamp: new Date(),
      ipAddress: '127.0.0.1',
      userAgent: 'test-agent',
    };

    if (this.enableAuditLogging) {
      await this.db.client.auditLog.create({
        data: auditEntry,
      });
    }

    return auditEntry;
  }

  // Test audit trail integrity
  async testAuditTrail(
    userId: string,
    organizationId: string,
    actions: string[]
  ) {
    const auditLogs = await this.db.client.auditLog.findMany({
      where: {
        userId,
        organizationId,
        action: { in: actions },
      },
      orderBy: { timestamp: 'asc' },
    });

    // Verify audit trail completeness
    const expectedActions = new Set(actions);
    const actualActions = new Set(auditLogs.map(log => log.action));

    const missingActions = Array.from(expectedActions).filter(
      action => !actualActions.has(action)
    );

    const extraActions = Array.from(actualActions).filter(
      action => !expectedActions.has(action)
    );

    return {
      complete: missingActions.length === 0,
      logs: auditLogs,
      missingActions,
      extraActions,
      totalLogs: auditLogs.length,
    };
  }

  // Test compliance requirements
  async testComplianceRequirements(
    organizationId: string,
    requirements: {
      requireUserId?: boolean;
      requireOrganizationId?: boolean;
      requireTimestamp?: boolean;
      requireAction?: boolean;
      requireResource?: boolean;
      maxRiskScore?: number;
      requiredComplianceFlags?: string[];
    } = {}
  ) {
    const logs = await this.db.client.auditLog.findMany({
      where: { organizationId },
    });

    const violations: string[] = [];

    for (const log of logs) {
      if (requirements.requireUserId && !log.userId) {
        violations.push(`Missing userId in audit log ${log.id}`);
      }

      if (requirements.requireOrganizationId && !log.organizationId) {
        violations.push(`Missing organizationId in audit log ${log.id}`);
      }

      if (requirements.requireTimestamp && !log.timestamp) {
        violations.push(`Missing timestamp in audit log ${log.id}`);
      }

      if (requirements.requireAction && !log.action) {
        violations.push(`Missing action in audit log ${log.id}`);
      }

      if (requirements.requireResource && !log.resource) {
        violations.push(`Missing resource in audit log ${log.id}`);
      }

      if (requirements.maxRiskScore && log.riskScore > requirements.maxRiskScore) {
        violations.push(`Risk score ${log.riskScore} exceeds maximum ${requirements.maxRiskScore} in audit log ${log.id}`);
      }

      if (requirements.requiredComplianceFlags) {
        const missingFlags = requirements.requiredComplianceFlags.filter(
          flag => !log.complianceFlags.includes(flag)
        );
        if (missingFlags.length > 0) {
          violations.push(`Missing compliance flags ${missingFlags.join(', ')} in audit log ${log.id}`);
        }
      }
    }

    return {
      compliant: violations.length === 0,
      violations,
      totalLogs: logs.length,
    };
  }

  // Test audit log retention
  async testRetentionPolicy(
    organizationId: string,
    retentionDays: number
  ) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    const oldLogs = await this.db.client.auditLog.findMany({
      where: {
        organizationId,
        timestamp: { lt: cutoffDate },
      },
    });

    const recentLogs = await this.db.client.auditLog.findMany({
      where: {
        organizationId,
        timestamp: { gte: cutoffDate },
      },
    });

    return {
      oldLogsCount: oldLogs.length,
      recentLogsCount: recentLogs.length,
      cutoffDate,
      retentionCompliant: oldLogs.length === 0,
    };
  }

  // Test audit search and filtering
  async testSearchAndFilter(
    organizationId: string,
    filters: {
      userId?: string;
      action?: string;
      resource?: string;
      dateFrom?: Date;
      dateTo?: Date;
      complianceFlags?: string[];
    }
  ) {
    const whereClause: any = { organizationId };

    if (filters.userId) whereClause.userId = filters.userId;
    if (filters.action) whereClause.action = filters.action;
    if (filters.resource) whereClause.resource = filters.resource;
    if (filters.dateFrom || filters.dateTo) {
      whereClause.timestamp = {};
      if (filters.dateFrom) whereClause.timestamp.gte = filters.dateFrom;
      if (filters.dateTo) whereClause.timestamp.lte = filters.dateTo;
    }
    if (filters.complianceFlags) {
      whereClause.complianceFlags = {
        hasEvery: filters.complianceFlags,
      };
    }

    const results = await this.db.client.auditLog.findMany({
      where: whereClause,
      orderBy: { timestamp: 'desc' },
    });

    return {
      results,
      count: results.length,
      filters,
    };
  }

  // Clean up audit logs
  async cleanup(organizationId?: string) {
    if (organizationId) {
      await this.db.client.auditLog.deleteMany({
        where: { organizationId },
      });
    } else {
      await this.db.client.auditLog.deleteMany({});
    }
  }

  get db(): TestDatabase {
    return this.db;
  }
}

// Factory functions for audit testing
export function createTestAudit(options?: TestAuditOptions): TestAudit {
  return new TestAudit(options);
}

export async function createTestAuditLog(
  audit: TestAudit,
  data: {
    userId: string;
    organizationId: string;
    action: string;
    resource: string;
    resourceId?: string;
    oldValues?: Record<string, any>;
    newValues?: Record<string, any>;
    metadata?: Record<string, any>;
    complianceFlags?: string[];
    riskScore?: number;
  }
) {
  return audit.createAuditLog(data);
}

export async function testAuditCompliance(
  audit: TestAudit,
  organizationId: string,
  requirements?: any
) {
  return audit.testComplianceRequirements(organizationId, requirements);
}