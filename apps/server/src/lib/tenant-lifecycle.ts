import { PrismaClient } from "../../prisma/generated/client";
import { WorkflowEngine, WorkflowContext } from "./workflow-engine";
import { WorkflowStepType, WorkflowTriggerType, OrganizationStatus } from "../../prisma/generated/client";

export interface TenantLifecycleEvent {
  organizationId: string;
  eventType: 'activate' | 'deactivate' | 'suspend' | 'terminate' | 'scale_up' | 'scale_down' | 'maintenance';
  reason?: string;
  metadata?: Record<string, any>;
  scheduledFor?: Date;
  triggeredBy: string;
}

export interface TenantScalingConfig {
  organizationId: string;
  targetTier: 'free' | 'pro' | 'enterprise';
  maxUsers: number;
  maxTeams: number;
  features: string[];
  immediate: boolean;
  scheduledFor?: Date;
  triggeredBy: string;
}

export interface TenantMaintenanceWindow {
  organizationId: string;
  startTime: Date;
  endTime: Date;
  description: string;
  notifyUsers: boolean;
  createdBy: string;
}

export class TenantLifecycleService {
  constructor(
    private prisma: PrismaClient,
    private workflowEngine: WorkflowEngine
  ) {}

  /**
   * Activate a tenant
   */
  async activateTenant(event: TenantLifecycleEvent): Promise<boolean> {
    try {
      const organization = await this.prisma.organization.findUnique({
        where: { id: event.organizationId },
      });

      if (!organization) {
        throw new Error(`Organization ${event.organizationId} not found`);
      }

      if (organization.status === OrganizationStatus.ACTIVE) {
        throw new Error(`Organization ${event.organizationId} is already active`);
      }

      // Update organization status
      await this.prisma.organization.update({
        where: { id: event.organizationId },
        data: {
          status: OrganizationStatus.ACTIVE,
          isActive: true,
          updatedAt: new Date(),
        },
      });

      // Create activation workflow
      await this.createActivationWorkflow(event.organizationId);

      // Log activation event
      await this.logLifecycleEvent(event, 'activated');

      return true;
    } catch (error) {
      console.error('Tenant activation failed:', error);
      await this.logLifecycleEvent(event, 'activation_failed', error instanceof Error ? error.message : 'Unknown error');
      return false;
    }
  }

  /**
   * Deactivate a tenant
   */
  async deactivateTenant(event: TenantLifecycleEvent): Promise<boolean> {
    try {
      const organization = await this.prisma.organization.findUnique({
        where: { id: event.organizationId },
      });

      if (!organization) {
        throw new Error(`Organization ${event.organizationId} not found`);
      }

      if (organization.status !== OrganizationStatus.ACTIVE) {
        throw new Error(`Organization ${event.organizationId} is not active`);
      }

      // Update organization status
      await this.prisma.organization.update({
        where: { id: event.organizationId },
        data: {
          status: OrganizationStatus.SUSPENDED,
          isActive: false,
          updatedAt: new Date(),
        },
      });

      // Create deactivation workflow
      await this.createDeactivationWorkflow(event.organizationId);

      // Log deactivation event
      await this.logLifecycleEvent(event, 'deactivated');

      return true;
    } catch (error) {
      console.error('Tenant deactivation failed:', error);
      await this.logLifecycleEvent(event, 'deactivation_failed', error instanceof Error ? error.message : 'Unknown error');
      return false;
    }
  }

  /**
   * Suspend a tenant
   */
  async suspendTenant(event: TenantLifecycleEvent): Promise<boolean> {
    try {
      const organization = await this.prisma.organization.findUnique({
        where: { id: event.organizationId },
      });

      if (!organization) {
        throw new Error(`Organization ${event.organizationId} not found`);
      }

      // Update organization status
      await this.prisma.organization.update({
        where: { id: event.organizationId },
        data: {
          status: OrganizationStatus.SUSPENDED,
          isActive: false,
          suspendedAt: new Date(),
          updatedAt: new Date(),
        },
      });

      // Create suspension workflow
      await this.createSuspensionWorkflow(event.organizationId, event.reason || 'Administrative suspension');

      // Log suspension event
      await this.logLifecycleEvent(event, 'suspended');

      return true;
    } catch (error) {
      console.error('Tenant suspension failed:', error);
      await this.logLifecycleEvent(event, 'suspension_failed', error instanceof Error ? error.message : 'Unknown error');
      return false;
    }
  }

