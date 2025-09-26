import { PrismaClient } from "../../prisma/generated/client";
import { WorkflowEngine, WorkflowContext } from "./workflow-engine";
import { WorkflowExecutionStatus, WorkflowStepExecutionStatus, LogLevel } from "../../prisma/generated/client";

export interface WorkflowMetrics {
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  averageExecutionTime: number;
  averageStepExecutionTime: number;
  retryRate: number;
  throughput: number; // executions per minute
  errorRate: number;
  activeWorkflows: number;
  queuedExecutions: number;
}

export interface PerformanceMetrics {
  workflowId: string;
  workflowName: string;
  averageExecutionTime: number;
  minExecutionTime: number;
  maxExecutionTime: number;
  successRate: number;
  stepMetrics: StepPerformanceMetrics[];
  resourceUtilization: ResourceUtilization;
  errorPatterns: ErrorPattern[];
}

export interface StepPerformanceMetrics {
  stepId: string;
  stepName: string;
  stepType: string;
  averageExecutionTime: number;
  successRate: number;
  retryCount: number;
  errorCount: number;
}

export interface ResourceUtilization {
  cpuUsage: number;
  memoryUsage: number;
  databaseConnections: number;
  activeThreads: number;
  queueDepth: number;
}

export interface ErrorPattern {
  errorType: string;
  errorMessage: string;
  frequency: number;
  lastOccurrence: Date;
  affectedSteps: string[];
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface WorkflowAlert {
  id: string;
  type: 'performance' | 'error' | 'resource' | 'business';
  severity: 'info' | 'warning' | 'error' | 'critical';
  title: string;
  description: string;
  workflowId?: string;
  executionId?: string;
  stepId?: string;
  threshold: number;
  actualValue: number;
  createdAt: Date;
  resolvedAt?: Date;
  resolvedBy?: string;
}

export interface AnalyticsDashboard {
  id: string;
  name: string;
  organizationId?: string;
  widgets: DashboardWidget[];
  refreshInterval: number;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DashboardWidget {
  id: string;
  type: 'metric' | 'chart' | 'table' | 'alert';
  title: string;
  config: Record<string, any>;
  position: { x: number; y: number; width: number; height: number };
  refreshInterval: number;
}

export class WorkflowMonitoringService {
  constructor(
    private prisma: PrismaClient,
    private workflowEngine: WorkflowEngine
  ) {}

  /**
   * Get comprehensive workflow metrics
   */
  async getWorkflowMetrics(
    organizationId?: string,
    timeRange?: { start: Date; end: Date }
  ): Promise<WorkflowMetrics> {
    const where: any = {
      ...(organizationId && { organizationId }),
      ...(timeRange && {
        createdAt: {
          gte: timeRange.start,
          lte: timeRange.end,
        },
      }),
    };

    const [
      totalExecutions,
      successfulExecutions,
      failedExecutions,
      executionTimes,
      stepExecutions,
      activeWorkflows,
      queuedExecutions,
    ] = await Promise.all([
      this.prisma.workflowExecution.count({ where }),
      this.prisma.workflowExecution.count({
        where: {
          ...where,
          status: WorkflowExecutionStatus.COMPLETED,
        },
      }),
      this.prisma.workflowExecution.count({
        where: {
          ...where,
          status: WorkflowExecutionStatus.FAILED,
        },
      }),
      this.prisma.workflowExecution.findMany({
        where: {
          ...where,
          status: WorkflowExecutionStatus.COMPLETED,
          duration: { not: null },
        },
        select: { duration: true },
      }),
      this.prisma.workflowStepExecution.findMany({
        where: {
          execution: where,
          status: WorkflowStepExecutionStatus.COMPLETED,
          duration: { not: null },
        },
        select: { duration: true },
      }),
      this.prisma.workflow.count({
        where: {
          ...(organizationId && { organizationId }),
          status: 'ACTIVE',
          isActive: true,
        },
      }),
      this.prisma.workflowExecution.count({
        where: {
          ...where,
          status: WorkflowExecutionStatus.PENDING,
        },
      }),
    ]);

    const averageExecutionTime = executionTimes.length > 0
      ? executionTimes.reduce((sum, ex) => sum + (ex.duration || 0), 0) / executionTimes.length
      : 0;

    const averageStepExecutionTime = stepExecutions.length > 0
      ? stepExecutions.reduce((sum, step) => sum + (step.duration || 0), 0) / stepExecutions.length
      : 0;

    const timeSpanMinutes = timeRange
      ? (timeRange.end.getTime() - timeRange.start.getTime()) / (1000 * 60)
      : 60; // Default to 1 hour

    const throughput = timeSpanMinutes > 0 ? totalExecutions / timeSpanMinutes : 0;
    const errorRate = totalExecutions > 0 ? (failedExecutions / totalExecutions) * 100 : 0;

    return {
      totalExecutions,
      successfulExecutions,
      failedExecutions,
      averageExecutionTime,
      averageStepExecutionTime,
      retryRate: 0, // Would need retry data
      throughput,
      errorRate,
      activeWorkflows,
      queuedExecutions,
    };
  }

