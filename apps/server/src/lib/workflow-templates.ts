import { PrismaClient } from "../../prisma/generated/client";
import { WorkflowEngine, WorkflowContext } from "./workflow-engine";
import { WorkflowStepType, WorkflowTriggerType, TemplateVersionStatus } from "../../prisma/generated/client";

export interface WorkflowTemplateConfig {
  name: string;
  description?: string;
  organizationId?: string;
  triggerType: WorkflowTriggerType;
  category: string;
  priority: string;
  tags: string[];
  config: Record<string, any>;
  schema?: Record<string, any>;
  isPublic: boolean;
  isSystem: boolean;
  steps: WorkflowStepTemplate[];
  variables: WorkflowVariableTemplate[];
  triggers: WorkflowTriggerTemplate[];
}

export interface WorkflowStepTemplate {
  name: string;
  description?: string;
  stepType: WorkflowStepType;
  order: number;
  config: Record<string, any>;
  conditions?: Record<string, any>;
  retryPolicy?: Record<string, any>;
  timeout: number;
  isRequired: boolean;
  isActive: boolean;
}

export interface WorkflowVariableTemplate {
  name: string;
  description?: string;
  type: string;
  defaultValue?: any;
  isRequired: boolean;
  isSecret: boolean;
  validationRules?: Record<string, any>;
  isActive: boolean;
}

export interface WorkflowTriggerTemplate {
  triggerType: WorkflowTriggerType;
  config: Record<string, any>;
  isActive: boolean;
  scheduleExpression?: string;
  timezone?: string;
  webhookUrl?: string;
  webhookSecret?: string;
  webhookMethod?: string;
  eventType?: string;
  eventSource?: string;
}

export interface TemplateCustomization {
  templateId: string;
  customName?: string;
  customDescription?: string;
  customConfig?: Record<string, any>;
  customSteps?: WorkflowStepTemplate[];
  customVariables?: WorkflowVariableTemplate[];
  customTriggers?: WorkflowTriggerTemplate[];
  organizationId?: string;
}

export class WorkflowTemplateService {
  constructor(
    private prisma: PrismaClient,
    private workflowEngine: WorkflowEngine
  ) {}

