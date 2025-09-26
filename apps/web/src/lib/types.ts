// Audit and Compliance Types
export type AuditCategory =
  | "AUTHENTICATION"
  | "AUTHORIZATION"
  | "USER_MANAGEMENT"
  | "ORGANIZATION_MANAGEMENT"
  | "BILLING"
  | "SECURITY"
  | "DATA_ACCESS"
  | "SYSTEM"
  | "CUSTOM";

export type AuditSeverity = "LOW" | "INFO" | "WARNING" | "ERROR" | "CRITICAL";

export type AuditStatus = "SUCCESS" | "WARNING" | "ERROR" | "PENDING";

export type ActorType = "USER" | "SYSTEM" | "SERVICE" | "API";

export type NotificationPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type NotificationStatus = "PENDING" | "PROCESSING" | "SENT" | "DELIVERED" | "READ" | "FAILED" | "CANCELLED";

export interface AuditLog {
  id: string;
  eventId: string;
  event: AuditEvent;
  actorId?: string;
  actorType: ActorType;
  actorName?: string;
  actorEmail?: string;
  organizationId?: string;
  organization?: Organization;
  resourceType: string;
  resourceId: string;
  resourceName?: string;
  action: string;
  description: string;
  details?: any;
  metadata?: any;
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string;
  requestId?: string;
  complianceFlags: string[];
  riskScore: number;
  requiresReview: boolean;
  status: AuditStatus;
  error?: string;
  timestamp: Date;
}

export interface AuditEvent {
  id: string;
  name: string;
  description?: string;
  category: AuditCategory;
  severity: AuditSeverity;
  metadata?: any;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  domain?: string;
  description?: string;
  settings?: any;
  metadata?: any;
  subscriptionTier: string;
  maxUsers: number;
  maxTeams: number;
  status: "ACTIVE" | "SUSPENDED" | "DELETED";
  isActive: boolean;
  suspendedAt?: Date;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditLogFilters {
  organizationId?: string;
  actorId?: string;
  resourceType?: string;
  resourceId?: string;
  eventId?: string;
  category?: AuditCategory;
  severity?: AuditSeverity;
  status?: AuditStatus;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
  search?: string;
}

export interface AuditStats {
  totalLogs: number;
  errorLogs: number;
  securityEvents: number;
  userActions: number;
  successRate: number;
  categoryBreakdown: Array<{
    eventId: string;
    _count: { id: number };
  }>;
  severityBreakdown: Array<{
    status: AuditStatus;
    _count: { id: number };
  }>;
  recentActivity: AuditLog[];
}

export interface ComplianceReport {
  report: AuditLog;
  metrics: {
    totalEvents: number;
    securityEvents: number;
    errorEvents: number;
    complianceFlags: string[];
    riskScore: number;
    topResources: Record<string, number>;
  };
  summary: {
    period: string;
    reportType: string;
    generatedAt: string;
  };
}

export interface AuditConfig {
  organizationId: string;
  retentionDays: number;
  enableRealTimeAlerts: boolean;
  alertThresholds: Record<string, number>;
  complianceFlags: string[];
  autoExport: {
    enabled: boolean;
    frequency: "DAILY" | "WEEKLY" | "MONTHLY";
    format: "JSON" | "CSV" | "PDF";
  };
}

export interface AuditAlertRule {
  id: string;
  name: string;
  description?: string;
  category: AuditCategory;
  severity: AuditSeverity;
  threshold: number;
  timeWindow: number;
  enabled: boolean;
  actions: string[];
  metadata?: any;
}

export interface AuditAlert {
  id: string;
  ruleId: string;
  triggeredAt: Date;
  eventCount: number;
  severity: AuditSeverity;
  description: string;
  acknowledged: boolean;
  acknowledgedAt?: Date;
  acknowledgedBy?: string;
  metadata?: any;
}

// API Response Types
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

export interface ExportData {
  metadata: {
    organizationId: string;
    exportDate: string;
    dateRange: {
      start: string;
      end: string;
    };
    totalRecords: number;
    format: string;
  };
  logs: Array<{
    id: string;
    timestamp: Date;
    event: string;
    category: AuditCategory;
    severity: AuditSeverity;
    actor: {
      id?: string;
      name?: string;
      type: ActorType;
    };
    resource: {
      type: string;
      id: string;
      name?: string;
    };
    action: string;
    description: string;
    status: AuditStatus;
    riskScore: number;
    complianceFlags: string[];
    ipAddress?: string;
    userAgent?: string;
  }>;
}