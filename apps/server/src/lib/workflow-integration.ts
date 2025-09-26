import { PrismaClient } from "../../prisma/generated/client";
import { WorkflowEngine, WorkflowContext } from "./workflow-engine";
import { WorkflowTriggerType, WorkflowStepType } from "../../prisma/generated/client";

export interface WebhookPayload {
  id: string;
  event: string;
  data: Record<string, any>;
  timestamp: string;
  source: string;
  signature?: string;
}

export interface ApiCallConfig {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string>;
  body?: any;
  timeout?: number;
  retries?: number;
  retryDelay?: number;
}

export interface ApiCallResult {
  success: boolean;
  statusCode?: number;
  response?: any;
  error?: string;
  duration?: number;
}

export interface EventFilter {
  eventType: string;
  conditions?: Record<string, any>;
  organizationId?: string;
  userId?: string;
}

export class WorkflowIntegrationService {
  constructor(
    private prisma: PrismaClient,
    private workflowEngine: WorkflowEngine
  ) {}

  /**
   * Handle incoming webhook
   */
  async handleWebhook(
    webhookId: string,
    payload: WebhookPayload,
    signature?: string
  ): Promise<boolean> {
    try {
      // Verify webhook signature if provided
      if (signature) {
        const isValid = await this.verifyWebhookSignature(webhookId, payload, signature);
        if (!isValid) {
          console.error('Invalid webhook signature');
          return false;
        }
      }

      // Find workflows triggered by this webhook
      const workflows = await this.prisma.workflow.findMany({
        where: {
          triggers: {
            some: {
              triggerType: WorkflowTriggerType.WEBHOOK,
              config: {
                path: ['webhookId'],
                equals: webhookId,
              },
              isActive: true,
            },
          },
          status: 'ACTIVE',
          isActive: true,
        },
        include: {
          triggers: {
            where: { isActive: true },
          },
        },
      });

      // Execute matching workflows
      for (const workflow of workflows) {
        const trigger = workflow.triggers.find(t =>
          t.triggerType === WorkflowTriggerType.WEBHOOK &&
          t.config?.webhookId === webhookId
        );

        if (trigger) {
          await this.executeWorkflowFromWebhook(workflow.id, payload, trigger);
        }
      }

      return true;
    } catch (error) {
      console.error('Webhook handling failed:', error);
      return false;
    }
  }

  /**
   * Execute workflow from webhook
   */
  private async executeWorkflowFromWebhook(
    workflowId: string,
    payload: WebhookPayload,
    trigger: any
  ): Promise<void> {
    const context: WorkflowContext = {
      parameters: {
        webhookPayload: payload,
        eventType: payload.event,
        source: payload.source,
        timestamp: payload.timestamp,
      },
      metadata: {
        triggerType: 'webhook',
        triggerId: trigger.id,
        webhookId: payload.id,
      },
    };

    await this.workflowEngine.executeWorkflow(workflowId, context, 'webhook');
  }

