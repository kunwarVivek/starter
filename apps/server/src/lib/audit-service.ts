import { PrismaClient } from "../../prisma/generated/client";
import { AuditCategory, AuditSeverity, AuditStatus } from "../../prisma/generated/client";
import { auditLog } from "./audit";

export interface AuditAlertRule {
  id: string;
  name: string;
  description?: string;
  category: AuditCategory;
  severity: AuditSeverity;
  threshold: number;
  timeWindow: number; // in minutes
  enabled: boolean;
  actions: string[]; // email, webhook, etc.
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

export class AuditService {
  private alertRules: AuditAlertRule[] = [];
  private recentEvents: Map<string, number[]> = new Map();

  constructor(private prisma: PrismaClient) {
    this.initializeDefaultRules();
    this.startAlertProcessing();
  }

  private initializeDefaultRules() {
    this.alertRules = [
      {
        id: "high-error-rate",
        name: "High Error Rate",
        description: "Alert when error rate exceeds threshold",
        category: "SYSTEM",
        severity: "WARNING",
        threshold: 5,
        timeWindow: 5,
        enabled: true,
        actions: ["email", "webhook"],
      },
      {
        id: "security-events",
        name: "Security Events",
        description: "Alert on security-related events",
        category: "SECURITY",
        severity: "WARNING",
        threshold: 1,
        timeWindow: 1,
        enabled: true,
        actions: ["email", "webhook", "sms"],
      },
      {
        id: "failed-logins",
        name: "Failed Login Attempts",
        description: "Alert on multiple failed login attempts",
        category: "AUTHENTICATION",
        severity: "ERROR",
        threshold: 3,
        timeWindow: 10,
        enabled: true,
        actions: ["email", "webhook"],
      },
      {
        id: "data-export",
        name: "Large Data Export",
        description: "Alert on large data exports",
        category: "DATA_ACCESS",
        severity: "INFO",
        threshold: 1,
        timeWindow: 1,
        enabled: true,
        actions: ["email"],
      },
    ];
  }

  private startAlertProcessing() {
    // Process alerts every minute
    setInterval(() => {
      this.processAlerts();
    }, 60000);
  }

  async processAuditEvent(eventData: any) {
    // Add to recent events for alert processing
    const key = `${eventData.category}:${eventData.severity}`;
    const now = Date.now();

    if (!this.recentEvents.has(key)) {
      this.recentEvents.set(key, []);
    }

    const events = this.recentEvents.get(key)!;
    events.push(now);

    // Clean old events (older than time window)
    const cutoff = now - (5 * 60 * 1000); // 5 minutes default
    const filteredEvents = events.filter(time => time > cutoff);
    this.recentEvents.set(key, filteredEvents);

    // Check if we should trigger an alert
    await this.checkAlertRules(eventData);
  }

  private async checkAlertRules(eventData: any) {
    for (const rule of this.alertRules) {
      if (!rule.enabled) continue;

      const key = `${rule.category}:${rule.severity}`;
      const events = this.recentEvents.get(key) || [];

      if (events.length >= rule.threshold) {
        await this.triggerAlert(rule, eventData, events.length);
      }
    }
  }

  private async triggerAlert(rule: AuditAlertRule, eventData: any, eventCount: number) {
    // Check if we've already triggered this alert recently
    const recentAlert = await this.prisma.auditLog.findFirst({
      where: {
        event: {
          name: "AUDIT_ALERT_TRIGGERED",
          category: "SYSTEM",
        },
        details: {
          path: ["ruleId"],
          equals: rule.id,
        },
        timestamp: {
          gte: new Date(Date.now() - rule.timeWindow * 60 * 1000),
        },
      },
    });

    if (recentAlert) return; // Already alerted recently

    // Create alert record
    const alert = await this.prisma.auditLog.create({
      data: {
        eventId: "system-alert-triggered", // This should reference an actual event
        actorId: "system",
        actorType: "SYSTEM",
        resourceType: "AUDIT_ALERT",
        resourceId: rule.id,
        action: "TRIGGER",
        description: `Audit alert triggered: ${rule.name}`,
        details: {
          ruleId: rule.id,
          ruleName: rule.name,
          eventCount,
          threshold: rule.threshold,
          category: rule.category,
          severity: rule.severity,
          eventData,
        },
        status: "WARNING",
        complianceFlags: ["ALERT"],
        riskScore: rule.severity === "CRITICAL" ? 20 : 10,
        requiresReview: true,
      },
    });

    // Execute alert actions
    await this.executeAlertActions(rule, alert);

    // Log the alert
    await auditLog({
      prisma: this.prisma,
      eventName: "AUDIT_ALERT_TRIGGERED",
      category: "SYSTEM",
      resourceType: "AUDIT_ALERT",
      resourceId: rule.id,
      action: "TRIGGER",
      description: `Alert triggered: ${rule.name} (${eventCount} events)`,
      details: {
        rule,
        eventCount,
        eventData,
      },
      severity: rule.severity,
      complianceFlags: ["ALERT"],
      riskScore: rule.severity === "CRITICAL" ? 20 : 10,
      requiresReview: true,
    });
  }

