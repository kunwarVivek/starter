import { protectedProcedure, publicProcedure, router } from "../lib/trpc";
import { todoRouter } from "./todo";
import { usersRouter } from "./users";
import { organizationsRouter } from "./organizations";
import { teamsRouter } from "./teams";
import { billingRouter } from "./billing";
import { subscriptionsRouter } from "./subscriptions";
import { analyticsRouter } from "./analytics";
import { onboardingRouter } from "./onboarding";
import { auditRouter } from "./audit";
import { communicationRouter } from "./communication";
import { monitoringRouter, initializeMonitoringSystem } from "./monitoring";

// Enterprise Management APIs
import { enterpriseAnalyticsRouter } from "./enterprise-analytics";
import { organizationsEnhancedRouter } from "./organizations-enhanced";
import { enterpriseSSORouter } from "./enterprise-sso";
import { teamTemplatesRouter } from "./team-templates";
import { organizationSettingsRouter } from "./organization-settings";
import { enterpriseSelfServiceRouter } from "./enterprise-self-service";
import { whitelabelingRouter } from "./whitelabeling";
import { workflowsRouter } from "./workflows";
import { tenantProvisioningRouter } from "./tenant-provisioning";
import { tenantLifecycleRouter } from "./tenant-lifecycle";
import { workflowTemplatesRouter } from "./workflow-templates";
import { workflowIntegrationRouter } from "./workflow-integration";
import { workflowMonitoringRouter } from "./workflow-monitoring";
import { workflowTestingRouter } from "./workflow-testing";

export const appRouter = router({
	healthCheck: publicProcedure.query(() => {
		return "OK";
	}),
	privateData: protectedProcedure.query(({ ctx }) => {
		return {
			message: "This is private",
			user: ctx.session.user,
		};
	}),

	// Core functionality
	todo: todoRouter,

	// Platform Admin APIs
	users: usersRouter,
	organizations: organizationsRouter,
	billing: billingRouter,
	teams: teamsRouter,
	subscriptions: subscriptionsRouter,
	analytics: analyticsRouter,

	// Communication APIs
	communication: communicationRouter,

	// Enterprise Management APIs
	onboarding: onboardingRouter,
	enterpriseAnalytics: enterpriseAnalyticsRouter,
	organizationsEnhanced: organizationsEnhancedRouter,
	enterpriseSSO: enterpriseSSORouter,
	teamTemplates: teamTemplatesRouter,
	organizationSettings: organizationSettingsRouter,
	enterpriseSelfService: enterpriseSelfServiceRouter,

	// Audit and Compliance APIs
	audit: auditRouter,
	whitelabeling: whitelabelingRouter,

	// Performance Monitoring APIs
	monitoring: monitoringRouter,

	// Workflow Management APIs
	workflows: workflowsRouter,

	// Tenant Provisioning APIs
	tenantProvisioning: tenantProvisioningRouter,

	// Tenant Lifecycle APIs
	tenantLifecycle: tenantLifecycleRouter,

	// Workflow Templates APIs
	workflowTemplates: workflowTemplatesRouter,

	// Workflow Integration APIs
	workflowIntegration: workflowIntegrationRouter,

	// Workflow Monitoring APIs
	workflowMonitoring: workflowMonitoringRouter,

	// Workflow Testing APIs
	workflowTesting: workflowTestingRouter,
});
export type AppRouter = typeof appRouter;