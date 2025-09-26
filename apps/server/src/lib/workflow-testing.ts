import { PrismaClient } from "../../prisma/generated/client";
import { WorkflowEngine, WorkflowContext } from "./workflow-engine";
import { WorkflowStepType, WorkflowExecutionStatus, WorkflowStepExecutionStatus } from "../../prisma/generated/client";

export interface TestWorkflowConfig {
  name: string;
  description?: string;
  organizationId?: string;
  steps: TestWorkflowStep[];
  expectedResults: TestExpectation[];
  variables?: Record<string, any>;
  triggers?: any[];
}

export interface TestWorkflowStep {
  name: string;
  stepType: WorkflowStepType;
  config: Record<string, any>;
  expectedOutput?: any;
  expectedDuration?: number;
  shouldFail?: boolean;
  errorMessage?: string;
}

export interface TestExpectation {
  stepName: string;
  executionStatus: WorkflowStepExecutionStatus;
  outputValidation?: (output: any) => boolean;
  durationValidation?: (duration: number) => boolean;
  errorValidation?: (error: string) => boolean;
}

export interface TestResult {
  workflowId: string;
  executionId: string;
  success: boolean;
  duration: number;
  stepResults: TestStepResult[];
  errors: string[];
  warnings: string[];
}

export interface TestStepResult {
  stepName: string;
  status: WorkflowStepExecutionStatus;
  duration: number;
  output: any;
  error?: string;
  success: boolean;
  validationErrors: string[];
}

export interface ValidationRule {
  name: string;
  description: string;
  validate: (workflow: any) => ValidationResult;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
}

export class WorkflowTestingService {
  constructor(
    private prisma: PrismaClient,
    private workflowEngine: WorkflowEngine
  ) {}

  /**
   * Create and run workflow test
   */
  async runWorkflowTest(config: TestWorkflowConfig): Promise<TestResult> {
    try {
      // Create test workflow
      const workflow = await this.createTestWorkflow(config);

      // Execute workflow
      const context: WorkflowContext = {
        organizationId: config.organizationId,
        parameters: config.variables || {},
        metadata: {
          testMode: true,
          testName: config.name,
        },
      };

      const startTime = Date.now();
      const result = await this.workflowEngine.executeWorkflow(workflow.id, context, 'test');
      const duration = Date.now() - startTime;

      // Get execution details
      const execution = await this.workflowEngine.getExecutionStatus(result.executionId!);

      if (!execution) {
        throw new Error('Execution not found');
      }

      // Validate results
      const stepResults = await this.validateStepResults(execution, config.expectedResults);
      const validationErrors = stepResults.flatMap(sr => sr.validationErrors);

      const testResult: TestResult = {
        workflowId: workflow.id,
        executionId: result.executionId!,
        success: result.success && validationErrors.length === 0,
        duration,
        stepResults,
        errors: result.success ? [] : [result.error || 'Workflow execution failed'],
        warnings: validationErrors,
      };

      // Clean up test workflow
      await this.cleanupTestWorkflow(workflow.id);

      return testResult;
    } catch (error) {
      return {
        workflowId: 'unknown',
        executionId: 'unknown',
        success: false,
        duration: 0,
        stepResults: [],
        errors: [error instanceof Error ? error.message : 'Test execution failed'],
        warnings: [],
      };
    }
  }

