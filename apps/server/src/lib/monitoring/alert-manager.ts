import { PrismaClient } from "../../prisma/generated/client";
import { AuditMiddleware } from "../audit-middleware";
import { PerformanceMonitor } from "./performance-monitor";

export interface AlertRule {
  id: string;
  name: string;
  description?: string;
  metric: string;
  operator: "gt" | "gte" | "lt" | "lte" | "eq" | "ne";
  threshold: number;
  period: number; // in seconds
  organizationId?: string;
  severity: "info" | "warning" | "error" | "critical";
  enabled: boolean;
  channels: NotificationChannel[];
  cooldownPeriod: number; // in seconds
  aggregation: "avg" | "max" | "min" | "sum" | "count";
  groupBy?: string[];
  tags: string[];
}

export interface NotificationChannel {
  type: "email" | "slack" | "webhook" | "sms" | "pagerduty";
  config: Record<string, any>;
  enabled: boolean;
}

export interface Alert {
  id: string;
  ruleId: string;
  organizationId?: string;
  severity: "info" | "warning" | "error" | "critical";
  title: string;
  message: string;
  value: number;
  threshold: number;
  metric: string;
  timestamp: Date;
  status: "firing" | "resolved" | "acknowledged";
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  resolvedAt?: Date;
  channels: NotificationChannel[];
  metadata: Record<string, any>;
}

export interface EscalationPolicy {
  id: string;
  name: string;
  organizationId?: string;
  rules: EscalationRule[];
  repeatInterval: number; // in minutes
  maxRepeatCount: number;
}

export interface EscalationRule {
  delay: number; // in minutes
  channels: NotificationChannel[];
  severity: "info" | "warning" | "error" | "critical";
}

export class AlertManager {
  private prisma: PrismaClient;
  private auditMiddleware: AuditMiddleware;
  private performanceMonitor: PerformanceMonitor;
  private activeAlerts: Map<string, Alert> = new Map();
  private alertCooldowns: Map<string, Date> = new Map();
  private notificationQueue: Alert[] = [];

  constructor(prisma: PrismaClient, performanceMonitor: PerformanceMonitor) {
    this.prisma = prisma;
    this.auditMiddleware = new AuditMiddleware(prisma);
    this.performanceMonitor = performanceMonitor;
    this.startAlertProcessor();
  }

  /**
   * Create a new alert rule
   */
  async createAlertRule(rule: Omit<AlertRule, "id">): Promise<AlertRule> {
    const alertRule = await this.prisma.analyticsAlert.create({
      data: {
        name: rule.name,
        description: rule.description,
        metric: rule.metric,
        operator: rule.operator,
        threshold: rule.threshold,
        period: rule.period,
        organizationId: rule.organizationId,
        enabled: rule.enabled,
        config: {
          severity: rule.severity,
          channels: rule.channels,
          cooldownPeriod: rule.cooldownPeriod,
          aggregation: rule.aggregation,
          groupBy: rule.groupBy,
          tags: rule.tags
        }
      }
    });

    await this.auditMiddleware.logSystemEvent(
      {
        organizationId: rule.organizationId,
        userId: "system",
        ipAddress: "127.0.0.1"
      },
      "ALERT_RULE_CREATED",
      `Alert rule "${rule.name}" created for metric ${rule.metric}`,
      "INFO",
      { ruleId: alertRule.id, metric: rule.metric, threshold: rule.threshold }
    );

    return this.mapToAlertRule(alertRule);
  }

  /**
   * Update an existing alert rule
   */
  async updateAlertRule(id: string, updates: Partial<AlertRule>): Promise<AlertRule> {
    const existingRule = await this.prisma.analyticsAlert.findUnique({
      where: { id }
    });

    if (!existingRule) {
      throw new Error(`Alert rule with id ${id} not found`);
    }

    const updatedRule = await this.prisma.analyticsAlert.update({
      where: { id },
      data: {
        name: updates.name,
        description: updates.description,
        metric: updates.metric,
        operator: updates.operator,
        threshold: updates.threshold,
        period: updates.period,
        organizationId: updates.organizationId,
        enabled: updates.enabled,
        config: updates.config || existingRule.config
      }
    });

    await this.auditMiddleware.logSystemEvent(
      {
        organizationId: updates.organizationId,
        userId: "system",
        ipAddress: "127.0.0.1"
      },
      "ALERT_RULE_UPDATED",
      `Alert rule "${updates.name}" updated`,
      "INFO",
      { ruleId: id, updates }
    );

    return this.mapToAlertRule(updatedRule);
  }