  /**
   * Get performance metrics for specific workflow
   */
  async getWorkflowPerformance(
    workflowId: string,
    timeRange?: { start: Date; end: Date }
  ): Promise<PerformanceMetrics> {
    const workflow = await this.prisma.workflow.findUnique({
      where: { id: workflowId },
      include: {
        steps: true,
        executions: {
          where: {
            ...(timeRange && {
              createdAt: {
                gte: timeRange.start,
                lte: timeRange.end,
              },
            }),
          },
          include: {
            stepExecutions: true,
          },
        },
      },
    });

    if (!workflow) {
      throw new Error(`Workflow ${workflowId} not found`);
    }

    // Calculate execution metrics
    const executions = workflow.executions;
    const completedExecutions = executions.filter(ex => ex.status === WorkflowExecutionStatus.COMPLETED);
    const failedExecutions = executions.filter(ex => ex.status === WorkflowExecutionStatus.FAILED);

    const executionTimes = completedExecutions
      .map(ex => ex.duration || 0)
      .filter(time => time > 0);

    const averageExecutionTime = executionTimes.length > 0
      ? executionTimes.reduce((sum, time) => sum + time, 0) / executionTimes.length
      : 0;

    const minExecutionTime = executionTimes.length > 0 ? Math.min(...executionTimes) : 0;
    const maxExecutionTime = executionTimes.length > 0 ? Math.max(...executionTimes) : 0;
    const successRate = executions.length > 0 ? (completedExecutions.length / executions.length) * 100 : 0;

    // Calculate step metrics
    const stepMetrics: StepPerformanceMetrics[] = workflow.steps.map(step => {
      const stepExecutions = executions.flatMap(ex => ex.stepExecutions).filter(se => se.stepId === step.id);
      const completedSteps = stepExecutions.filter(se => se.status === WorkflowStepExecutionStatus.COMPLETED);
      const failedSteps = stepExecutions.filter(se => se.status === WorkflowStepExecutionStatus.FAILED);

      const stepTimes = completedSteps.map(se => se.duration || 0).filter(time => time > 0);
      const averageStepTime = stepTimes.length > 0
        ? stepTimes.reduce((sum, time) => sum + time, 0) / stepTimes.length
        : 0;

      return {
        stepId: step.id,
        stepName: step.name,
        stepType: step.stepType,
        averageExecutionTime: averageStepTime,
        successRate: stepExecutions.length > 0 ? (completedSteps.length / stepExecutions.length) * 100 : 0,
        retryCount: stepExecutions.filter(se => se.attempt > 1).length,
        errorCount: failedSteps.length,
      };
    });

    // Get resource utilization (simplified)
    const resourceUtilization: ResourceUtilization = {
      cpuUsage: Math.random() * 100, // Would be actual metrics
      memoryUsage: Math.random() * 100,
      databaseConnections: Math.floor(Math.random() * 100),
      activeThreads: Math.floor(Math.random() * 50),
      queueDepth: executions.filter(ex => ex.status === WorkflowExecutionStatus.PENDING).length,
    };

    // Get error patterns
    const errorPatterns: ErrorPattern[] = await this.getErrorPatterns(workflowId, timeRange);

    return {
      workflowId,
      workflowName: workflow.name,
      averageExecutionTime,
      minExecutionTime,
      maxExecutionTime,
      successRate,
      stepMetrics,
      resourceUtilization,
      errorPatterns,
    };
  }

