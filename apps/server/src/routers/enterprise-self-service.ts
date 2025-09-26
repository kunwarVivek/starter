import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const updateOrganizationProfileSchema = z.object({
	organizationId: z.string(),
	name: z.string().min(1).optional(),
	description: z.string().optional(),
	domain: z.string().url().optional(),
	settings: z.record(z.any()).optional(),
});

const manageTeamSchema = z.object({
	organizationId: z.string(),
	name: z.string().min(1, "Name is required").max(100, "Name must be less than 100 characters"),
	description: z.string().optional(),
	settings: z.record(z.any()).optional(),
});

const updateUserRoleSchema = z.object({
	organizationId: z.string(),
	userId: z.string(),
	roleId: z.string(),
	teamId: z.string().optional(),
});

const getUsageDataSchema = z.object({
	organizationId: z.string(),
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	periodType: z.enum(["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("DAILY"),
});

const updateQuotaSettingsSchema = z.object({
	organizationId: z.string(),
	maxUsers: z.number().min(1).optional(),
	maxTeams: z.number().min(1).optional(),
	maxStorage: z.number().min(1).optional(),
	maxApiCalls: z.number().min(1).optional(),
	enableAlerts: z.boolean().optional(),
	alertThreshold: z.number().min(1).max(100).optional(),
});

export const enterpriseSelfServiceRouter = router({
	// Get organization profile and settings
	getOrganizationProfile: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("selfService.getOrganizationProfile", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId } = input;

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization",
				});
			}

			const organization = await prisma.organization.findUnique({
				where: { id: organizationId },
				include: {
					_count: {
						select: {
							users: true,
							teams: true,
							roles: true,
						},
					},
					branding: true,
					organizationQuota: true,
				},
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Get public settings
			const publicSettings = await prisma.organizationSetting.findMany({
				where: {
					organizationId,
					isPublic: true,
					isActive: true,
				},
				select: {
					key: true,
					value: true,
					category: true,
				},
			});

			// Group settings by category
			const settingsByCategory = publicSettings.reduce((acc: any, setting) => {
				if (!acc[setting.category]) {
					acc[setting.category] = {};
				}
				acc[setting.category][setting.key] = setting.value;
				return acc;
			}, {});

			return {
				organization: {
					...organization,
					settings: settingsByCategory,
				},
			};
		}),

	// Update organization profile
	updateOrganizationProfile: protectedProcedure
		.input(updateOrganizationProfileSchema)
		.use(withAudit("selfService.updateOrganizationProfile", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { organizationId, name, description, domain, settings } = input;

			// Verify user has admin access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
					role: {
						name: { in: ["Owner", "Admin"] },
					},
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You need admin privileges to update organization profile",
				});
			}

			// Check for slug/domain conflicts if updating name or domain
			if (name || domain) {
				const conflictOrg = await prisma.organization.findFirst({
					where: {
						...(name && { name }),
						...(domain && { domain }),
						id: { not: organizationId },
					},
				});

				if (conflictOrg) {
					throw new TRPCError({
						code: "CONFLICT",
						message: "Organization with this name or domain already exists",
					});
				}
			}

			// Update organization
			const updatedOrg = await prisma.organization.update({
				where: { id: organizationId },
				data: {
					...(name && { name }),
					...(description && { description }),
					...(domain && { domain }),
					...(settings && { settings }),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization.profile_updated",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Organization",
				resourceId: updatedOrg.id,
				action: "UPDATE",
				description: `Organization profile updated`,
				details: { changes: { name, description, domain } },
			});

			return { organization: updatedOrg };
		}),

	// Create team (self-service)
	createTeam: protectedProcedure
		.input(manageTeamSchema)
		.use(withAudit("selfService.createTeam", "TEAM_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { organizationId, name, description, settings } = input;

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization",
				});
			}

			// Check organization team limits
			const organization = await prisma.organization.findUnique({
				where: { id: organizationId },
				select: { maxTeams: true },
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			const currentTeamCount = await prisma.team.count({
				where: { organizationId, isActive: true },
			});

			if (currentTeamCount >= organization.maxTeams) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: `Organization has reached maximum team limit (${organization.maxTeams})`,
				});
			}

			// Create team
			const team = await prisma.team.create({
				data: {
					name,
					description,
					organizationId,
					settings,
					isActive: true,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Add creator as team member with appropriate role
			const defaultRole = await prisma.role.findFirst({
				where: {
					organizationId,
					name: "Manager",
				},
			});

			if (defaultRole) {
				await prisma.userRole.create({
					data: {
						userId: ctx.user.id,
						roleId: defaultRole.id,
						teamId: team.id,
						organizationId,
						assignedBy: ctx.user.id,
						assignedAt: new Date(),
						isActive: true,
						createdAt: new Date(),
						updatedAt: new Date(),
					},
				});
			}

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team.self_service_created",
				category: "TEAM_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Team",
				resourceId: team.id,
				action: "CREATE",
				description: `Team ${team.name} created via self-service`,
				details: { organizationId },
			});

			return { team };
		}),

	// Get organization users
	getOrganizationUsers: protectedProcedure
		.input(z.object({
			organizationId: z.string(),
			limit: z.number().min(1).max(100).default(20),
			offset: z.number().min(0).default(0),
			search: z.string().optional(),
		}))
		.use(withAudit("selfService.getOrganizationUsers", "USER_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId, limit, offset, search } = input;

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization",
				});
			}

			const where: any = {
				userRoles: {
					some: {
						organizationId,
						isActive: true,
					},
				},
				...(search && {
					OR: [
						{ name: { contains: search, mode: "insensitive" as const } },
						{ email: { contains: search, mode: "insensitive" as const } },
					],
				}),
			};

			const [users, total] = await Promise.all([
				prisma.user.findMany({
					where,
					include: {
						userRoles: {
							where: { organizationId, isActive: true },
							include: {
								role: {
									select: {
										id: true,
										name: true,
										description: true,
									},
								},
								team: {
									select: {
										id: true,
										name: true,
									},
								},
							},
						},
					},
					take: limit,
					skip: offset,
					orderBy: { name: "asc" },
				}),
				prisma.user.count({ where }),
			]);

			return {
				users,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Update user role in organization
	updateUserRole: protectedProcedure
		.input(updateUserRoleSchema)
		.use(withAudit("selfService.updateUserRole", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { organizationId, userId, roleId, teamId } = input;

			// Verify user has admin access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
					role: {
						name: { in: ["Owner", "Admin"] },
					},
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You need admin privileges to manage user roles",
				});
			}

			// Verify target user exists in organization
			const targetUserRole = await prisma.userRole.findFirst({
				where: {
					userId,
					organizationId,
					isActive: true,
				},
			});

			if (!targetUserRole) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "User not found in organization",
				});
			}

			// Verify role exists
			const newRole = await prisma.role.findUnique({
				where: { id: roleId },
			});

			if (!newRole) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Role not found",
				});
			}

			// Update user role
			const updatedUserRole = await prisma.userRole.update({
				where: { id: targetUserRole.id },
				data: {
					roleId,
					...(teamId && { teamId }),
					updatedAt: new Date(),
				},
				include: {
					user: {
						select: {
							id: true,
							name: true,
							email: true,
						},
					},
					role: {
						select: {
							id: true,
							name: true,
							description: true,
						},
					},
					team: {
						select: {
							id: true,
							name: true,
						},
					},
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "user_role.self_service_updated",
				category: "USER_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "UserRole",
				resourceId: updatedUserRole.id,
				action: "UPDATE",
				description: `User role updated via self-service`,
				details: { userId, roleId, teamId },
			});

			return { userRole: updatedUserRole };
		}),

	// Get organization usage data
	getUsageData: protectedProcedure
		.input(getUsageDataSchema)
		.use(withAudit("selfService.getUsageData", "DATA_ACCESS"))
		.query(async ({ ctx, input }) => {
			const { organizationId, startDate, endDate, periodType } = input;

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization's usage data",
				});
			}

			const where: any = {
				organizationId,
				...(startDate && { recordedAt: { gte: startDate } }),
				...(endDate && { recordedAt: { lte: endDate } }),
			};

			const usageMetrics = await prisma.usageMetrics.findMany({
				where,
				orderBy: { recordedAt: "desc" },
			});

			// Group by feature and period
			const usageByFeature = usageMetrics.reduce((acc: any, metric) => {
				if (!acc[metric.feature]) {
					acc[metric.feature] = {
						totalUsage: 0,
						unit: metric.unit,
						count: 0,
						periods: {},
					};
				}
				acc[metric.feature].totalUsage += metric.value;
				acc[metric.feature].count++;

				const periodKey = getPeriodKey(metric.recordedAt, periodType);
				if (!acc[metric.feature].periods[periodKey]) {
					acc[metric.feature].periods[periodKey] = 0;
				}
				acc[metric.feature].periods[periodKey] += metric.value;

				return acc;
			}, {});

			// Calculate averages and format periods
			const processedUsageByFeature = Object.entries(usageByFeature).map(([feature, data]: [string, any]) => ({
				feature,
				...data,
				averageUsage: data.count > 0 ? data.totalUsage / data.count : 0,
				periods: Object.entries(data.periods).map(([period, value]) => ({
					period,
					value,
				})),
			}));

			// Get quota information
			const quota = await prisma.organizationQuota.findUnique({
				where: { organizationId },
			});

			return {
				organizationId,
				usageByFeature: processedUsageByFeature,
				quota,
				summary: {
					totalFeatures: processedUsageByFeature.length,
					totalUsage: usageMetrics.reduce((sum, m) => sum + m.value, 0),
					uniqueFeatures: new Set(usageMetrics.map(m => m.feature)).size,
				},
			};
		}),

	// Update quota settings
	updateQuotaSettings: protectedProcedure
		.input(updateQuotaSettingsSchema)
		.use(withAudit("selfService.updateQuotaSettings", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const {
				organizationId,
				maxUsers,
				maxTeams,
				maxStorage,
				maxApiCalls,
				enableAlerts,
				alertThreshold,
			} = input;

			// Verify user has admin access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
					role: {
						name: { in: ["Owner", "Admin"] },
					},
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You need admin privileges to update quota settings",
				});
			}

			// Get current quota
			const existingQuota = await prisma.organizationQuota.findUnique({
				where: { organizationId },
			});

			if (!existingQuota) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization quota not found",
				});
			}

			// Update quota
			const updatedQuota = await prisma.organizationQuota.update({
				where: { organizationId },
				data: {
					...(maxUsers !== undefined && { maxUsers }),
					...(maxTeams !== undefined && { maxTeams }),
					...(maxStorage !== undefined && { maxStorage }),
					...(maxApiCalls !== undefined && { maxApiCalls }),
					...(enableAlerts !== undefined && { enableAlerts }),
					...(alertThreshold !== undefined && { alertThreshold }),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization_quota.updated",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "OrganizationQuota",
				resourceId: updatedQuota.id,
				action: "UPDATE",
				description: `Organization quota settings updated`,
				details: { changes: { maxUsers, maxTeams, maxStorage, maxApiCalls } },
			});

			return { quota: updatedQuota };
		}),

	// Get organization billing information
	getBillingInfo: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("selfService.getBillingInfo", "BILLING"))
		.query(async ({ ctx, input }) => {
			const { organizationId } = input;

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization's billing information",
				});
			}

			const [
				subscriptions,
				billingHistory,
				quota,
			] = await Promise.all([
				prisma.subscription.findMany({
					where: { organizationId },
					orderBy: { createdAt: "desc" },
				}),
				prisma.billingHistory.findMany({
					where: { organizationId },
					orderBy: { eventDate: "desc" },
					take: 10,
				}),
				prisma.organizationQuota.findUnique({
					where: { organizationId },
				}),
			]);

			return {
				subscriptions,
				billingHistory,
				quota,
			};
		}),
});

// Helper function to get period key for grouping
function getPeriodKey(date: Date, periodType: string): string {
	switch (periodType) {
		case "HOURLY":
			return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}-${String(date.getHours()).padStart(2, '0')}`;
		case "DAILY":
			return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
		case "WEEKLY":
			const weekStart = new Date(date);
			weekStart.setDate(weekStart.getDate() - weekStart.getDay());
			return `${weekStart.getFullYear()}-${String(weekStart.getMonth() + 1).padStart(2, '0')}-${String(weekStart.getDate()).padStart(2, '0')}`;
		case "MONTHLY":
			return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
		case "YEARLY":
			return String(date.getFullYear());
		default:
			return date.toISOString().split('T')[0];
	}
}

export type EnterpriseSelfServiceRouter = typeof enterpriseSelfServiceRouter;