  private async executeAlertActions(rule: AuditAlertRule, alert: any) {
    for (const action of rule.actions) {
      switch (action) {
        case "email":
          await this.sendEmailAlert(rule, alert);
          break;
        case "webhook":
          await this.sendWebhookAlert(rule, alert);
          break;
        case "sms":
          await this.sendSMSAlert(rule, alert);
          break;
      }
    }
  }

  private async sendEmailAlert(rule: AuditAlertRule, alert: any) {
    // Implementation would integrate with email service
    console.log(`[EMAIL ALERT] ${rule.name}: ${alert.description}`);
  }

  private async sendWebhookAlert(rule: AuditAlertRule, alert: any) {
    // Implementation would send webhook to configured endpoints
    console.log(`[WEBHOOK ALERT] ${rule.name}: ${alert.description}`);
  }

  private async sendSMSAlert(rule: AuditAlertRule, alert: any) {
    // Implementation would integrate with SMS service
    console.log(`[SMS ALERT] ${rule.name}: ${alert.description}`);
  }

  async getActiveAlerts(organizationId?: string) {
    const alerts = await this.prisma.auditLog.findMany({
      where: {
        event: {
          name: "AUDIT_ALERT_TRIGGERED",
          category: "SYSTEM",
        },
        organizationId,
        requiresReview: true,
        timestamp: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
        },
      },
      include: {
        event: true,
        organization: true,
      },
      orderBy: { timestamp: "desc" },
    });

    return alerts;
  }

  async acknowledgeAlert(alertId: string, userId: string) {
    const alert = await this.prisma.auditLog.update({
      where: { id: alertId },
      data: {
        requiresReview: false,
        details: {
          acknowledgedAt: new Date(),
          acknowledgedBy: userId,
        },
      },
    });

    // Log the acknowledgment
    await auditLog({
      prisma: this.prisma,
      eventName: "AUDIT_ALERT_ACKNOWLEDGED",
      category: "SYSTEM",
      actorId: userId,
      resourceType: "AUDIT_ALERT",
      resourceId: alertId,
      action: "ACKNOWLEDGE",
      description: `Alert acknowledged: ${alert.description}`,
      details: { alertId, acknowledgedAt: new Date() },
    });

    return alert;
  }

  async getAlertRules(organizationId?: string) {
    // In a real implementation, these would be stored in the database
    return this.alertRules.filter(rule => rule.enabled);
  }

  async updateAlertRule(ruleId: string, updates: Partial<AuditAlertRule>) {
    const ruleIndex = this.alertRules.findIndex(rule => rule.id === ruleId);
    if (ruleIndex !== -1) {
      this.alertRules[ruleIndex] = { ...this.alertRules[ruleIndex], ...updates };

      // Log the rule update
      await auditLog({
        prisma: this.prisma,
        eventName: "AUDIT_ALERT_RULE_UPDATED",
        category: "SYSTEM",
        resourceType: "AUDIT_ALERT_RULE",
        resourceId: ruleId,
        action: "UPDATE",
        description: `Alert rule updated: ${ruleId}`,
        details: { ruleId, updates },
      });

      return this.alertRules[ruleIndex];
    }
    throw new Error("Alert rule not found");
  }

  async createAlertRule(rule: Omit<AuditAlertRule, "id">) {
    const newRule: AuditAlertRule = {
      ...rule,
      id: `rule-${Date.now()}`,
    };

    this.alertRules.push(newRule);

    // Log the rule creation
    await auditLog({
      prisma: this.prisma,
      eventName: "AUDIT_ALERT_RULE_CREATED",
      category: "SYSTEM",
      resourceType: "AUDIT_ALERT_RULE",
      resourceId: newRule.id,
      action: "CREATE",
      description: `Alert rule created: ${newRule.name}`,
      details: { rule: newRule },
    });

    return newRule;
  }
}

// Global audit service instance
let auditServiceInstance: AuditService | null = null;

export function getAuditService(prisma: PrismaClient): AuditService {
  if (!auditServiceInstance) {
    auditServiceInstance = new AuditService(prisma);
  }
  return auditServiceInstance;
}