  /**
   * Get error patterns for workflow
   */
  private async getErrorPatterns(
    workflowId: string,
    timeRange?: { start: Date; end: Date }
  ): Promise<ErrorPattern[]> {
    const errorLogs = await this.prisma.workflowExecutionLog.findMany({
      where: {
        execution: {
          workflowId,
          ...(timeRange && {
            createdAt: {
              gte: timeRange.start,
              lte: timeRange.end,
            },
          }),
        },
        level: { in: [LogLevel.ERROR, LogLevel.CRITICAL] },
      },
      include: {
        execution: {
          include: {
            stepExecutions: true,
          },
        },
      },
    });

    // Group errors by type and message
    const errorGroups = new Map<string, { count: number; lastOccurrence: Date; affectedSteps: Set<string> }>();

    for (const log of errorLogs) {
      const key = `${log.level}:${log.message}`;
      const existing = errorGroups.get(key);

      if (existing) {
        existing.count++;
        if (log.timestamp > existing.lastOccurrence) {
          existing.lastOccurrence = log.timestamp;
        }
        if (log.source) {
          existing.affectedSteps.add(log.source);
        }
      } else {
        errorGroups.set(key, {
          count: 1,
          lastOccurrence: log.timestamp,
          affectedSteps: new Set(log.source ? [log.source] : []),
        });
      }
    }

    return Array.from(errorGroups.entries()).map(([key, data]) => {
      const [level, message] = key.split(':', 2);
      return {
        errorType: level,
        errorMessage: message,
        frequency: data.count,
        lastOccurrence: data.lastOccurrence,
        affectedSteps: Array.from(data.affectedSteps),
        severity: this.determineErrorSeverity(level, data.count),
      };
    });
  }

  /**
   * Determine error severity based on type and frequency
   */
  private determineErrorSeverity(errorType: string, frequency: number): 'low' | 'medium' | 'high' | 'critical' {
    if (errorType === LogLevel.CRITICAL || frequency > 10) return 'critical';
    if (errorType === LogLevel.ERROR || frequency > 5) return 'high';
    if (frequency > 2) return 'medium';
    return 'low';
  }

  /**
   * Create workflow alert
   */
  async createAlert(alert: Omit<WorkflowAlert, 'id' | 'createdAt'>): Promise<WorkflowAlert> {
    const newAlert: WorkflowAlert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ...alert,
      createdAt: new Date(),
    };

    // In a real implementation, this would be stored in a database
    // For now, we'll just log it
    console.log('Workflow Alert Created:', newAlert);

    // Could also trigger notifications here
    await this.triggerAlertNotifications(newAlert);

    return newAlert;
  }

  /**
   * Trigger alert notifications
   */
  private async triggerAlertNotifications(alert: WorkflowAlert): Promise<void> {
    // This would integrate with notification systems
    console.log(`Alert notification triggered: ${alert.title} - ${alert.severity.toUpperCase()}`);
  }

  /**
   * Get active alerts
   */
  async getActiveAlerts(
    organizationId?: string,
    severity?: WorkflowAlert['severity']
  ): Promise<WorkflowAlert[]> {
    // In a real implementation, this would query an alerts table
    // For now, return empty array
    return [];
  }

  /**
   * Resolve alert
   */
  async resolveAlert(alertId: string, resolvedBy: string): Promise<boolean> {
    // In a real implementation, this would update the alert in database
    console.log(`Alert ${alertId} resolved by ${resolvedBy}`);
    return true;
  }