  /**
   * Terminate a tenant
   */
  async terminateTenant(event: TenantLifecycleEvent): Promise<boolean> {
    try {
      const organization = await this.prisma.organization.findUnique({
        where: { id: event.organizationId },
      });

      if (!organization) {
        throw new Error(`Organization ${event.organizationId} not found`);
      }

      // Create termination workflow
      await this.createTerminationWorkflow(event.organizationId, event.reason || 'Administrative termination');

      // Update organization status
      await this.prisma.organization.update({
        where: { id: event.organizationId },
        data: {
          status: OrganizationStatus.DELETED,
          isActive: false,
          deletedAt: new Date(),
          updatedAt: new Date(),
        },
      });

      // Log termination event
      await this.logLifecycleEvent(event, 'terminated');

      return true;
    } catch (error) {
      console.error('Tenant termination failed:', error);
      await this.logLifecycleEvent(event, 'termination_failed', error instanceof Error ? error.message : 'Unknown error');
      return false;
    }
  }

  /**
   * Scale tenant resources
   */
  async scaleTenant(config: TenantScalingConfig): Promise<boolean> {
    try {
      const organization = await this.prisma.organization.findUnique({
        where: { id: config.organizationId },
      });

      if (!organization) {
        throw new Error(`Organization ${config.organizationId} not found`);
      }

      if (config.immediate) {
        // Immediate scaling
        await this.prisma.organization.update({
          where: { id: config.organizationId },
          data: {
            subscriptionTier: config.targetTier,
            maxUsers: config.maxUsers,
            maxTeams: config.maxTeams,
            settings: {
              ...organization.settings,
              features: config.features,
            },
            updatedAt: new Date(),
          },
        });

        // Create immediate scaling workflow
        await this.createImmediateScalingWorkflow(config);
      } else {
        // Scheduled scaling
        await this.createScheduledScalingWorkflow(config);
      }

      // Log scaling event
      await this.logScalingEvent(config, 'scaling_initiated');

      return true;
    } catch (error) {
      console.error('Tenant scaling failed:', error);
      await this.logScalingEvent(config, 'scaling_failed', error instanceof Error ? error.message : 'Unknown error');
      return false;
    }
  }

  /**
   * Schedule maintenance window
   */
  async scheduleMaintenance(window: TenantMaintenanceWindow): Promise<boolean> {
    try {
      // Create maintenance workflow
      await this.createMaintenanceWorkflow(window);

      // Log maintenance scheduling
      await this.logMaintenanceEvent(window, 'scheduled');

      return true;
    } catch (error) {
      console.error('Maintenance scheduling failed:', error);
      await this.logMaintenanceEvent(window, 'scheduling_failed', error instanceof Error ? error.message : 'Unknown error');
      return false;
    }
  }

  /**
   * Get tenant lifecycle history
   */
  async getLifecycleHistory(organizationId: string): Promise<any[]> {
    // This would return audit logs related to tenant lifecycle events
    const logs = await this.prisma.auditLog.findMany({
      where: {
        resourceType: 'Organization',
        resourceId: organizationId,
        event: {
          category: 'ORGANIZATION_MANAGEMENT',
        },
      },
      include: {
        event: true,
      },
      orderBy: { timestamp: 'desc' },
    });

    return logs;
  }