  /**
   * Delete an alert rule
   */
  async deleteAlertRule(id: string): Promise<void> {
    const rule = await this.prisma.analyticsAlert.findUnique({
      where: { id }
    });

    if (!rule) {
      throw new Error(`Alert rule with id ${id} not found`);
    }

    await this.prisma.analyticsAlert.delete({
      where: { id }
    });

    await this.auditMiddleware.logSystemEvent(
      {
        organizationId: rule.organizationId,
        userId: "system",
        ipAddress: "127.0.0.1"
      },
      "ALERT_RULE_DELETED",
      `Alert rule "${rule.name}" deleted`,
      "INFO",
      { ruleId: id, metric: rule.metric }
    );
  }

  /**
   * Get all alert rules for an organization
   */
  async getAlertRules(organizationId?: string): Promise<AlertRule[]> {
    const rules = await this.prisma.analyticsAlert.findMany({
      where: {
        organizationId,
        enabled: true
      },
      orderBy: { createdAt: "desc" }
    });

    return rules.map(this.mapToAlertRule);
  }

  /**
   * Evaluate alert rules against current metrics
   */
  async evaluateAlertRules(): Promise<void> {
    const rules = await this.getAlertRules();

    for (const rule of rules) {
      await this.evaluateRule(rule);
    }
  }

  /**
   * Evaluate a single alert rule
   */
  private async evaluateRule(rule: AlertRule): Promise<void> {
    const cooldownKey = `${rule.id}:${rule.organizationId || "global"}`;
    const lastAlertTime = this.alertCooldowns.get(cooldownKey);

    // Check cooldown period
    if (lastAlertTime && Date.now() - lastAlertTime.getTime() < rule.cooldownPeriod * 1000) {
      return;
    }

    // Get metrics for the evaluation period
    const metrics = await this.getMetricsForRule(rule);

    if (metrics.length === 0) return;

    // Aggregate metrics based on rule configuration
    const aggregatedValue = this.aggregateMetrics(metrics, rule.aggregation);

    // Evaluate against threshold
    const shouldAlert = this.evaluateThreshold(aggregatedValue, rule.operator, rule.threshold);

    if (shouldAlert) {
      await this.createAlert(rule, aggregatedValue, metrics);
      this.alertCooldowns.set(cooldownKey, new Date());
    } else {
      // Check if there's an active alert that should be resolved
      await this.resolveAlertIfExists(rule);
    }
  }

  /**
   * Get metrics for rule evaluation
   */
  private async getMetricsForRule(rule: AlertRule): Promise<any[]> {
    const periodStart = new Date(Date.now() - rule.period * 1000);

    return await this.prisma.usageMetrics.findMany({
      where: {
        feature: rule.metric,
        organizationId: rule.organizationId,
        recordedAt: {
          gte: periodStart
        }
      },
      orderBy: { recordedAt: "asc" }
    });
  }

  /**
   * Aggregate metrics based on rule configuration
   */
  private aggregateMetrics(metrics: any[], aggregation: string): number {
    if (metrics.length === 0) return 0;

    const values = metrics.map(m => m.value);

    switch (aggregation) {
      case "avg":
        return values.reduce((sum, val) => sum + val, 0) / values.length;
      case "max":
        return Math.max(...values);
      case "min":
        return Math.min(...values);
      case "sum":
        return values.reduce((sum, val) => sum + val, 0);
      case "count":
        return values.length;
      default:
        return values[values.length - 1]; // Latest value
    }
  }