  /**
   * Make API call
   */
  async makeApiCall(config: ApiCallConfig): Promise<ApiCallResult> {
    const startTime = Date.now();

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), config.timeout || 30000);

      const response = await fetch(config.url, {
        method: config.method,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'WorkflowEngine/1.0',
          ...config.headers,
        },
        body: config.body ? JSON.stringify(config.body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const endTime = Date.now();
      const duration = endTime - startTime;

      let responseData: any = null;
      const contentType = response.headers.get('content-type');

      if (contentType && contentType.includes('application/json')) {
        responseData = await response.json();
      } else {
        responseData = await response.text();
      }

      return {
        success: response.ok,
        statusCode: response.status,
        response: responseData,
        duration,
      };

    } catch (error) {
      const endTime = Date.now();
      const duration = endTime - startTime;

      return {
        success: false,
        error: error instanceof Error ? error.message : 'API call failed',
        duration,
      };
    }
  }

  /**
   * Execute API call step
   */
  async executeApiCallStep(
    stepId: string,
    config: ApiCallConfig,
    context: WorkflowContext
  ): Promise<any> {
    // Get step configuration
    const step = await this.prisma.workflowStep.findUnique({
      where: { id: stepId },
      include: {
        workflow: true,
      },
    });

    if (!step) {
      throw new Error(`Workflow step ${stepId} not found`);
    }

    // Merge step config with runtime config
    const apiConfig: ApiCallConfig = {
      ...config,
      ...step.config,
    };

    // Replace variables in URL and body
    if (apiConfig.url) {
      apiConfig.url = this.replaceVariables(apiConfig.url, context.parameters);
    }

    if (apiConfig.body && typeof apiConfig.body === 'object') {
      apiConfig.body = this.replaceVariablesInObject(apiConfig.body, context.parameters);
    }

    // Make API call
    const result = await this.makeApiCall(apiConfig);

    // Handle retries if configured
    if (!result.success && config.retries && config.retries > 0) {
      let attempts = 0;
      let lastResult = result;

      while (attempts < config.retries && !lastResult.success) {
        attempts++;
        await this.delay(config.retryDelay || 1000);
        lastResult = await this.makeApiCall(apiConfig);
      }

      result.success = lastResult.success;
      result.response = lastResult.response;
      result.error = lastResult.error;
    }

    return {
      success: result.success,
      output: {
        statusCode: result.statusCode,
        response: result.response,
        error: result.error,
        duration: result.duration,
      },
    };
  }

  /**
   * Process event-driven triggers
   */
  async processEvent(event: EventFilter, eventData: Record<string, any>): Promise<void> {
    try {
      // Find workflows triggered by this event
      const workflows = await this.prisma.workflow.findMany({
        where: {
          triggers: {
            some: {
              triggerType: WorkflowTriggerType.EVENT,
              config: {
                path: ['eventType'],
                equals: event.eventType,
              },
              isActive: true,
            },
          },
          status: 'ACTIVE',
          isActive: true,
          ...(event.organizationId && { organizationId: event.organizationId }),
        },
        include: {
          triggers: {
            where: { isActive: true },
          },
        },
      });

      // Execute matching workflows
      for (const workflow of workflows) {
        const trigger = workflow.triggers.find(t =>
          t.triggerType === WorkflowTriggerType.EVENT &&
          t.config?.eventType === event.eventType
        );

        if (trigger && this.evaluateEventConditions(eventData, trigger.config?.conditions)) {
          await this.executeWorkflowFromEvent(workflow.id, event, eventData, trigger);
        }
      }
    } catch (error) {
      console.error('Event processing failed:', error);
    }
  }

  /**
   * Execute workflow from event
   */
  private async executeWorkflowFromEvent(
    workflowId: string,
    event: EventFilter,
    eventData: Record<string, any>,
    trigger: any
  ): Promise<void> {
    const context: WorkflowContext = {
      parameters: {
        eventData,
        eventType: event.eventType,
        organizationId: event.organizationId,
        userId: event.userId,
      },
      metadata: {
        triggerType: 'event',
        triggerId: trigger.id,
        eventSource: 'system',
      },
    };

    await this.workflowEngine.executeWorkflow(workflowId, context, 'event');
  }

  /**
   * Evaluate event conditions
   */
  private evaluateEventConditions(eventData: Record<string, any>, conditions?: Record<string, any>): boolean {
    if (!conditions) {
      return true;
    }

    // Simple condition evaluation
    for (const [key, expectedValue] of Object.entries(conditions)) {
      const actualValue = this.getNestedValue(eventData, key);

      if (expectedValue === '$exists') {
        if (actualValue === undefined || actualValue === null) {
          return false;
        }
      } else if (expectedValue === '$notExists') {
        if (actualValue !== undefined && actualValue !== null) {
          return false;
        }
      } else if (expectedValue === '$empty') {
        if (actualValue && (Array.isArray(actualValue) ? actualValue.length > 0 : Object.keys(actualValue).length > 0)) {
          return false;
        }
      } else if (expectedValue === '$notEmpty') {
        if (!actualValue || (Array.isArray(actualValue) ? actualValue.length === 0 : Object.keys(actualValue).length === 0)) {
          return false;
        }
      } else if (actualValue !== expectedValue) {
        return false;
      }
    }

    return true;
  }

  /**
   * Get nested object value
   */
  private getNestedValue(obj: Record<string, any>, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  /**
   * Replace variables in string
   */
  private replaceVariables(template: string, variables: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return variables[key] !== undefined ? String(variables[key]) : match;
    });
  }

  /**
   * Replace variables in object
   */
  private replaceVariablesInObject(obj: any, variables: Record<string, any>): any {
    if (typeof obj === 'string') {
      return this.replaceVariables(obj, variables);
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.replaceVariablesInObject(item, variables));
    }

    if (obj && typeof obj === 'object') {
      const result: Record<string, any> = {};
      for (const [key, value] of Object.entries(obj)) {
        result[key] = this.replaceVariablesInObject(value, variables);
      }
      return result;
    }

    return obj;
  }

  /**
   * Verify webhook signature
   */
  private async verifyWebhookSignature(
    webhookId: string,
    payload: WebhookPayload,
    signature: string
  ): Promise<boolean> {
    try {
      // Get webhook configuration
      const webhook = await this.prisma.workflowTrigger.findFirst({
        where: {
          config: {
            path: ['webhookId'],
            equals: webhookId,
          },
        },
      });

      if (!webhook || !webhook.config?.webhookSecret) {
        return true; // No signature verification configured
      }

      // Simple HMAC verification (in production, use proper crypto library)
      const expectedSignature = this.generateSignature(
        JSON.stringify(payload),
        webhook.config.webhookSecret
      );

      return signature === expectedSignature;
    } catch (error) {
      console.error('Signature verification failed:', error);
      return false;
    }
  }

  /**
   * Generate signature for webhook verification
   */
  private generateSignature(payload: string, secret: string): string {
    // Simple hash for demo purposes
    // In production, use proper HMAC with crypto library
    let hash = 0;
    const combined = payload + secret;

    for (let i = 0; i < combined.length; i++) {
      const char = combined.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }

    return 'sha256=' + Math.abs(hash).toString(16);
  }

  /**
   * Delay execution
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Register webhook endpoint
   */
  async registerWebhook(
    workflowId: string,
    webhookConfig: {
      url: string;
      secret?: string;
      events: string[];
    }
  ): Promise<string> {
    // Generate webhook ID
    const webhookId = `wh_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Create webhook trigger
    const trigger = await this.prisma.workflowTrigger.create({
      data: {
        workflowId,
        triggerType: WorkflowTriggerType.WEBHOOK,
        config: {
          webhookId,
          url: webhookConfig.url,
          secret: webhookConfig.secret,
          events: webhookConfig.events,
        },
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    return webhookId;
  }

  /**
   * Send webhook notification
   */
  async sendWebhook(
    webhookId: string,
    event: string,
    data: Record<string, any>
  ): Promise<boolean> {
    try {
      // Get webhook configuration
      const webhook = await this.prisma.workflowTrigger.findFirst({
        where: {
          config: {
            path: ['webhookId'],
            equals: webhookId,
          },
        },
      });

      if (!webhook || !webhook.config?.url) {
        throw new Error(`Webhook ${webhookId} not found or not configured`);
      }

      // Prepare payload
      const payload: WebhookPayload = {
        id: `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        event,
        data,
        timestamp: new Date().toISOString(),
        source: 'workflow-engine',
      };

      // Send webhook
      const result = await this.makeApiCall({
        method: 'POST',
        url: webhook.config.url,
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature': this.generateSignature(
            JSON.stringify(payload),
            webhook.config.secret || ''
          ),
        },
        body: payload,
        timeout: 10000,
      });

      return result.success;
    } catch (error) {
      console.error('Webhook sending failed:', error);
      return false;
    }
  }

  /**
   * Get integration status
   */
  async getIntegrationStatus(integrationId: string): Promise<any> {
    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!integration) {
      throw new Error(`Integration ${integrationId} not found`);
    }

    // Test integration connectivity
    const isConnected = await this.testIntegrationConnection(integration);

    return {
      integration,
      status: isConnected ? 'connected' : 'disconnected',
      lastTested: new Date(),
    };
  }

  /**
   * Test integration connection
   */
  private async testIntegrationConnection(integration: any): Promise<boolean> {
    try {
      switch (integration.type) {
        case 'webhook':
          // Test webhook endpoint
          const webhookResult = await this.makeApiCall({
            method: 'POST',
            url: integration.config?.url,
            timeout: 5000,
          });
          return webhookResult.success;

        case 'api':
          // Test API endpoint
          const result = await this.makeApiCall({
            method: 'GET',
            url: integration.config?.baseUrl + '/health',
            timeout: 5000,
          });
          return result.success;

        default:
          return true; // Assume connected for other types
      }
    } catch (error) {
      return false;
    }
  }
}