  /**
   * Create a new workflow template
   */
  async createTemplate(config: WorkflowTemplateConfig): Promise<any> {
    try {
      // Validate template configuration
      await this.validateTemplateConfig(config);

      // Create template
      const template = await this.prisma.workflowTemplate.create({
        data: {
          organizationId: config.organizationId,
          name: config.name,
          description: config.description,
          triggerType: config.triggerType,
          config: config.config,
          schema: config.schema,
          category: config.category as any,
          tags: config.tags,
          isActive: true,
          isPublic: config.isPublic,
          isSystem: config.isSystem,
          createdBy: 'system', // This would come from context
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      // Create initial version
      const version = await this.prisma.workflowTemplateVersion.create({
        data: {
          templateId: template.id,
          version: '1.0.0',
          config: config.config,
          schema: config.schema,
          status: TemplateVersionStatus.PUBLISHED,
          isActive: true,
          createdBy: 'system',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      // Create workflow steps
      for (const stepConfig of config.steps) {
        await this.prisma.workflowStep.create({
          data: {
            workflowId: template.id, // Template acts as workflow for steps
            name: stepConfig.name,
            description: stepConfig.description,
            stepType: stepConfig.stepType,
            order: stepConfig.order,
            config: stepConfig.config,
            conditions: stepConfig.conditions,
            retryPolicy: stepConfig.retryPolicy,
            timeout: stepConfig.timeout,
            isActive: stepConfig.isActive,
            isRequired: stepConfig.isRequired,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      // Create workflow variables
      for (const variableConfig of config.variables) {
        await this.prisma.workflowVariable.create({
          data: {
            workflowId: template.id,
            name: variableConfig.name,
            description: variableConfig.description,
            type: variableConfig.type as any,
            defaultValue: variableConfig.defaultValue,
            isRequired: variableConfig.isRequired,
            isSecret: variableConfig.isSecret,
            validationRules: variableConfig.validationRules,
            isActive: variableConfig.isActive,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      // Create workflow triggers
      for (const triggerConfig of config.triggers) {
        await this.prisma.workflowTrigger.create({
          data: {
            workflowId: template.id,
            triggerType: triggerConfig.triggerType,
            config: triggerConfig.config,
            isActive: triggerConfig.isActive,
            scheduleExpression: triggerConfig.scheduleExpression,
            timezone: triggerConfig.timezone,
            webhookUrl: triggerConfig.webhookUrl,
            webhookSecret: triggerConfig.webhookSecret,
            webhookMethod: triggerConfig.webhookMethod,
            eventType: triggerConfig.eventType,
            eventSource: triggerConfig.eventSource,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      return { template, version };
    } catch (error) {
      console.error('Template creation failed:', error);
      throw new Error(`Failed to create template: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Create a customized workflow from template
   */
  async createFromTemplate(customization: TemplateCustomization): Promise<any> {
    try {
      // Get template
      const template = await this.prisma.workflowTemplate.findUnique({
        where: { id: customization.templateId },
        include: {
          steps: true,
          variables: true,
          triggers: true,
        },
      });

      if (!template) {
        throw new Error(`Template ${customization.templateId} not found`);
      }

      // Create customized workflow
      const workflow = await this.prisma.workflow.create({
        data: {
          organizationId: customization.organizationId,
          name: customization.customName || template.name,
          description: customization.customDescription || template.description,
          triggerType: template.triggerType,
          config: customization.customConfig || template.config,
          category: template.category,
          priority: template.priority,
          tags: template.tags,
          status: 'DRAFT',
          isActive: false,
          templateId: template.id,
          createdBy: 'system', // This would come from context
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      // Create customized steps
      const stepsToCreate = customization.customSteps || template.steps;
      for (const step of stepsToCreate) {
        await this.prisma.workflowStep.create({
          data: {
            workflowId: workflow.id,
            name: step.name,
            description: step.description,
            stepType: step.stepType,
            order: step.order,
            config: step.config,
            conditions: step.conditions,
            retryPolicy: step.retryPolicy,
            timeout: step.timeout,
            isActive: step.isActive,
            isRequired: step.isRequired,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      // Create customized variables
      const variablesToCreate = customization.customVariables || template.variables;
      for (const variable of variablesToCreate) {
        await this.prisma.workflowVariable.create({
          data: {
            workflowId: workflow.id,
            name: variable.name,
            description: variable.description,
            type: variable.type as any,
            defaultValue: variable.defaultValue,
            isRequired: variable.isRequired,
            isSecret: variable.isSecret,
            validationRules: variable.validationRules,
            isActive: variable.isActive,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      // Create customized triggers
      const triggersToCreate = customization.customTriggers || template.triggers;
      for (const trigger of triggersToCreate) {
        await this.prisma.workflowTrigger.create({
          data: {
            workflowId: workflow.id,
            triggerType: trigger.triggerType,
            config: trigger.config,
            isActive: trigger.isActive,
            scheduleExpression: trigger.scheduleExpression,
            timezone: trigger.timezone,
            webhookUrl: trigger.webhookUrl,
            webhookSecret: trigger.webhookSecret,
            webhookMethod: trigger.webhookMethod,
            eventType: trigger.eventType,
            eventSource: trigger.eventSource,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }

      return workflow;
    } catch (error) {
      console.error('Template customization failed:', error);
      throw new Error(`Failed to create workflow from template: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Update template version
   */
  async updateTemplateVersion(templateId: string, version: string, changes: Partial<WorkflowTemplateConfig>): Promise<any> {
    try {
      // Get current template
      const template = await this.prisma.workflowTemplate.findUnique({
        where: { id: templateId },
        include: {
          versions: {
            where: { isActive: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });

      if (!template) {
        throw new Error(`Template ${templateId} not found`);
      }

      // Create new version
      const newVersion = await this.prisma.workflowTemplateVersion.create({
        data: {
          templateId,
          version,
          config: changes.config || template.config,
          schema: changes.schema || template.schema,
          status: TemplateVersionStatus.DRAFT,
          isActive: false,
          createdBy: 'system', // This would come from context
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      // Update template
      const updatedTemplate = await this.prisma.workflowTemplate.update({
        where: { id: templateId },
        data: {
          name: changes.name || template.name,
          description: changes.description || template.description,
          config: changes.config || template.config,
          schema: changes.schema || template.schema,
          category: changes.category as any || template.category,
          tags: changes.tags || template.tags,
          isPublic: changes.isPublic !== undefined ? changes.isPublic : template.isPublic,
          updatedAt: new Date(),
        },
      });

      // Update steps if provided
      if (changes.steps) {
        // Delete existing steps
        await this.prisma.workflowStep.deleteMany({
          where: { workflowId: templateId },
        });

        // Create new steps
        for (const step of changes.steps) {
          await this.prisma.workflowStep.create({
            data: {
              workflowId: templateId,
              name: step.name,
              description: step.description,
              stepType: step.stepType,
              order: step.order,
              config: step.config,
              conditions: step.conditions,
              retryPolicy: step.retryPolicy,
              timeout: step.timeout,
              isActive: step.isActive,
              isRequired: step.isRequired,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
        }
      }

      // Update variables if provided
      if (changes.variables) {
        // Delete existing variables
        await this.prisma.workflowVariable.deleteMany({
          where: { workflowId: templateId },
        });

        // Create new variables
        for (const variable of changes.variables) {
          await this.prisma.workflowVariable.create({
            data: {
              workflowId: templateId,
              name: variable.name,
              description: variable.description,
              type: variable.type as any,
              defaultValue: variable.defaultValue,
              isRequired: variable.isRequired,
              isSecret: variable.isSecret,
              validationRules: variable.validationRules,
              isActive: variable.isActive,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
        }
      }

      // Update triggers if provided
      if (changes.triggers) {
        // Delete existing triggers
        await this.prisma.workflowTrigger.deleteMany({
          where: { workflowId: templateId },
        });

        // Create new triggers
        for (const trigger of changes.triggers) {
          await this.prisma.workflowTrigger.create({
            data: {
              workflowId: templateId,
              triggerType: trigger.triggerType,
              config: trigger.config,
              isActive: trigger.isActive,
              scheduleExpression: trigger.scheduleExpression,
              timezone: trigger.timezone,
              webhookUrl: trigger.webhookUrl,
              webhookSecret: trigger.webhookSecret,
              webhookMethod: trigger.webhookMethod,
              eventType: trigger.eventType,
              eventSource: trigger.eventSource,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
        }
      }

      return { template: updatedTemplate, version: newVersion };
    } catch (error) {
      console.error('Template update failed:', error);
      throw new Error(`Failed to update template: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Publish template version
   */
  async publishTemplateVersion(templateId: string, version: string): Promise<boolean> {
    try {
      // Deactivate current active version
      await this.prisma.workflowTemplateVersion.updateMany({
        where: { templateId, isActive: true },
        data: { isActive: false },
      });

      // Activate new version
      await this.prisma.workflowTemplateVersion.update({
        where: { templateId, version },
        data: {
          status: TemplateVersionStatus.PUBLISHED,
          isActive: true,
        },
      });

      return true;
    } catch (error) {
      console.error('Template version publish failed:', error);
      return false;
    }
  }

  /**
   * Get template with all components
   */
  async getTemplate(templateId: string): Promise<any> {
    const template = await this.prisma.workflowTemplate.findUnique({
      where: { id: templateId },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        createdByUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        versions: {
          orderBy: { createdAt: 'desc' },
        },
        steps: {
          orderBy: { order: 'asc' },
        },
        variables: {
          where: { isActive: true },
        },
        triggers: {
          where: { isActive: true },
        },
        _count: {
          select: {
            workflows: true,
          },
        },
      },
    });

    return template;
  }

  /**
   * Get all templates with filtering
   */
  async getTemplates(filters: {
    organizationId?: string;
    category?: string;
    isPublic?: boolean;
    isSystem?: boolean;
    tags?: string[];
    limit?: number;
    offset?: number;
  }): Promise<any> {
    const where: any = {};

    if (filters.organizationId) {
      where.organizationId = filters.organizationId;
    }

    if (filters.category) {
      where.category = filters.category;
    }

    if (filters.isPublic !== undefined) {
      where.isPublic = filters.isPublic;
    }

    if (filters.isSystem !== undefined) {
      where.isSystem = filters.isSystem;
    }

    if (filters.tags && filters.tags.length > 0) {
      where.tags = {
        hasEvery: filters.tags,
      };
    }

    const [templates, total] = await Promise.all([
      this.prisma.workflowTemplate.findMany({
        where: {
          ...where,
          isActive: true,
        },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
          createdByUser: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          _count: {
            select: {
              workflows: true,
            },
          },
        },
        take: filters.limit || 20,
        skip: filters.offset || 0,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.workflowTemplate.count({
        where: {
          ...where,
          isActive: true,
        },
      }),
    ]);

    return {
      templates,
      total,
      hasMore: (filters.offset || 0) + (filters.limit || 20) < total,
    };
  }

  /**
   * Delete template
   */
  async deleteTemplate(templateId: string): Promise<boolean> {
    try {
      // Check if template is being used
      const usageCount = await this.prisma.workflow.count({
        where: { templateId },
      });

      if (usageCount > 0) {
        throw new Error(`Cannot delete template that is being used by ${usageCount} workflows`);
      }

      // Soft delete template
      await this.prisma.workflowTemplate.update({
        where: { id: templateId },
        data: {
          isActive: false,
          updatedAt: new Date(),
        },
      });

      return true;
    } catch (error) {
      console.error('Template deletion failed:', error);
      return false;
    }
  }

  /**
   * Validate template configuration
   */
  private async validateTemplateConfig(config: WorkflowTemplateConfig): Promise<void> {
    // Validate required fields
    if (!config.name || config.name.trim().length === 0) {
      throw new Error('Template name is required');
    }

    if (!config.steps || config.steps.length === 0) {
      throw new Error('Template must have at least one step');
    }

    // Validate step order
    const orders = config.steps.map(s => s.order);
    if (orders.length !== new Set(orders).size) {
      throw new Error('Step orders must be unique');
    }

    // Validate variable names
    const variableNames = config.variables.map(v => v.name);
    if (variableNames.length !== new Set(variableNames).size) {
      throw new Error('Variable names must be unique');
    }

    // Additional validation logic would go here
  }

  /**
   * Get template usage statistics
   */
  async getTemplateUsageStats(templateId: string): Promise<any> {
    const template = await this.prisma.workflowTemplate.findUnique({
      where: { id: templateId },
      include: {
        workflows: {
          include: {
            executions: {
              select: {
                id: true,
                status: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });

    if (!template) {
      throw new Error(`Template ${templateId} not found`);
    }

    const totalWorkflows = template.workflows.length;
    const totalExecutions = template.workflows.reduce((sum, w) => sum + w.executions.length, 0);
    const successfulExecutions = template.workflows.reduce((sum, w) =>
      sum + w.executions.filter(e => e.status === 'COMPLETED').length, 0
    );

    return {
      templateId,
      templateName: template.name,
      totalWorkflows,
      totalExecutions,
      successfulExecutions,
      successRate: totalExecutions > 0 ? (successfulExecutions / totalExecutions) * 100 : 0,
    };
  }

  /**
   * Clone template
   */
  async cloneTemplate(templateId: string, newName: string, organizationId?: string): Promise<any> {
    const template = await this.getTemplate(templateId);

    if (!template) {
      throw new Error(`Template ${templateId} not found`);
    }

    const clonedConfig: WorkflowTemplateConfig = {
      name: newName,
      description: `Cloned from ${template.name}`,
      organizationId,
      triggerType: template.triggerType,
      category: template.category,
      priority: template.priority,
      tags: [...template.tags, 'cloned'],
      config: template.config,
      schema: template.schema,
      isPublic: false,
      isSystem: false,
      steps: template.steps.map(s => ({
        name: s.name,
        description: s.description,
        stepType: s.stepType,
        order: s.order,
        config: s.config,
        conditions: s.conditions,
        retryPolicy: s.retryPolicy,
        timeout: s.timeout,
        isRequired: s.isRequired,
        isActive: s.isActive,
      })),
      variables: template.variables.map(v => ({
        name: v.name,
        description: v.description,
        type: v.type,
        defaultValue: v.defaultValue,
        isRequired: v.isRequired,
        isSecret: v.isSecret,
        validationRules: v.validationRules,
        isActive: v.isActive,
      })),
      triggers: template.triggers.map(t => ({
        triggerType: t.triggerType,
        config: t.config,
        isActive: t.isActive,
        scheduleExpression: t.scheduleExpression,
        timezone: t.timezone,
        webhookUrl: t.webhookUrl,
        webhookSecret: t.webhookSecret,
        webhookMethod: t.webhookMethod,
        eventType: t.eventType,
        eventSource: t.eventSource,
      })),
    };

    return this.createTemplate(clonedConfig);
  }
}