  /**
   * Evaluate threshold condition
   */
  private evaluateThreshold(value: number, operator: string, threshold: number): boolean {
    switch (operator) {
      case "gt":
        return value > threshold;
      case "gte":
        return value >= threshold;
      case "lt":
        return value < threshold;
      case "lte":
        return value <= threshold;
      case "eq":
        return Math.abs(value - threshold) < 0.001; // Floating point comparison
      case "ne":
        return Math.abs(value - threshold) >= 0.001;
      default:
        return false;
    }
  }

  /**
   * Create a new alert
   */
  private async createAlert(rule: AlertRule, value: number, metrics: any[]): Promise<void> {
    const alertId = crypto.randomUUID();
    const alert: Alert = {
      id: alertId,
      ruleId: rule.id,
      organizationId: rule.organizationId,
      severity: rule.severity,
      title: `${rule.name} - ${rule.severity.toUpperCase()}`,
      message: `Alert triggered for ${rule.metric}: ${value} ${this.getUnitForMetric(rule.metric)} (threshold: ${rule.operator} ${rule.threshold})`,
      value,
      threshold: rule.threshold,
      metric: rule.metric,
      timestamp: new Date(),
      status: "firing",
      channels: rule.channels,
      metadata: {
        ruleName: rule.name,
        metricCount: metrics.length,
        timeRange: `${rule.period}s`,
        aggregation: rule.aggregation
      }
    };

    this.activeAlerts.set(alertId, alert);
    this.notificationQueue.push(alert);

    await this.auditMiddleware.logSystemEvent(
      {
        organizationId: rule.organizationId,
        userId: "system",
        ipAddress: "127.0.0.1"
      },
      "ALERT_TRIGGERED",
      `Alert "${rule.name}" triggered for metric ${rule.metric}`,
      rule.severity.toUpperCase() as any,
      {
        alertId,
        ruleId: rule.id,
        value,
        threshold: rule.threshold,
        metric: rule.metric
      }
    );
  }

  /**
   * Resolve an alert if it exists and conditions are met
   */
  private async resolveAlertIfExists(rule: AlertRule): Promise<void> {
    const activeAlert = Array.from(this.activeAlerts.values()).find(
      alert => alert.ruleId === rule.id && alert.status === "firing"
    );

    if (activeAlert) {
      activeAlert.status = "resolved";
      activeAlert.resolvedAt = new Date();

      await this.auditMiddleware.logSystemEvent(
        {
          organizationId: rule.organizationId,
          userId: "system",
          ipAddress: "127.0.0.1"
        },
        "ALERT_RESOLVED",
        `Alert "${rule.name}" resolved for metric ${rule.metric}`,
        "INFO",
        {
          alertId: activeAlert.id,
          ruleId: rule.id,
          metric: rule.metric
        }
      );
    }
  }

  /**
   * Acknowledge an alert
   */
  async acknowledgeAlert(alertId: string, userId: string): Promise<void> {
    const alert = this.activeAlerts.get(alertId);
    if (!alert) {
      throw new Error(`Alert with id ${alertId} not found`);
    }

    alert.status = "acknowledged";
    alert.acknowledgedBy = userId;
    alert.acknowledgedAt = new Date();

    await this.auditMiddleware.logSystemEvent(
      {
        organizationId: alert.organizationId,
        userId,
        ipAddress: "127.0.0.1"
      },
      "ALERT_ACKNOWLEDGED",
      `Alert "${alert.title}" acknowledged`,
      "INFO",
      { alertId, userId }
    );
  }