  /**
   * Get tenant health status
   */
  async getTenantHealth(organizationId: string): Promise<any> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: {
        _count: {
          select: {
            users: true,
            teams: true,
            roles: true,
            integrations: true,
          },
        },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        usageMetrics: {
          orderBy: { recordedAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!organization) {
      throw new Error(`Organization ${organizationId} not found`);
    }

    // Calculate health metrics
    const userUtilization = organization.maxUsers > 0 ? (organization._count.users / organization.maxUsers) * 100 : 0;
    const teamUtilization = organization.maxTeams > 0 ? (organization._count.teams / organization.maxTeams) * 100 : 0;

    const recentActivity = organization.usageMetrics.length > 0 ?
      organization.usageMetrics[0].recordedAt : organization.updatedAt;

    const healthScore = this.calculateHealthScore({
      userUtilization,
      teamUtilization,
      hasActiveSubscription: organization.subscriptions.length > 0,
      lastActivity: recentActivity,
      status: organization.status,
    });

    return {
      organization,
      health: {
        score: healthScore,
        status: this.getHealthStatus(healthScore),
        metrics: {
          userUtilization,
          teamUtilization,
          activeUsers: organization._count.users,
          activeTeams: organization._count.teams,
          integrations: organization._count.integrations,
        },
        lastActivity: recentActivity,
      },
    };
  }

  /**
   * Create activation workflow
   */
  private async createActivationWorkflow(organizationId: string): Promise<void> {
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId,
        name: 'Tenant Activation',
        description: 'Automated tenant activation workflow',
        triggerType: WorkflowTriggerType.MANUAL,
        config: {
          steps: [
            { name: 'Enable User Access', type: 'user_access', order: 1 },
            { name: 'Activate Integrations', type: 'integration_activation', order: 2 },
            { name: 'Send Welcome Notification', type: 'welcome_notification', order: 3 },
          ],
        },
        category: 'TENANT_LIFECYCLE',
        priority: 'HIGH',
        status: 'ACTIVE',
        isActive: true,
        createdBy: 'system',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create workflow steps
    const steps = [
      {
        workflowId: workflow.id,
        name: 'Enable User Access',
        description: 'Enable user access to the tenant',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 1,
        config: { operation: 'enable_user_access' },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Activate Integrations',
        description: 'Activate tenant integrations',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 2,
        config: { operation: 'activate_integrations' },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Send Welcome Notification',
        description: 'Send welcome notification to tenant admin',
        stepType: WorkflowStepType.NOTIFICATION,
        order: 3,
        config: { operation: 'send_welcome_notification' },
        isActive: true,
        isRequired: true,
      },
    ];

    for (const stepData of steps) {
      await this.prisma.workflowStep.create({ data: stepData });
    }
  }

  /**
   * Create deactivation workflow
   */
  private async createDeactivationWorkflow(organizationId: string): Promise<void> {
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId,
        name: 'Tenant Deactivation',
        description: 'Automated tenant deactivation workflow',
        triggerType: WorkflowTriggerType.MANUAL,
        config: {
          steps: [
            { name: 'Notify Users', type: 'user_notification', order: 1 },
            { name: 'Deactivate Integrations', type: 'integration_deactivation', order: 2 },
            { name: 'Restrict Access', type: 'access_restriction', order: 3 },
          ],
        },
        category: 'TENANT_LIFECYCLE',
        priority: 'HIGH',
        status: 'ACTIVE',
        isActive: true,
        createdBy: 'system',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create workflow steps
    const steps = [
      {
        workflowId: workflow.id,
        name: 'Notify Users',
        description: 'Notify users about deactivation',
        stepType: WorkflowStepType.NOTIFICATION,
        order: 1,
        config: { operation: 'notify_users' },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Deactivate Integrations',
        description: 'Deactivate tenant integrations',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 2,
        config: { operation: 'deactivate_integrations' },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Restrict Access',
        description: 'Restrict user access to tenant',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 3,
        config: { operation: 'restrict_access' },
        isActive: true,
        isRequired: true,
      },
    ];

    for (const stepData of steps) {
      await this.prisma.workflowStep.create({ data: stepData });
    }
  }

  /**
   * Create suspension workflow
   */
  private async createSuspensionWorkflow(organizationId: string, reason: string): Promise<void> {
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId,
        name: 'Tenant Suspension',
        description: 'Automated tenant suspension workflow',
        triggerType: WorkflowTriggerType.MANUAL,
        config: {
          steps: [
            { name: 'Immediate Access Restriction', type: 'immediate_restriction', order: 1 },
            { name: 'User Notification', type: 'suspension_notification', order: 2 },
            { name: 'Integration Suspension', type: 'integration_suspension', order: 3 },
          ],
        },
        category: 'TENANT_LIFECYCLE',
        priority: 'CRITICAL',
        status: 'ACTIVE',
        isActive: true,
        createdBy: 'system',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create workflow steps
    const steps = [
      {
        workflowId: workflow.id,
        name: 'Immediate Access Restriction',
        description: 'Immediately restrict access to tenant',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 1,
        config: { operation: 'immediate_access_restriction', reason },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'User Notification',
        description: 'Notify users about suspension',
        stepType: WorkflowStepType.NOTIFICATION,
        order: 2,
        config: { operation: 'suspension_notification', reason },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Integration Suspension',
        description: 'Suspend tenant integrations',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 3,
        config: { operation: 'suspend_integrations', reason },
        isActive: true,
        isRequired: true,
      },
    ];

    for (const stepData of steps) {
      await this.prisma.workflowStep.create({ data: stepData });
    }
  }

  /**
   * Create termination workflow
   */
  private async createTerminationWorkflow(organizationId: string, reason: string): Promise<void> {
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId,
        name: 'Tenant Termination',
        description: 'Automated tenant termination workflow',
        triggerType: WorkflowTriggerType.MANUAL,
        config: {
          steps: [
            { name: 'Data Export', type: 'data_export', order: 1 },
            { name: 'User Notification', type: 'termination_notification', order: 2 },
            { name: 'Resource Cleanup', type: 'resource_cleanup', order: 3 },
            { name: 'Final Deletion', type: 'final_deletion', order: 4 },
          ],
        },
        category: 'TENANT_LIFECYCLE',
        priority: 'CRITICAL',
        status: 'ACTIVE',
        isActive: true,
        createdBy: 'system',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create workflow steps
    const steps = [
      {
        workflowId: workflow.id,
        name: 'Data Export',
        description: 'Export tenant data for compliance',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 1,
        config: { operation: 'export_data', reason },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'User Notification',
        description: 'Notify users about termination',
        stepType: WorkflowStepType.NOTIFICATION,
        order: 2,
        config: { operation: 'termination_notification', reason },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Resource Cleanup',
        description: 'Clean up tenant resources',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 3,
        config: { operation: 'cleanup_resources', reason },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Final Deletion',
        description: 'Final deletion of tenant',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 4,
        config: { operation: 'final_deletion', reason },
        isActive: true,
        isRequired: true,
      },
    ];

    for (const stepData of steps) {
      await this.prisma.workflowStep.create({ data: stepData });
    }
  }

  /**
   * Create immediate scaling workflow
   */
  private async createImmediateScalingWorkflow(config: TenantScalingConfig): Promise<void> {
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId: config.organizationId,
        name: 'Immediate Tenant Scaling',
        description: 'Immediate tenant scaling workflow',
        triggerType: WorkflowTriggerType.MANUAL,
        config: {
          steps: [
            { name: 'Update Subscription', type: 'subscription_update', order: 1 },
            { name: 'Scale Resources', type: 'resource_scaling', order: 2 },
            { name: 'Update Features', type: 'feature_update', order: 3 },
          ],
        },
        category: 'TENANT_LIFECYCLE',
        priority: 'HIGH',
        status: 'ACTIVE',
        isActive: true,
        createdBy: config.triggeredBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create workflow steps
    const steps = [
      {
        workflowId: workflow.id,
        name: 'Update Subscription',
        description: 'Update tenant subscription tier',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 1,
        config: { operation: 'update_subscription', targetTier: config.targetTier },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Scale Resources',
        description: 'Scale tenant resources',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 2,
        config: { operation: 'scale_resources', maxUsers: config.maxUsers, maxTeams: config.maxTeams },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Update Features',
        description: 'Update tenant features',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 3,
        config: { operation: 'update_features', features: config.features },
        isActive: true,
        isRequired: true,
      },
    ];

    for (const stepData of steps) {
      await this.prisma.workflowStep.create({ data: stepData });
    }
  }

  /**
   * Create scheduled scaling workflow
   */
  private async createScheduledScalingWorkflow(config: TenantScalingConfig): Promise<void> {
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId: config.organizationId,
        name: 'Scheduled Tenant Scaling',
        description: 'Scheduled tenant scaling workflow',
        triggerType: WorkflowTriggerType.SCHEDULED,
        config: {
          steps: [
            { name: 'Prepare Scaling', type: 'prepare_scaling', order: 1 },
            { name: 'Execute Scaling', type: 'execute_scaling', order: 2 },
            { name: 'Verify Scaling', type: 'verify_scaling', order: 3 },
          ],
        },
        category: 'TENANT_LIFECYCLE',
        priority: 'MEDIUM',
        status: 'ACTIVE',
        isActive: true,
        createdBy: config.triggeredBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create workflow steps
    const steps = [
      {
        workflowId: workflow.id,
        name: 'Prepare Scaling',
        description: 'Prepare for tenant scaling',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 1,
        config: { operation: 'prepare_scaling', targetTier: config.targetTier },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Execute Scaling',
        description: 'Execute tenant scaling',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 2,
        config: { operation: 'execute_scaling', config },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Verify Scaling',
        description: 'Verify scaling completion',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 3,
        config: { operation: 'verify_scaling', config },
        isActive: true,
        isRequired: true,
      },
    ];

    for (const stepData of steps) {
      await this.prisma.workflowStep.create({ data: stepData });
    }
  }

  /**
   * Create maintenance workflow
   */
  private async createMaintenanceWorkflow(window: TenantMaintenanceWindow): Promise<void> {
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId: window.organizationId,
        name: 'Scheduled Maintenance',
        description: 'Scheduled maintenance workflow',
        triggerType: WorkflowTriggerType.SCHEDULED,
        config: {
          steps: [
            { name: 'Notify Users', type: 'maintenance_notification', order: 1 },
            { name: 'Prepare Maintenance', type: 'maintenance_preparation', order: 2 },
            { name: 'Execute Maintenance', type: 'maintenance_execution', order: 3 },
            { name: 'Restore Services', type: 'service_restoration', order: 4 },
          ],
        },
        category: 'TENANT_LIFECYCLE',
        priority: 'HIGH',
        status: 'ACTIVE',
        isActive: true,
        createdBy: window.createdBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create workflow steps
    const steps = [
      {
        workflowId: workflow.id,
        name: 'Notify Users',
        description: 'Notify users about maintenance',
        stepType: WorkflowStepType.NOTIFICATION,
        order: 1,
        config: { operation: 'notify_maintenance', window },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Prepare Maintenance',
        description: 'Prepare for maintenance',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 2,
        config: { operation: 'prepare_maintenance', window },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Execute Maintenance',
        description: 'Execute maintenance tasks',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 3,
        config: { operation: 'execute_maintenance', window },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: 'Restore Services',
        description: 'Restore services after maintenance',
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 4,
        config: { operation: 'restore_services', window },
        isActive: true,
        isRequired: true,
      },
    ];

    for (const stepData of steps) {
      await this.prisma.workflowStep.create({ data: stepData });
    }
  }

  /**
   * Log lifecycle events
   */
  private async logLifecycleEvent(event: TenantLifecycleEvent, status: string, error?: string): Promise<void> {
    // This would create audit log entries for lifecycle events
    console.log(`Tenant lifecycle event: ${event.eventType} - ${status}`, {
      organizationId: event.organizationId,
      triggeredBy: event.triggeredBy,
      reason: event.reason,
      error,
    });
  }

  /**
   * Log scaling events
   */
  private async logScalingEvent(config: TenantScalingConfig, status: string, error?: string): Promise<void> {
    console.log(`Tenant scaling event: ${config.targetTier} - ${status}`, {
      organizationId: config.organizationId,
      triggeredBy: config.triggeredBy,
      immediate: config.immediate,
      error,
    });
  }

  /**
   * Log maintenance events
   */
  private async logMaintenanceEvent(window: TenantMaintenanceWindow, status: string, error?: string): Promise<void> {
    console.log(`Maintenance event: ${status}`, {
      organizationId: window.organizationId,
      startTime: window.startTime,
      endTime: window.endTime,
      createdBy: window.createdBy,
      error,
    });
  }

  /**
   * Calculate health score
   */
  private calculateHealthScore(metrics: any): number {
    let score = 100;

    // Reduce score based on utilization
    if (metrics.userUtilization > 90) score -= 30;
    else if (metrics.userUtilization > 70) score -= 15;

    if (metrics.teamUtilization > 90) score -= 20;
    else if (metrics.teamUtilization > 70) score -= 10;

    // Reduce score if no active subscription
    if (!metrics.hasActiveSubscription) score -= 20;

    // Reduce score based on inactivity
    const daysSinceActivity = Math.floor((Date.now() - metrics.lastActivity.getTime()) / (1000 * 60 * 60 * 24));
    if (daysSinceActivity > 30) score -= 20;
    else if (daysSinceActivity > 7) score -= 10;

    // Reduce score if suspended
    if (metrics.status === OrganizationStatus.SUSPENDED) score -= 50;

    return Math.max(0, score);
  }

  /**
   * Get health status based on score
   */
  private getHealthStatus(score: number): 'healthy' | 'warning' | 'critical' {
    if (score >= 70) return 'healthy';
    if (score >= 40) return 'warning';
    return 'critical';
  }
}