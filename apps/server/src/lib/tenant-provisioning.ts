import { PrismaClient } from "../../prisma/generated/client";
import { WorkflowEngine, WorkflowContext } from "./workflow-engine";
import { WorkflowStepType, WorkflowTriggerType } from "../../prisma/generated/client";

export interface TenantProvisioningConfig {
  organizationName: string;
  slug: string;
  domain?: string;
  description?: string;
  subscriptionTier: "free" | "pro" | "enterprise";
  maxUsers: number;
  maxTeams: number;
  industry?: string;
  companySize?: string;
  adminUser: {
    name: string;
    email: string;
    password?: string;
  };
  features?: string[];
  settings?: Record<string, any>;
}

export interface TenantProvisioningResult {
  success: boolean;
  organizationId?: string;
  error?: string;
  details?: {
    organizationCreated: boolean;
    adminUserCreated: boolean;
    rolesCreated: boolean;
    teamsCreated: boolean;
    settingsConfigured: boolean;
    integrationsSetup: boolean;
  };
}

export class TenantProvisioningService {
  constructor(
    private prisma: PrismaClient,
    private workflowEngine: WorkflowEngine
  ) {}

  /**
   * Provision a new tenant with all required resources
   */
  async provisionTenant(config: TenantProvisioningConfig): Promise<TenantProvisioningResult> {
    const result: TenantProvisioningResult = {
      success: false,
      details: {
        organizationCreated: false,
        adminUserCreated: false,
        rolesCreated: false,
        teamsCreated: false,
        settingsConfigured: false,
        integrationsSetup: false,
      }
    };

    try {
      // Step 1: Create organization
      const organization = await this.createOrganization(config);
      result.details.organizationCreated = true;
      result.organizationId = organization.id;

      // Step 2: Create admin user
      const adminUser = await this.createAdminUser(config.adminUser);
      result.details.adminUserCreated = true;

      // Step 3: Set up roles and permissions
      await this.setupRolesAndPermissions(organization.id, adminUser.id);
      result.details.rolesCreated = true;

      // Step 4: Create default teams
      await this.createDefaultTeams(organization.id);
      result.details.teamsCreated = true;

      // Step 5: Configure organization settings
      await this.configureOrganizationSettings(organization.id, config);
      result.details.settingsConfigured = true;

      // Step 6: Set up integrations
      await this.setupIntegrations(organization.id, config);
      result.details.integrationsSetup = true;

      result.success = true;
      return result;

    } catch (error) {
      console.error('Tenant provisioning failed:', error);
      result.error = error instanceof Error ? error.message : 'Unknown error';
      return result;
    }
  }