  /**
   * Get active alerts
   */
  async getActiveAlerts(organizationId?: string): Promise<Alert[]> {
    const alerts = Array.from(this.activeAlerts.values()).filter(
      alert => alert.status === "firing" &&
               (!organizationId || alert.organizationId === organizationId)
    );

    return alerts.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Get alert history
   */
  async getAlertHistory(
    organizationId?: string,
    limit: number = 100,
    offset: number = 0
  ): Promise<Alert[]> {
    // In a real implementation, this would query the database
    // For now, we'll return from our in-memory store
    const allAlerts = Array.from(this.activeAlerts.values()).filter(
      alert => !organizationId || alert.organizationId === organizationId
    );

    return allAlerts
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(offset, offset + limit);
  }

  /**
   * Process notification queue
   */
  private startAlertProcessor(): void {
    setInterval(() => {
      this.processNotificationQueue();
    }, 1000); // Process every second
  }

  /**
   * Process queued notifications
   */
  private async processNotificationQueue(): Promise<void> {
    if (this.notificationQueue.length === 0) return;

    const alertsToProcess = [...this.notificationQueue];
    this.notificationQueue = [];

    for (const alert of alertsToProcess) {
      await this.sendNotifications(alert);
    }
  }

  /**
   * Send notifications for an alert
   */
  private async sendNotifications(alert: Alert): Promise<void> {
    const promises = alert.channels.map(channel =>
      this.sendNotificationToChannel(alert, channel)
    );

    await Promise.allSettled(promises);
  }

  /**
   * Send notification to a specific channel
   */
  private async sendNotificationToChannel(alert: Alert, channel: NotificationChannel): Promise<void> {
    try {
      switch (channel.type) {
        case "email":
          await this.sendEmailNotification(alert, channel);
          break;
        case "slack":
          await this.sendSlackNotification(alert, channel);
          break;
        case "webhook":
          await this.sendWebhookNotification(alert, channel);
          break;
        case "sms":
          await this.sendSMSNotification(alert, channel);
          break;
        case "pagerduty":
          await this.sendPagerDutyNotification(alert, channel);
          break;
        default:
          console.warn(`Unknown notification channel type: ${channel.type}`);
      }
    } catch (error) {
      console.error(`Failed to send notification to ${channel.type}:`, error);
    }
  }

  /**
   * Send email notification
   */
  private async sendEmailNotification(alert: Alert, channel: NotificationChannel): Promise<void> {
    // Integration with email service (e.g., SendGrid, AWS SES)
    console.log(`Sending email notification: ${alert.title} to ${channel.config.recipient}`);
  }

  /**
   * Send Slack notification
   */
  private async sendSlackNotification(alert: Alert, channel: NotificationChannel): Promise<void> {
    // Integration with Slack webhook
    console.log(`Sending Slack notification: ${alert.title} to ${channel.config.channel}`);
  }

  /**
   * Send webhook notification
   */
  private async sendWebhookNotification(alert: Alert, channel: NotificationChannel): Promise<void> {
    // Send HTTP POST to webhook URL
    console.log(`Sending webhook notification: ${alert.title} to ${channel.config.url}`);
  }

  /**
   * Send SMS notification
   */
  private async sendSMSNotification(alert: Alert, channel: NotificationChannel): Promise<void> {
    // Integration with SMS service (e.g., Twilio, AWS SNS)
    console.log(`Sending SMS notification: ${alert.title} to ${channel.config.phone}`);
  }

  /**
   * Send PagerDuty notification
   */
  private async sendPagerDutyNotification(alert: Alert, channel: NotificationChannel): Promise<void> {
    // Integration with PagerDuty Events API
    console.log(`Sending PagerDuty notification: ${alert.title} to ${channel.config.serviceKey}`);
  }

  /**
   * Map database record to AlertRule
   */
  private mapToAlertRule(record: any): AlertRule {
    const config = record.config as any;
    return {
      id: record.id,
      name: record.name,
      description: record.description,
      metric: record.metric,
      operator: record.operator,
      threshold: record.threshold,
      period: record.period,
      organizationId: record.organizationId,
      severity: config.severity || "warning",
      enabled: record.enabled,
      channels: config.channels || [],
      cooldownPeriod: config.cooldownPeriod || 300,
      aggregation: config.aggregation || "avg",
      groupBy: config.groupBy,
      tags: config.tags || []
    };
  }

  /**
   * Get unit for metric
   */
  private getUnitForMetric(metric: string): string {
    const unitMap: Record<string, string> = {
      response_time: "ms",
      throughput: "requests/min",
      error_rate: "%",
      memory_usage: "%",
      cpu_usage: "%",
      database_connections: "connections",
      cache_hit_rate: "%",
      active_users: "users",
      queue_size: "items"
    };

    return unitMap[metric] || "units";
  }
}