  /**
   * Create analytics dashboard
   */
  async createDashboard(dashboard: Omit<AnalyticsDashboard, 'id' | 'createdAt' | 'updatedAt'>): Promise<AnalyticsDashboard> {
    const newDashboard: AnalyticsDashboard = {
      id: `dashboard_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ...dashboard,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // In a real implementation, this would be stored in database
    console.log('Dashboard Created:', newDashboard);

    return newDashboard;
  }

  /**
   * Get dashboard data
   */
  async getDashboardData(dashboardId: string): Promise<any> {
    // In a real implementation, this would fetch dashboard configuration and compute widget data
    return {
      dashboardId,
      widgets: [],
      lastUpdated: new Date(),
    };
  }

  /**
   * Get real-time workflow status
   */
  async getRealtimeStatus(organizationId?: string): Promise<any> {
    const [
      runningExecutions,
      pendingExecutions,
      failedExecutions,
      recentErrors,
      systemHealth,
    ] = await Promise.all([
      this.prisma.workflowExecution.count({
        where: {
          ...(organizationId && { organizationId }),
          status: WorkflowExecutionStatus.RUNNING,
        },
      }),
      this.prisma.workflowExecution.count({
        where: {
          ...(organizationId && { organizationId }),
          status: WorkflowExecutionStatus.PENDING,
        },
      }),
      this.prisma.workflowExecution.count({
        where: {
          ...(organizationId && { organizationId }),
          status: WorkflowExecutionStatus.FAILED,
          createdAt: {
            gte: new Date(Date.now() - 60 * 60 * 1000), // Last hour
          },
        },
      }),
      this.prisma.workflowExecutionLog.count({
        where: {
          level: { in: [LogLevel.ERROR, LogLevel.CRITICAL] },
          timestamp: {
            gte: new Date(Date.now() - 5 * 60 * 1000), // Last 5 minutes
          },
        },
      }),
      this.getSystemHealth(),
    ]);

    return {
      runningExecutions,
      pendingExecutions,
      failedExecutions,
      recentErrors,
      systemHealth,
      timestamp: new Date(),
    };
  }

  /**
   * Get system health metrics
   */
  private async getSystemHealth(): Promise<any> {
    // In a real implementation, this would collect actual system metrics
    return {
      cpuUsage: Math.random() * 100,
      memoryUsage: Math.random() * 100,
      diskUsage: Math.random() * 100,
      networkIO: Math.random() * 1000,
      activeConnections: Math.floor(Math.random() * 100),
      responseTime: Math.random() * 100,
    };
  }

  /**
   * Generate performance report
   */
  async generatePerformanceReport(
    workflowId: string,
    timeRange: { start: Date; end: Date }
  ): Promise<any> {
    const [
      workflow,
      metrics,
      performance,
      alerts,
    ] = await Promise.all([
      this.prisma.workflow.findUnique({
        where: { id: workflowId },
      }),
      this.getWorkflowMetrics(undefined, timeRange),
      this.getWorkflowPerformance(workflowId, timeRange),
      this.getActiveAlerts(undefined, 'warning'),
    ]);

    return {
      workflowId,
      workflowName: workflow?.name,
      timeRange,
      summary: {
        totalExecutions: metrics.totalExecutions,
        successRate: metrics.errorRate < 100 ? 100 - metrics.errorRate : 0,
        averageExecutionTime: metrics.averageExecutionTime,
        throughput: metrics.throughput,
      },
      performance,
      alerts: alerts.length,
      recommendations: this.generateRecommendations(performance, metrics),
      generatedAt: new Date(),
    };
  }

  /**
   * Generate recommendations based on metrics
   */
  private generateRecommendations(performance: PerformanceMetrics, metrics: WorkflowMetrics): string[] {
    const recommendations: string[] = [];

    if (metrics.errorRate > 10) {
      recommendations.push('High error rate detected. Consider reviewing error patterns and implementing retry logic.');
    }

    if (metrics.averageExecutionTime > 300000) { // 5 minutes
      recommendations.push('Workflow execution time is high. Consider optimizing steps or parallelizing execution.');
    }

    if (performance.resourceUtilization.cpuUsage > 80) {
      recommendations.push('High CPU usage detected. Consider scaling resources or optimizing workflow steps.');
    }

    if (performance.errorPatterns.some(p => p.severity === 'critical')) {
      recommendations.push('Critical errors detected. Immediate attention required.');
    }

    if (metrics.queuedExecutions > 10) {
      recommendations.push('High queue depth detected. Consider increasing concurrency limits.');
    }

    return recommendations;
  }

  /**
   * Export workflow logs
   */
  async exportWorkflowLogs(
    workflowId: string,
    timeRange: { start: Date; end: Date },
    format: 'json' | 'csv' = 'json'
  ): Promise<any> {
    const logs = await this.prisma.workflowExecutionLog.findMany({
      where: {
        execution: {
          workflowId,
          createdAt: {
            gte: timeRange.start,
            lte: timeRange.end,
          },
        },
      },
      include: {
        execution: {
          select: {
            id: true,
            executionId: true,
            status: true,
            startedAt: true,
            completedAt: true,
          },
        },
      },
      orderBy: { timestamp: 'asc' },
    });

    if (format === 'csv') {
      // Convert to CSV format
      const csvData = logs.map(log => ({
        timestamp: log.timestamp.toISOString(),
        level: log.level,
        message: log.message,
        source: log.source || '',
        executionId: log.execution.executionId,
        status: log.execution.status,
      }));

      return {
        format: 'csv',
        data: csvData,
        filename: `workflow-logs-${workflowId}-${Date.now()}.csv`,
      };
    }

    return {
      format: 'json',
      data: logs,
      filename: `workflow-logs-${workflowId}-${Date.now()}.json`,
    };
  }

  /**
   * Clean up old monitoring data
   */
  async cleanupOldData(retentionDays: number = 30): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    // Delete old execution logs
    await this.prisma.workflowExecutionLog.deleteMany({
      where: {
        timestamp: {
          lt: cutoffDate,
        },
      },
    });

    // Archive old executions
    await this.prisma.workflowExecution.updateMany({
      where: {
        completedAt: {
          lt: cutoffDate,
        },
        status: { in: [WorkflowExecutionStatus.COMPLETED, WorkflowExecutionStatus.FAILED] },
      },
      data: {
        // Mark as archived - would need an archived field in schema
      },
    });

    console.log(`Cleaned up monitoring data older than ${retentionDays} days`);
  }
}