  /**
   * Create organization
   */
  private async createOrganization(config: TenantProvisioningConfig) {
    // Check if organization already exists
    const existingOrg = await this.prisma.organization.findFirst({
      where: {
        OR: [
          { slug: config.slug },
          { domain: config.domain },
        ],
      },
    });

    if (existingOrg) {
      throw new Error(`Organization with slug ${config.slug} or domain ${config.domain} already exists`);
    }

    return this.prisma.organization.create({
      data: {
        name: config.organizationName,
        slug: config.slug,
        domain: config.domain,
        description: config.description,
        settings: {
          industry: config.industry,
          companySize: config.companySize,
          features: config.features || [],
          provisioningCompleted: false,
        },
        subscriptionTier: config.subscriptionTier,
        maxUsers: config.maxUsers,
        maxTeams: config.maxTeams,
        status: "ACTIVE",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  /**
   * Create admin user
   */
  private async createAdminUser(adminUser: TenantProvisioningConfig['adminUser']) {
    // Check if user already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: adminUser.email },
    });

    if (existingUser) {
      throw new Error(`User with email ${adminUser.email} already exists`);
    }

    return this.prisma.user.create({
      data: {
        name: adminUser.name,
        email: adminUser.email,
        emailVerified: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  /**
   * Set up roles and permissions
   */
  private async setupRolesAndPermissions(organizationId: string, adminUserId: string) {
    // Create default roles
    const defaultRoles = [
      {
        name: "Owner",
        description: "Organization owner with full access",
        scope: "ORGANIZATION" as const,
      },
      {
        name: "Admin",
        description: "Organization administrator",
        scope: "ORGANIZATION" as const,
      },
      {
        name: "Manager",
        description: "Team manager",
        scope: "ORGANIZATION" as const,
      },
      {
        name: "User",
        description: "Regular user",
        scope: "ORGANIZATION" as const,
      },
    ];

    const createdRoles = [];
    for (const roleData of defaultRoles) {
      const role = await this.prisma.role.create({
        data: {
          ...roleData,
          organizationId,
          isSystem: true,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
      createdRoles.push(role);
    }

    // Assign owner role to admin user
    const ownerRole = createdRoles.find(r => r.name === "Owner");
    if (ownerRole) {
      await this.prisma.userRole.create({
        data: {
          userId: adminUserId,
          roleId: ownerRole.id,
          organizationId,
          isActive: true,
          assignedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
    }
  }

  /**
   * Create default teams
   */
  private async createDefaultTeams(organizationId: string) {
    const defaultTeams = [
      {
        name: "General",
        description: "Default team for all users",
      },
      {
        name: "Engineering",
        description: "Engineering team",
      },
      {
        name: "Sales",
        description: "Sales team",
      },
      {
        name: "Support",
        description: "Customer support team",
      },
    ];

    for (const teamData of defaultTeams) {
      await this.prisma.team.create({
        data: {
          ...teamData,
          organizationId,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
    }
  }

  /**
   * Configure organization settings
   */
  private async configureOrganizationSettings(organizationId: string, config: TenantProvisioningConfig) {
    // Create organization settings
    await this.prisma.organizationSetting.create({
      data: {
        organizationId,
        settings: {
          timezone: "UTC",
          language: "en",
          currency: "USD",
          dateFormat: "MM/DD/YYYY",
          features: config.features || [],
          ...config.settings,
        },
        preferences: {
          notifications: {
            email: true,
            push: true,
            sms: false,
          },
          privacy: {
            dataSharing: false,
            analytics: true,
          },
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Update organization to mark provisioning as completed
    await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        settings: {
          ...config.settings,
          provisioningCompleted: true,
        },
        updatedAt: new Date(),
      },
    });
  }

  /**
   * Set up integrations
   */
  private async setupIntegrations(organizationId: string, config: TenantProvisioningConfig) {
    // Set up default integrations based on subscription tier
    const defaultIntegrations = [];

    if (config.subscriptionTier === "pro" || config.subscriptionTier === "enterprise") {
      defaultIntegrations.push(
        {
          name: "Email Service",
          type: "email",
          config: {
            provider: "sendgrid",
            enabled: true,
          },
        },
        {
          name: "Analytics",
          type: "analytics",
          config: {
            provider: "mixpanel",
            enabled: true,
          },
        }
      );
    }

    if (config.subscriptionTier === "enterprise") {
      defaultIntegrations.push(
        {
          name: "SSO Configuration",
          type: "sso",
          config: {
            enabled: false,
            provider: "saml",
          },
        },
        {
          name: "Audit Logging",
          type: "audit",
          config: {
            enabled: true,
            retentionDays: 90,
          },
        }
      );
    }

    for (const integration of defaultIntegrations) {
      await this.prisma.integration.create({
        data: {
          ...integration,
          organizationId,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
    }
  }

  /**
   * Create tenant provisioning workflow
   */
  async createProvisioningWorkflow(organizationId: string): Promise<string> {
    // Create workflow
    const workflow = await this.prisma.workflow.create({
      data: {
        organizationId,
        name: "Tenant Provisioning",
        description: "Automated tenant provisioning workflow",
        triggerType: WorkflowTriggerType.TENANT_CREATED,
        config: {
          steps: [
            {
              name: "Create Organization",
              type: "organization_creation",
              order: 1,
            },
            {
              name: "Create Admin User",
              type: "user_creation",
              order: 2,
            },
            {
              name: "Setup Roles",
              type: "role_setup",
              order: 3,
            },
            {
              name: "Create Teams",
              type: "team_creation",
              order: 4,
            },
            {
              name: "Configure Settings",
              type: "settings_configuration",
              order: 5,
            },
            {
              name: "Setup Integrations",
              type: "integration_setup",
              order: 6,
            },
          ],
        },
        category: "TENANT_PROVISIONING",
        priority: "HIGH",
        tags: ["provisioning", "automation"],
        maxRetries: 3,
        timeout: 1800, // 30 minutes
        concurrencyLimit: 1,
        status: "ACTIVE",
        isActive: true,
        createdBy: "system",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Create workflow steps
    const steps = [
      {
        workflowId: workflow.id,
        name: "Create Organization",
        description: "Create the organization entity",
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 1,
        config: {
          operation: "create_organization",
        },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: "Create Admin User",
        description: "Create the admin user account",
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 2,
        config: {
          operation: "create_user",
        },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: "Setup Roles and Permissions",
        description: "Set up default roles and permissions",
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 3,
        config: {
          operation: "setup_roles",
        },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: "Create Default Teams",
        description: "Create default teams for the organization",
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 4,
        config: {
          operation: "create_teams",
        },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: "Configure Organization Settings",
        description: "Configure organization-specific settings",
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 5,
        config: {
          operation: "configure_settings",
        },
        isActive: true,
        isRequired: true,
      },
      {
        workflowId: workflow.id,
        name: "Setup Integrations",
        description: "Set up default integrations",
        stepType: WorkflowStepType.DATABASE_OPERATION,
        order: 6,
        config: {
          operation: "setup_integrations",
        },
        isActive: true,
        isRequired: false,
      },
    ];

    for (const stepData of steps) {
      await this.prisma.workflowStep.create({
        data: stepData,
      });
    }

    return workflow.id;
  }

  /**
   * Execute tenant provisioning workflow
   */
  async executeProvisioningWorkflow(
    organizationId: string,
    config: TenantProvisioningConfig
  ): Promise<any> {
    // Get the provisioning workflow
    const workflow = await this.prisma.workflow.findFirst({
      where: {
        organizationId,
        category: "TENANT_PROVISIONING",
        status: "ACTIVE",
        isActive: true,
      },
    });

    if (!workflow) {
      throw new Error("Tenant provisioning workflow not found");
    }

    // Execute workflow
    return this.workflowEngine.executeWorkflow(workflow.id, {
      organizationId,
      parameters: config,
      metadata: {
        provisioningType: "automated",
        triggeredBy: "system",
      },
    });
  }

  /**
   * Rollback tenant provisioning
   */
  async rollbackProvisioning(organizationId: string): Promise<boolean> {
    try {
      // Get organization
      const organization = await this.prisma.organization.findUnique({
        where: { id: organizationId },
      });

      if (!organization) {
        throw new Error("Organization not found");
      }

      // Delete in reverse order of creation
      await this.prisma.$transaction(async (tx) => {
        // Delete integrations
        await tx.integration.deleteMany({
          where: { organizationId },
        });

        // Delete organization settings
        await tx.organizationSetting.deleteMany({
          where: { organizationId },
        });

        // Delete teams
        await tx.team.deleteMany({
          where: { organizationId },
        });

        // Delete user roles
        await tx.userRole.deleteMany({
          where: { organizationId },
        });

        // Delete roles
        await tx.role.deleteMany({
          where: { organizationId },
        });

        // Delete users (only if they don't belong to other organizations)
        const users = await tx.user.findMany({
          where: {
            userRoles: {
              some: {
                organizationId,
              },
            },
          },
          include: {
            userRoles: true,
          },
        });

        for (const user of users) {
          const otherOrgs = user.userRoles.filter(ur => ur.organizationId !== organizationId);
          if (otherOrgs.length === 0) {
            await tx.user.delete({
              where: { id: user.id },
            });
          }
        }

        // Delete organization
        await tx.organization.delete({
          where: { id: organizationId },
        });
      });

      return true;
    } catch (error) {
      console.error('Provisioning rollback failed:', error);
      return false;
    }
  }
}