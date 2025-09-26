import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, withAudit } from "../lib/trpc";

// Input validation schemas for enterprise analytics
const organizationUsageSchema = z.object({
	organizationId: z.string(),
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	periodType: z.enum(["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("DAILY"),
	feature: z.string().optional(),
});

const teamPerformanceSchema = z.object({
	organizationId: z.string(),
	teamId: z.string().optional(),
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	metrics: z.array(z.string()).optional(),
});

const billingAnalyticsSchema = z.object({
	organizationId: z.string(),
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	groupBy: z.enum(["day", "week", "month", "year"]).default("month"),
});

const organizationReportSchema = z.object({
	organizationId: z.string(),
	name: z.string(),
	description: z.string().optional(),
	reportType: z.enum(["usage", "performance", "billing", "custom"]),
	filters: z.record(z.any()).optional(),
	chartType: z.enum(["line", "bar", "pie", "table"]).default("table"),
	schedule: z.object({
		frequency: z.enum(["daily", "weekly", "monthly"]),
		time: z.string(),
		recipients: z.array(z.string()),
	}).optional(),
});

const usageAlertSchema = z.object({
	organizationId: z.string(),
	name: z.string(),
	metric: z.string(),
	operator: z.enum(["gt", "gte", "lt", "lte", "eq", "ne"]),
	threshold: z.number(),
	period: z.enum(["5m", "15m", "1h", "24h"]).default("1h"),
	enabled: z.boolean().default(true),
	notificationChannels: z.array(z.enum(["email", "in_app", "webhook"])).default(["email"]),
});

const realTimeMetricsSchema = z.object({
	organizationId: z.string(),
	interval: z.enum(["5s", "10s", "30s", "1m", "5m"]).default("30s"),
	metrics: z.array(z.string()).optional(),
});

export const enterpriseAnalyticsRouter = router({
	// Organization Usage APIs
	getOrganizationUsage: adminProcedure
		.input(organizationUsageSchema)
		.use(withAudit("analytics.getOrganizationUsage", "DATA_ACCESS"))
		.query(async ({ ctx, input }) => {
			const { organizationId, startDate, endDate, periodType, feature } = input;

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
					message: "You don't have access to this organization's analytics",
				});
			}

			const where: any = {
				organizationId,
				...(startDate && { recordedAt: { gte: startDate } }),
				...(endDate && { recordedAt: { lte: endDate } }),
				...(feature && { feature }),
			};

			const usageMetrics = await prisma.usageMetrics.findMany({
				where,
				orderBy: { recordedAt: "desc" },
			});

			// Group by feature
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

				// Group by period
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

			return {
				organizationId,
				usageByFeature: processedUsageByFeature,
				summary: {
					totalFeatures: processedUsageByFeature.length,
					totalUsage: usageMetrics.reduce((sum, m) => sum + m.value, 0),
					uniqueFeatures: new Set(usageMetrics.map(m => m.feature)).size,
				},
			};
		}),

	// Team Performance APIs
	getTeamPerformance: adminProcedure
		.input(teamPerformanceSchema)
		.use(withAudit("analytics.getTeamPerformance", "DATA_ACCESS"))
		.query(async ({ ctx, input }) => {
			const { organizationId, teamId, startDate, endDate, metrics } = input;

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
					message: "You don't have access to this organization's analytics",
				});
			}

			const where: any = {
				organizationId,
				...(teamId && { teamId }),
				...(startDate && { timestamp: { gte: startDate } }),
				...(endDate && { timestamp: { lte: endDate } }),
			};

			// Get user activity from audit logs
			const userActivities = await prisma.auditLog.findMany({
				where: {
					...where,
					actorType: "USER",
					event: {
						category: {
							in: ["AUTHENTICATION", "DATA_ACCESS", "USER_MANAGEMENT"],
						},
					},
				},
				include: {
					event: true,
					user: {
						select: {
							id: true,
							name: true,
							email: true,
						},
					},
				},
				orderBy: { timestamp: "desc" },
			});

			// Get team members
			const teamMembers = await prisma.userRole.findMany({
				where: {
					organizationId,
					...(teamId && { teamId }),
					isActive: true,
				},
				include: {
					user: {
						select: {
							id: true,
							name: true,
							email: true,
							lastLoginAt: true,
						},
					},
				},
			});

			// Calculate team performance metrics
			const memberMetrics = teamMembers.map(member => {
				const memberActivities = userActivities.filter(activity => activity.actorId === member.userId);
				const lastLogin = member.user.lastLoginAt;
				const isActive = lastLogin && new Date(lastLogin).getTime() > Date.now() - 7 * 24 * 60 * 60 * 1000;

				return {
					userId: member.userId,
					userName: member.user.name,
					userEmail: member.user.email,
					role: member.role.name,
					lastLogin,
					isActive,
					totalActivities: memberActivities.length,
					activitiesByCategory: memberActivities.reduce((acc: any, activity) => {
						const category = activity.event.category;
						acc[category] = (acc[category] || 0) + 1;
						return acc;
					}, {}),
					recentActivity: memberActivities.slice(0, 5),
				};
			});

			// Calculate team-level metrics
			const teamMetrics = {
				totalMembers: teamMembers.length,
				activeMembers: memberMetrics.filter(m => m.isActive).length,
				totalActivities: userActivities.length,
				averageActivitiesPerMember: teamMembers.length > 0 ? userActivities.length / teamMembers.length : 0,
				activityByCategory: userActivities.reduce((acc: any, activity) => {
					const category = activity.event.category;
					acc[category] = (acc[category] || 0) + 1;
					return acc;
				}, {}),
			};

			return {
				organizationId,
				teamId,
				memberMetrics,
				teamMetrics,
				summary: {
					totalMembers: teamMetrics.totalMembers,
					activeMembers: teamMetrics.activeMembers,
					activityRate: teamMetrics.averageActivitiesPerMember,
				},
			};
		}),

	// Billing Analytics APIs
	getBillingAnalytics: adminProcedure
		.input(billingAnalyticsSchema)
		.use(withAudit("analytics.getBillingAnalytics", "BILLING"))
		.query(async ({ ctx, input }) => {
			const { organizationId, startDate, endDate, groupBy } = input;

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
					message: "You don't have access to this organization's billing analytics",
				});
			}

			const where: any = {
				organizationId,
				...(startDate && { eventDate: { gte: startDate } }),
				...(endDate && { eventDate: { lte: endDate } }),
			};

			const billingHistory = await prisma.billingHistory.findMany({
				where,
				include: {
					subscription: true,
				},
				orderBy: { eventDate: "asc" },
			});

			// Group billing data by period
			const billingByPeriod = billingHistory.reduce((acc: any, record) => {
				let period: string;

				switch (groupBy) {
					case "day":
						period = record.eventDate.toISOString().split('T')[0];
						break;
					case "week":
						const weekStart = new Date(record.eventDate);
						weekStart.setDate(weekStart.getDate() - weekStart.getDay());
						period = weekStart.toISOString().split('T')[0];
						break;
					case "month":
						period = `${record.eventDate.getFullYear()}-${String(record.eventDate.getMonth() + 1).padStart(2, '0')}`;
						break;
					case "year":
						period = String(record.eventDate.getFullYear());
						break;
					default:
						period = record.eventDate.toISOString().split('T')[0];
				}

				if (!acc[period]) {
					acc[period] = {
						totalAmount: 0,
						transactionCount: 0,
						events: {},
					};
				}

				acc[period].totalAmount += record.amount;
				acc[period].transactionCount++;

				if (!acc[period].events[record.eventType]) {
					acc[period].events[record.eventType] = 0;
				}
				acc[period].events[record.eventType]++;

				return acc;
			}, {});

			// Calculate budget tracking
			const currentMonth = new Date().getMonth();
			const currentYear = new Date().getFullYear();
			const monthlySpending = billingHistory
				.filter(record =>
					record.eventDate.getMonth() === currentMonth &&
					record.eventDate.getFullYear() === currentYear
				)
				.reduce((sum, record) => sum + record.amount, 0);

			// Get subscription information
			const subscriptions = await prisma.subscription.findMany({
				where: { organizationId },
				include: {
					_count: {
						select: {
							billingHistory: true,
						},
					},
				},
			});

			const totalBudget = subscriptions.reduce((sum, sub) => sum + (sub.unitAmount * sub.quantity), 0);
			const budgetUtilization = totalBudget > 0 ? (monthlySpending / totalBudget) * 100 : 0;

			return {
				organizationId,
				billingByPeriod,
				currentSpending: {
					monthly: monthlySpending / 100,
					budgetUtilization,
					budgetRemaining: totalBudget > 0 ? (totalBudget - monthlySpending) / 100 : 0,
				},
				subscriptions: subscriptions.map(sub => ({
					id: sub.id,
					planName: sub.planName,
					status: sub.status,
					unitAmount: sub.unitAmount / 100,
					quantity: sub.quantity,
					billingCycle: sub.billingCycle,
					billingHistoryCount: sub._count.billingHistory,
				})),
				summary: {
					totalSpent: billingHistory.reduce((sum, record) => sum + record.amount, 0) / 100,
					totalTransactions: billingHistory.length,
					averageTransaction: billingHistory.length > 0 ?
						billingHistory.reduce((sum, record) => sum + record.amount, 0) / billingHistory.length / 100 : 0,
				},
			};
		}),

	// Custom Reports APIs
	createOrganizationReport: adminProcedure
		.input(organizationReportSchema)
		.use(withAudit("analytics.createOrganizationReport", "DATA_ACCESS"))
		.mutation(async ({ ctx, input }) => {
			const { organizationId, name, description, reportType, filters, chartType, schedule } = input;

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
					message: "You don't have access to create reports for this organization",
				});
			}

			const report = await prisma.customReport.create({
				data: {
					name,
					description,
					dataSource: reportType,
					filters: { ...filters, organizationId },
					aggregations: [{
						field: "value",
						function: "sum" as const,
					}],
					groupBy: ["feature"],
					chartType,
					schedule,
					createdBy: ctx.user.id,
					isActive: true,
				},
			});

			return { report };
		}),

	getOrganizationReports: adminProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("analytics.getOrganizationReports", "DATA_ACCESS"))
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
					message: "You don't have access to this organization's reports",
				});
			}

			const reports = await prisma.customReport.findMany({
				where: {
					filters: {
						path: ["organizationId"],
						equals: organizationId,
					},
					isActive: true,
				},
				include: {
					createdByUser: {
						select: {
							id: true,
							name: true,
							email: true,
						},
					},
					executions: {
						take: 5,
						orderBy: { startedAt: "desc" },
					},
				},
				orderBy: { createdAt: "desc" },
			});

			return { reports };
		}),

	// Usage Alerts APIs
	createUsageAlert: adminProcedure
		.input(usageAlertSchema)
		.use(withAudit("analytics.createUsageAlert", "DATA_ACCESS"))
		.mutation(async ({ ctx, input }) => {
			const { organizationId, name, metric, operator, threshold, period, enabled, notificationChannels } = input;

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
					message: "You don't have access to create alerts for this organization",
				});
			}

			const alert = await prisma.analyticsAlert.create({
				data: {
					name,
					metric,
					operator,
					threshold,
					period,
					enabled,
					createdBy: ctx.user.id,
				},
			});

			// Create notification preferences for the alert
			for (const channel of notificationChannels) {
				await prisma.notificationPreference.upsert({
					where: {
						userId_notificationType_channel_organizationId: {
							userId: ctx.user.id,
							notificationType: `alert_${alert.id}`,
							channel: channel.toUpperCase() as any,
							organizationId,
						},
					},
					update: {
						isEnabled: true,
					},
					create: {
						userId: ctx.user.id,
						organizationId,
						notificationType: `alert_${alert.id}`,
						channel: channel.toUpperCase() as any,
						isEnabled: true,
					},
				});
			}

			return { alert };
		}),

	getOrganizationAlerts: adminProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("analytics.getOrganizationAlerts", "DATA_ACCESS"))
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
					message: "You don't have access to this organization's alerts",
				});
			}

			const alerts = await prisma.analyticsAlert.findMany({
				where: {
					enabled: true,
					createdBy: ctx.user.id,
				},
				include: {
					createdByUser: {
						select: {
							id: true,
							name: true,
							email: true,
						},
					},
					triggers: {
						take: 10,
						orderBy: { triggeredAt: "desc" },
					},
				},
				orderBy: { createdAt: "desc" },
			});

			return { alerts };
		}),

	// Real-time organization metrics
	getOrganizationRealTimeMetrics: adminProcedure
		.input(realTimeMetricsSchema)
		.use(withAudit("analytics.getOrganizationRealTimeMetrics", "DATA_ACCESS"))
		.query(async ({ ctx, input }) => {
			const { organizationId, interval, metrics } = input;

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
					message: "You don't have access to this organization's real-time metrics",
				});
			}

			const now = new Date();
			const intervalMs = interval === "5s" ? 5000 : interval === "10s" ? 10000 : interval === "30s" ? 30000 : interval === "1m" ? 60000 : 300000;

			// Get real-time metrics for the organization
			const [
				activeUsers,
				apiCalls,
				featureUsage,
				errors,
			] = await Promise.all([
				prisma.user.count({
					where: {
						userRoles: {
							some: {
								organizationId,
								isActive: true,
							},
						},
						lastLoginAt: {
							gte: new Date(now.getTime() - intervalMs),
						},
					},
				}),
				prisma.auditLog.count({
					where: {
						organizationId,
						timestamp: {
							gte: new Date(now.getTime() - intervalMs),
						},
						event: {
							category: "DATA_ACCESS",
						},
					},
				}),
				prisma.usageMetrics.aggregate({
					where: {
						organizationId,
						recordedAt: {
							gte: new Date(now.getTime() - intervalMs),
						},
					},
					_sum: {
						value: true,
					},
				}),
				prisma.auditLog.count({
					where: {
						organizationId,
						timestamp: {
							gte: new Date(now.getTime() - intervalMs),
						},
						status: "ERROR",
					},
				}),
			]);

			const requestedMetrics = metrics || ["activeUsers", "apiCalls", "featureUsage", "errors"];

			return {
				organizationId,
				timestamp: now,
				interval,
				metrics: {
					...(requestedMetrics.includes("activeUsers") && { activeUsers }),
					...(requestedMetrics.includes("apiCalls") && { apiCalls }),
					...(requestedMetrics.includes("featureUsage") && { featureUsage: featureUsage._sum.value || 0 }),
					...(requestedMetrics.includes("errors") && { errors }),
				},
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

export type EnterpriseAnalyticsRouter = typeof enterpriseAnalyticsRouter;