  /**
   * Create test workflow
   */
  private async createTestWorkflow(config: TestWorkflowConfig): Promise<any> {
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId: config.organizationId,
        name: config.name,
        description: config.description,
        triggerType: 'MANUAL',
        config: { testMode: true },
        category: 'CUSTOM',
        priority: 'MEDIUM',
        status: 'ACTIVE',
        isActive: true,
        createdBy: 'test',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create test steps
    for (let i = 0; i < config.steps.length; i++) {
      const step = config.steps[i];
      await this.prisma.workflowStep.create({
        data: {
          workflowId: workflow.id,
          name: step.name,
          description: `Test step: ${step.name}`,
          stepType: step.stepType,
          order: i + 1,
          config: step.config,
          isActive: true,
          isRequired: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
    }

    return workflow;
  }

  /**
   * Validate step results
   */
  private async validateStepResults(
    execution: any,
    expectations: TestExpectation[]
  ): Promise<TestStepResult[]> {
    const results: TestStepResult[] = [];

    for (const expectation of expectations) {
      const stepExecution = execution.stepExecutions.find(
        se => se.step.name === expectation.stepName
      );

      if (!stepExecution) {
        results.push({
          stepName: expectation.stepName,
          status: WorkflowStepExecutionStatus.FAILED,
          duration: 0,
          output: null,
          error: 'Step execution not found',
          success: false,
          validationErrors: ['Step was not executed'],
        });
        continue;
      }

      const validationErrors: string[] = [];

      // Validate execution status
      if (stepExecution.status !== expectation.executionStatus) {
        validationErrors.push(
          `Expected status ${expectation.executionStatus}, got ${stepExecution.status}`
        );
      }

      // Validate output
      if (expectation.outputValidation && stepExecution.outputData) {
        const isValid = expectation.outputValidation(stepExecution.outputData);
        if (!isValid) {
          validationErrors.push('Output validation failed');
        }
      }

      // Validate duration
      if (expectation.durationValidation && stepExecution.duration) {
        const isValid = expectation.durationValidation(stepExecution.duration);
        if (!isValid) {
          validationErrors.push('Duration validation failed');
        }
      }

      // Validate error
      if (expectation.errorValidation && stepExecution.errorMessage) {
        const isValid = expectation.errorValidation(stepExecution.errorMessage);
        if (!isValid) {
          validationErrors.push('Error validation failed');
        }
      }

      results.push({
        stepName: expectation.stepName,
        status: stepExecution.status,
        duration: stepExecution.duration || 0,
        output: stepExecution.outputData,
        error: stepExecution.errorMessage,
        success: validationErrors.length === 0,
        validationErrors,
      });
    }

    return results;
  }

  /**
   * Clean up test workflow
   */
  private async cleanupTestWorkflow(workflowId: string): Promise<void> {
    // Delete test workflow and all related data
    await this.prisma.workflowExecution.deleteMany({
      where: { workflowId },
    });

    await this.prisma.workflowStep.deleteMany({
      where: { workflowId },
    });

    await this.prisma.workflowTrigger.deleteMany({
      where: { workflowId },
    });

    await this.prisma.workflowVariable.deleteMany({
      where: { workflowId },
    });

    await this.prisma.workflow.delete({
      where: { id: workflowId },
    });
  }

  /**
   * Validate workflow configuration
   */
  async validateWorkflow(workflowId: string): Promise<ValidationResult> {
    const workflow = await this.prisma.workflow.findUnique({
      where: { id: workflowId },
      include: {
        steps: {
          orderBy: { order: 'asc' },
        },
        triggers: true,
        variables: true,
      },
    });

    if (!workflow) {
      return {
        valid: false,
        errors: ['Workflow not found'],
        warnings: [],
        suggestions: [],
      };
    }

    const errors: string[] = [];
    const warnings: string[] = [];
    const suggestions: string[] = [];

    // Run validation rules
    const rules = this.getValidationRules();
    for (const rule of rules) {
      const result = rule.validate(workflow);
      errors.push(...result.errors);
      warnings.push(...result.warnings);
      suggestions.push(...result.suggestions);
    }

    // Additional validations
    if (workflow.steps.length === 0) {
      errors.push('Workflow must have at least one step');
    }

    if (workflow.triggers.length === 0) {
      warnings.push('Workflow has no triggers defined');
      suggestions.push('Consider adding triggers for automated execution');
    }

    // Check for circular dependencies in steps
    const circularDeps = this.detectCircularDependencies(workflow.steps);
    if (circularDeps.length > 0) {
      errors.push(`Circular dependencies detected: ${circularDeps.join(' -> ')}`);
    }

    // Validate step configurations
    for (const step of workflow.steps) {
      const stepValidation = await this.validateStep(step);
      errors.push(...stepValidation.errors);
      warnings.push(...stepValidation.warnings);
      suggestions.push(...stepValidation.suggestions);
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      suggestions,
    };
  }

  /**
   * Get validation rules
   */
  private getValidationRules(): ValidationRule[] {
    return [
      {
        name: 'workflow-name-required',
        description: 'Workflow name is required',
        validate: (workflow) => ({
          valid: !!workflow.name && workflow.name.trim().length > 0,
          errors: workflow.name && workflow.name.trim().length > 0 ? [] : ['Workflow name is required'],
          warnings: [],
          suggestions: [],
        }),
      },
      {
        name: 'step-order-unique',
        description: 'Step orders must be unique',
        validate: (workflow) => {
          const orders = workflow.steps.map(s => s.order);
          const uniqueOrders = new Set(orders);
          return {
            valid: orders.length === uniqueOrders.size,
            errors: orders.length === uniqueOrders.size ? [] : ['Step orders must be unique'],
            warnings: [],
            suggestions: [],
          };
        },
      },
      {
        name: 'required-steps-present',
        description: 'Required steps should be marked as such',
        validate: (workflow) => {
          const requiredSteps = workflow.steps.filter(s => s.isRequired);
          const hasRequiredSteps = requiredSteps.length > 0;
          return {
            valid: true,
            errors: [],
            warnings: hasRequiredSteps ? [] : ['Consider marking critical steps as required'],
            suggestions: hasRequiredSteps ? [] : ['Mark critical steps as required to ensure they always execute'],
          };
        },
      },
      {
        name: 'timeout-configuration',
        description: 'Steps should have reasonable timeouts',
        validate: (workflow) => {
          const warnings: string[] = [];
          const suggestions: string[] = [];

          for (const step of workflow.steps) {
            if (step.timeout && step.timeout > 3600) { // 1 hour
              warnings.push(`Step ${step.name} has a very long timeout (${step.timeout}s)`);
              suggestions.push(`Consider reducing timeout for step ${step.name} or implementing chunked processing`);
            }
          }

          return {
            valid: true,
            errors: [],
            warnings,
            suggestions,
          };
        },
      },
    ];
  }

  /**
   * Validate individual step
   */
  private async validateStep(step: any): Promise<ValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const suggestions: string[] = [];

    // Validate step type specific configurations
    switch (step.stepType) {
      case WorkflowStepType.API_CALL:
        if (!step.config?.url) {
          errors.push(`API call step ${step.name} must have a URL configured`);
        }
        if (!step.config?.method) {
          errors.push(`API call step ${step.name} must have an HTTP method configured`);
        }
        break;

      case WorkflowStepType.DATABASE_OPERATION:
        if (!step.config?.operation) {
          errors.push(`Database operation step ${step.name} must specify an operation`);
        }
        break;

      case WorkflowStepType.NOTIFICATION:
        if (!step.config?.template) {
          warnings.push(`Notification step ${step.name} should have a template configured`);
        }
        break;

      case WorkflowStepType.APPROVAL:
        if (!step.config?.approvers) {
          errors.push(`Approval step ${step.name} must specify approvers`);
        }
        break;
    }

    // Validate retry configuration
    if (step.config?.retryPolicy) {
      const retryPolicy = step.config.retryPolicy;
      if (retryPolicy.maxRetries && retryPolicy.maxRetries > 10) {
        warnings.push(`Step ${step.name} has high retry count (${retryPolicy.maxRetries})`);
      }
      if (retryPolicy.backoffMs && retryPolicy.backoffMs < 1000) {
        warnings.push(`Step ${step.name} has very short backoff interval (${retryPolicy.backoffMs}ms)`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      suggestions,
    };
  }

  /**
   * Detect circular dependencies in workflow steps
   */
  private detectCircularDependencies(steps: any[]): string[] {
    const graph: Record<string, string[]> = {};
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    // Build dependency graph
    for (const step of steps) {
      graph[step.name] = [];
      // In a real implementation, this would analyze step conditions and transitions
      // For now, assume sequential execution
    }

    // Detect cycles
    const cycles: string[] = [];

    const hasCycle = (node: string, path: string[]): boolean => {
      if (recursionStack.has(node)) {
        cycles.push([...path, node].join(' -> '));
        return true;
      }

      if (visited.has(node)) {
        return false;
      }

      visited.add(node);
      recursionStack.add(node);

      for (const neighbor of graph[node] || []) {
        if (hasCycle(neighbor, [...path, node])) {
          return true;
        }
      }

      recursionStack.delete(node);
      return false;
    };

    for (const step of steps) {
      if (!visited.has(step.name)) {
        hasCycle(step.name, []);
      }
    }

    return cycles;
  }

  /**
   * Run performance test
   */
  async runPerformanceTest(
    workflowId: string,
    iterations: number = 10,
    concurrent: boolean = false
  ): Promise<any> {
    const results: TestResult[] = [];
    const startTime = Date.now();

    if (concurrent) {
      // Run concurrent tests
      const promises = Array.from({ length: iterations }, () =>
        this.runWorkflowTest({
          name: `Performance Test ${workflowId}`,
          steps: [],
          expectedResults: [],
        })
      );
      const concurrentResults = await Promise.all(promises);
      results.push(...concurrentResults);
    } else {
      // Run sequential tests
      for (let i = 0; i < iterations; i++) {
        const result = await this.runWorkflowTest({
          name: `Performance Test ${workflowId} - Iteration ${i + 1}`,
          steps: [],
          expectedResults: [],
        });
        results.push(result);
      }
    }

    const endTime = Date.now();
    const totalDuration = endTime - startTime;

    // Calculate statistics
    const successfulRuns = results.filter(r => r.success).length;
    const failedRuns = results.filter(r => !r.success).length;
    const averageDuration = results.reduce((sum, r) => sum + r.duration, 0) / results.length;
    const minDuration = Math.min(...results.map(r => r.duration));
    const maxDuration = Math.max(...results.map(r => r.duration));

    return {
      workflowId,
      iterations,
      concurrent,
      totalDuration,
      averageDuration,
      minDuration,
      maxDuration,
      successRate: (successfulRuns / iterations) * 100,
      throughput: (iterations / (totalDuration / 1000)), // executions per second
      results,
    };
  }

  /**
   * Generate test report
   */
  async generateTestReport(workflowId: string): Promise<any> {
    const [
      workflow,
      validation,
      performance,
      recentExecutions,
    ] = await Promise.all([
      this.prisma.workflow.findUnique({
        where: { id: workflowId },
        include: {
          steps: true,
          executions: {
            take: 10,
            orderBy: { createdAt: 'desc' },
          },
        },
      }),
      this.validateWorkflow(workflowId),
      this.runPerformanceTest(workflowId, 5),
      this.prisma.workflowExecution.findMany({
        where: { workflowId },
        take: 20,
        orderBy: { createdAt: 'desc' },
        include: {
          stepExecutions: {
            select: {
              status: true,
              duration: true,
              errorMessage: true,
            },
          },
        },
      }),
    ]);

    return {
      workflowId,
      workflowName: workflow?.name,
      generatedAt: new Date(),
      validation,
      performance,
      recentExecutions: recentExecutions.map(ex => ({
        executionId: ex.executionId,
        status: ex.status,
        duration: ex.duration,
        stepCount: ex.stepExecutions.length,
        failedSteps: ex.stepExecutions.filter(s => s.status === WorkflowStepExecutionStatus.FAILED).length,
      })),
      recommendations: this.generateTestRecommendations(validation, performance),
    };
  }

  /**
   * Generate test recommendations
   */
  private generateTestRecommendations(validation: ValidationResult, performance: any): string[] {
    const recommendations: string[] = [];

    if (!validation.valid) {
      recommendations.push('Fix validation errors before running tests');
    }

    if (performance.successRate < 95) {
      recommendations.push('Improve workflow reliability - success rate is below 95%');
    }

    if (performance.averageDuration > 30000) { // 30 seconds
      recommendations.push('Consider optimizing workflow performance - average execution time is high');
    }

    if (validation.warnings.length > 0) {
      recommendations.push('Address validation warnings to improve workflow quality');
    }

    return recommendations;
  }

  /**
   * Create mock data for testing
   */
  async createMockData(type: 'organization' | 'user' | 'workflow', count: number): Promise<any[]> {
    const mockData: any[] = [];

    for (let i = 0; i < count; i++) {
      switch (type) {
        case 'organization':
          const org = await this.prisma.organization.create({
            data: {
              name: `Test Organization ${i + 1}`,
              slug: `test-org-${i + 1}`,
              subscriptionTier: 'free',
              maxUsers: 5,
              maxTeams: 1,
              status: 'ACTIVE',
              isActive: true,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
          mockData.push(org);
          break;

        case 'user':
          const user = await this.prisma.user.create({
            data: {
              name: `Test User ${i + 1}`,
              email: `test-user-${i + 1}@example.com`,
              emailVerified: false,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
          mockData.push(user);
          break;

        case 'workflow':
          const workflow = await this.prisma.workflow.create({
            data: {
              name: `Test Workflow ${i + 1}`,
              description: `Test workflow ${i + 1}`,
              triggerType: 'MANUAL',
              config: {},
              category: 'CUSTOM',
              priority: 'MEDIUM',
              status: 'ACTIVE',
              isActive: true,
              createdBy: 'test',
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          });
          mockData.push(workflow);
          break;
      }
    }

    return mockData;
  }

  /**
   * Clean up test data
   */
  async cleanupTestData(): Promise<void> {
    // Delete test workflows
    const testWorkflows = await this.prisma.workflow.findMany({
      where: {
        name: { startsWith: 'Test' },
        createdBy: 'test',
      },
    });

    for (const workflow of testWorkflows) {
      await this.cleanupTestWorkflow(workflow.id);
    }

    // Delete test organizations
    await this.prisma.organization.deleteMany({
      where: {
        name: { startsWith: 'Test Organization' },
      },
    });

    // Delete test users
    await this.prisma.user.deleteMany({
      where: {
        email: { startsWith: 'test-user-' },
      },
    });

    console.log('Test data cleaned up');
  }
}