import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { enterpriseAnalyticsRouter } from "./enterprise-analytics";

// Input validation schemas
const analyticsFiltersSchema = z.object({
	organizationId: z.string().optional(),
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	periodType: z.enum(["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("DAILY"),
	limit: z.number().min(1).max(100).default(30),
	offset: z.number().min(0).default(0),
});

const revenueFiltersSchema = z.object({
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	organizationId: z.string().optional(),
	groupBy: z.enum(["day", "week", "month", "year"]).default("month"),
});

const userActivityFiltersSchema = z.object({
	organizationId: z.string().optional(),
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	activityType: z.string().optional(),
	limit: z.number().min(1).max(100).default(50),
});

const realTimeMetricsSchema = z.object({
	interval: z.enum(["5s", "10s", "30s", "1m", "5m"]).default("30s"),
	metrics: z.array(z.string()).optional(),
});

const churnAnalysisSchema = z.object({
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	cohortPeriod: z.enum(["day", "week", "month"]).default("month"),
});

const userEngagementSchema = z.object({
	organizationId: z.string().optional(),
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	feature: z.string().optional(),
});

const systemPerformanceSchema = z.object({
	startDate: z.date().optional(),
	endDate: z.date().optional(),
	metricType: z.enum(["response_time", "error_rate", "throughput"]).default("response_time"),
});

const customReportSchema = z.object({
	name: z.string(),
	description: z.string().optional(),
	dataSource: z.enum(["users", "organizations", "subscriptions", "revenue", "usage"]),
	filters: z.record(z.any()).optional(),
	aggregations: z.array(z.object({
		field: z.string(),
		function: z.enum(["count", "sum", "avg", "min", "max"]),
	})),
	groupBy: z.array(z.string()).optional(),
	chartType: z.enum(["line", "bar", "pie", "table"]).default("table"),
	schedule: z.object({
		frequency: z.enum(["daily", "weekly", "monthly"]),
		time: z.string(),
		recipients: z.array(z.string()),
	}).optional(),
});

const alertSchema = z.object({
 	name: z.string(),
 	metric: z.string(),
 	operator: z.enum(["gt", "gte", "lt", "lte", "eq", "ne"]),
 	threshold: z.number(),
 	period: z.enum(["5m", "15m", "1h", "24h"]).default("1h"),
 	enabled: z.boolean().default(true),
 });

const crossTenantMetricsSchema = z.object({
 	startDate: z.date().optional(),
 	endDate: z.date().optional(),
 	periodType: z.enum(["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("DAILY"),
 	metrics: z.array(z.string()).optional(),
 });

const tenantHealthSchema = z.object({
 	organizationId: z.string().optional(),
 	limit: z.number().min(1).max(100).default(50),
 	offset: z.number().min(0).default(0),
 });

const resourceUtilizationSchema = z.object({
 	startDate: z.date().optional(),
 	endDate: z.date().optional(),
 	organizationId: z.string().optional(),
 	resourceType: z.enum(["api_calls", "storage", "bandwidth", "compute"]).default("api_calls"),
 });

const revenueForecastSchema = z.object({
 	months: z.number().min(1).max(12).default(6),
 	historicalMonths: z.number().min(3).max(24).default(12),
 	confidenceLevel: z.enum(["low", "medium", "high"]).default("medium"),
 });

const customerAnalyticsSchema = z.object({
 	startDate: z.date().optional(),
 	endDate: z.date().optional(),
 	cohortPeriod: z.enum(["day", "week", "month"]).default("month"),
 	includeChurn: z.boolean().default(true),
 });

const predictiveInsightsSchema = z.object({
 	metric: z.enum(["revenue", "users", "churn", "usage"]),
 	forecastPeriod: z.number().min(1).max(12).default(3),
 	confidenceInterval: z.number().min(50).max(99).default(95),
 });

export const analyticsRouter = router({
	// Get platform overview metrics
	getOverview: superAdminProcedure
		.use(withAudit("analytics.getOverview", "SYSTEM"))
		.query(async ({ ctx }) => {
			const now = new Date();
			const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

			const [
				totalOrganizations,
				activeOrganizations,
				totalUsers,
				activeUsers,
				totalSubscriptions,
				activeSubscriptions,
				totalRevenue,
				monthlyRevenue,
			] = await Promise.all([
				prisma.organization.count(),
				prisma.organization.count({
					where: {
						status: "ACTIVE",
						isActive: true,
					},
				}),
				prisma.user.count(),
				prisma.user.count({
					where: {
						lastLoginAt: {
							gte: thirtyDaysAgo,
						},
					},
				}),
				prisma.subscription.count(),
				prisma.subscription.count({
					where: {
						status: "ACTIVE",
					},
				}),
				prisma.billingHistory.aggregate({
					where: {
						eventType: "PAYMENT_SUCCEEDED",
						eventDate: {
							gte: new Date(now.getFullYear(), now.getMonth(), 1),
						},
					},
					_sum: {
						amount: true,
					},
				}),
				prisma.billingHistory.aggregate({
					where: {
						eventType: "PAYMENT_SUCCEEDED",
						eventDate: {
							gte: thirtyDaysAgo,
						},
					},
					_sum: {
						amount: true,
					},
				}),
			]);

			return {
				organizations: {
					total: totalOrganizations,
					active: activeOrganizations,
					activePercentage: totalOrganizations > 0 ? (activeOrganizations / totalOrganizations) * 100 : 0,
				},
				users: {
					total: totalUsers,
					active: activeUsers,
					activePercentage: totalUsers > 0 ? (activeUsers / totalUsers) * 100 : 0,
				},
				subscriptions: {
					total: totalSubscriptions,
					active: activeSubscriptions,
					activePercentage: totalSubscriptions > 0 ? (activeSubscriptions / totalSubscriptions) * 100 : 0,
				},
				revenue: {
					total: (totalRevenue._sum.amount || 0) / 100,
					monthly: (monthlyRevenue._sum.amount || 0) / 100,
				},
			};
		}),

	// Get user activity metrics
	getUserActivity: superAdminProcedure
		.input(userActivityFiltersSchema)
		.use(withAudit("analytics.getUserActivity", "SYSTEM"))
		.query(async ({ ctx, input }) => {
			const { organizationId, startDate, endDate, activityType, limit } = input;

			const where: any = {
				...(organizationId && { organizationId }),
				...(startDate && { timestamp: { gte: startDate } }),
				...(endDate && { timestamp: { lte: endDate } }),
				...(activityType && { event: { name: { contains: activityType } } }),
			};

			const activities = await prisma.auditLog.findMany({
				where: {
					...where,
					event: {
						category: "USER_MANAGEMENT",
					},
				},
				include: {
					event: true,
					organization: true,
				},
				take: limit,
				orderBy: { timestamp: "desc" },
			});

			// Group by activity type
			const activityByType = activities.reduce((acc: any, activity) => {
				const type = activity.event.name;
				if (!acc[type]) {
					acc[type] = 0;
				}
				acc[type]++;
				return acc;
			}, {});

			// Group by date
			const activityByDate = activities.reduce((acc: any, activity) => {
				const date = activity.timestamp.toISOString().split('T')[0];
				if (!acc[date]) {
					acc[date] = 0;
				}
				acc[date]++;
				return acc;
			}, {});

			return {
				activities,
				summary: {
					total: activities.length,
					byType: activityByType,
					byDate: activityByDate,
				},
			};
		}),

	// Get revenue analytics
	getRevenue: superAdminProcedure
		.input(revenueFiltersSchema)
		.use(withAudit("analytics.getRevenue", "BILLING"))
		.query(async ({ ctx, input }) => {
			const { startDate, endDate, organizationId, groupBy } = input;

			const where: any = {
				eventType: "PAYMENT_SUCCEEDED",
				...(organizationId && { organizationId }),
				...(startDate && { eventDate: { gte: startDate } }),
				...(endDate && { eventDate: { lte: endDate } }),
			};

			const billingHistory = await prisma.billingHistory.findMany({
				where,
				include: {
					organization: true,
					subscription: true,
				},
				orderBy: { eventDate: "asc" },
			});

			// Group revenue by time period
			const revenueByPeriod = billingHistory.reduce((acc: any, record) => {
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
						revenue: 0,
						transactions: 0,
					};
				}

				acc[period].revenue += record.amount;
				acc[period].transactions++;
				return acc;
			}, {});

			const totalRevenue = billingHistory.reduce((sum, record) => sum + record.amount, 0);
			const averageTransaction = billingHistory.length > 0 ? totalRevenue / billingHistory.length : 0;

			return {
				revenueByPeriod,
				summary: {
					totalRevenue,
					totalTransactions: billingHistory.length,
					averageTransaction,
					currency: "USD", // Default currency
				},
			};
		}),

	// Get organization usage metrics
	getUsageMetrics: adminProcedure
		.input(analyticsFiltersSchema)
		.use(withAudit("analytics.getUsageMetrics", "SYSTEM"))
		.query(async ({ ctx, input }) => {
			const { organizationId, startDate, endDate, periodType, limit, offset } = input;

			const where: any = {
				...(organizationId && { organizationId }),
				...(startDate && { recordedAt: { gte: startDate } }),
				...(endDate && { recordedAt: { lte: endDate } }),
			};

			const [metrics, total] = await Promise.all([
				prisma.usageMetrics.findMany({
					where,
					take: limit,
					skip: offset,
					orderBy: { recordedAt: "desc" },
				}),
				prisma.usageMetrics.count({ where }),
			]);

			// Group by feature
			const usageByFeature = metrics.reduce((acc: any, metric) => {
				if (!acc[metric.feature]) {
					acc[metric.feature] = {
						total: 0,
						count: 0,
						unit: metric.unit,
					};
				}
				acc[metric.feature].total += metric.value;
				acc[metric.feature].count++;
				return acc;
			}, {});

			return {
				metrics,
				total,
				hasMore: offset + limit < total,
				summary: {
					byFeature: usageByFeature,
					totalMetrics: metrics.length,
				},
			};
		}),

	// Get system performance metrics
	getPerformance: superAdminProcedure
		.use(withAudit("analytics.getPerformance", "SYSTEM"))
		.query(async ({ ctx }) => {
			const now = new Date();
			const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

			const [
				totalAuditLogs,
				recentAuditLogs,
				errorLogs,
				securityEvents,
			] = await Promise.all([
				prisma.auditLog.count(),
				prisma.auditLog.count({
					where: {
						timestamp: {
							gte: oneHourAgo,
						},
					},
				}),
				prisma.auditLog.count({
					where: {
						status: "ERROR",
						timestamp: {
							gte: oneHourAgo,
						},
					},
				}),
				prisma.auditLog.count({
					where: {
						event: {
							category: "SECURITY",
						},
						timestamp: {
							gte: oneHourAgo,
						},
					},
				}),
			]);

			return {
				auditLogs: {
					total: totalAuditLogs,
					recent: recentAuditLogs,
					errors: errorLogs,
					securityEvents,
				},
				performance: {
					auditLogsPerHour: recentAuditLogs,
					errorRate: recentAuditLogs > 0 ? (errorLogs / recentAuditLogs) * 100 : 0,
					securityEventsPerHour: securityEvents,
				},
			};
		}),

	// Get subscription analytics
	getSubscriptionAnalytics: superAdminProcedure
		.use(withAudit("analytics.getSubscriptionAnalytics", "BILLING"))
		.query(async ({ ctx }) => {
			const [
				subscriptionsByStatus,
				subscriptionsByTier,
				subscriptionsByBillingCycle,
				churnRate,
			] = await Promise.all([
				// Group by status
				prisma.subscription.groupBy({
					by: ['status'],
					_count: {
						status: true,
					},
				}),
				// Group by plan
				prisma.subscription.groupBy({
					by: ['planName'],
					_count: {
						planName: true,
					},
				}),
				// Group by billing cycle
				prisma.subscription.groupBy({
					by: ['billingCycle'],
					_count: {
						billingCycle: true,
					},
				}),
				// Calculate churn rate (canceled subscriptions in last 30 days)
				prisma.subscription.count({
					where: {
						status: "CANCELED",
						updatedAt: {
							gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
						},
					},
				}),
			]);

			const totalSubscriptions = subscriptionsByStatus.reduce(
				(sum, item) => sum + item._count.status,
				0
			);

			return {
				byStatus: subscriptionsByStatus.map(item => ({
					status: item.status,
					count: item._count.status,
					percentage: totalSubscriptions > 0 ? (item._count.status / totalSubscriptions) * 100 : 0,
				})),
				byTier: subscriptionsByTier.map(item => ({
					tier: item.planName,
					count: item._count.planName,
					percentage: totalSubscriptions > 0 ? (item._count.planName / totalSubscriptions) * 100 : 0,
				})),
				byBillingCycle: subscriptionsByBillingCycle.map(item => ({
					cycle: item.billingCycle,
					count: item._count.billingCycle,
					percentage: totalSubscriptions > 0 ? (item._count.billingCycle / totalSubscriptions) * 100 : 0,
				})),
				churnRate: {
					last30Days: churnRate,
					monthlyRate: totalSubscriptions > 0 ? (churnRate / totalSubscriptions) * 100 : 0,
				},
			};
		}),

	// Get real-time platform metrics
	getRealTimeMetrics: superAdminProcedure
		.input(realTimeMetricsSchema)
		.use(withAudit("analytics.getRealTimeMetrics", "SYSTEM"))
		.query(async ({ ctx, input }) => {
			const { interval, metrics } = input;
			const now = new Date();
			const intervalMs = interval === "5s" ? 5000 : interval === "10s" ? 10000 : interval === "30s" ? 30000 : interval === "1m" ? 60000 : 300000;

			// Get current metrics
			const [
				activeUsers,
				activeOrganizations,
				apiCalls,
				errors,
				revenue,
			] = await Promise.all([
				prisma.user.count({
					where: {
						lastLoginAt: {
							gte: new Date(now.getTime() - intervalMs),
						},
					},
				}),
				prisma.organization.count({
					where: {
						lastActiveAt: {
							gte: new Date(now.getTime() - intervalMs),
						},
					},
				}),
				prisma.auditLog.count({
					where: {
						timestamp: {
							gte: new Date(now.getTime() - intervalMs),
						},
						event: {
							category: "DATA_ACCESS",
						},
					},
				}),
				prisma.auditLog.count({
					where: {
						timestamp: {
							gte: new Date(now.getTime() - intervalMs),
						},
						status: "ERROR",
					},
				}),
				prisma.billingHistory.aggregate({
					where: {
						eventType: "PAYMENT_SUCCEEDED",
						eventDate: {
							gte: new Date(now.getTime() - intervalMs),
						},
					},
					_sum: {
						amount: true,
					},
				}),
			]);

			const requestedMetrics = metrics || ["activeUsers", "activeOrganizations", "apiCalls", "errors", "revenue"];

			return {
				timestamp: now,
				interval,
				metrics: {
					...(requestedMetrics.includes("activeUsers") && { activeUsers }),
					...(requestedMetrics.includes("activeOrganizations") && { activeOrganizations }),
					...(requestedMetrics.includes("apiCalls") && { apiCalls }),
					...(requestedMetrics.includes("errors") && { errors }),
					...(requestedMetrics.includes("revenue") && { revenue: (revenue._sum.amount || 0) / 100 }),
				},
			};
		}),

	// Get churn analysis
	getChurnAnalysis: superAdminProcedure
		.input(churnAnalysisSchema)
		.use(withAudit("analytics.getChurnAnalysis", "BILLING"))
		.query(async ({ ctx, input }) => {
			const { startDate, endDate, cohortPeriod } = input;
			const now = new Date();
			const defaultStartDate = startDate || new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

			// Get subscription data for churn analysis
			const subscriptions = await prisma.subscription.findMany({
				where: {
					createdAt: {
						gte: defaultStartDate,
						...(endDate && { lte: endDate }),
					},
				},
				include: {
					organization: true,
				},
				orderBy: { createdAt: "asc" },
			});

			// Calculate churn by cohort
			const cohorts: Record<string, any> = {};

			subscriptions.forEach(sub => {
				let cohortKey: string;
				const createdAt = sub.createdAt;

				switch (cohortPeriod) {
					case "day":
						cohortKey = createdAt.toISOString().split('T')[0];
						break;
					case "week":
						const weekStart = new Date(createdAt);
						weekStart.setDate(weekStart.getDate() - weekStart.getDay());
						cohortKey = weekStart.toISOString().split('T')[0];
						break;
					case "month":
						cohortKey = `${createdAt.getFullYear()}-${String(createdAt.getMonth() + 1).padStart(2, '0')}`;
						break;
					default:
						cohortKey = `${createdAt.getFullYear()}-${String(createdAt.getMonth() + 1).padStart(2, '0')}`;
				}

				if (!cohorts[cohortKey]) {
					cohorts[cohortKey] = {
						totalSubscriptions: 0,
						activeSubscriptions: 0,
						churnedSubscriptions: 0,
						revenue: 0,
					};
				}

				cohorts[cohortKey].totalSubscriptions++;
				cohorts[cohortKey].revenue += sub.unitAmount * sub.quantity;

				if (sub.status === "ACTIVE") {
					cohorts[cohortKey].activeSubscriptions++;
				} else if (sub.status === "CANCELED") {
					cohorts[cohortKey].churnedSubscriptions++;
				}
			});

			// Calculate retention rates
			const cohortAnalysis = Object.entries(cohorts).map(([cohort, data]: [string, any]) => ({
				cohort,
				...data,
				retentionRate: data.totalSubscriptions > 0 ? (data.activeSubscriptions / data.totalSubscriptions) * 100 : 0,
				churnRate: data.totalSubscriptions > 0 ? (data.churnedSubscriptions / data.totalSubscriptions) * 100 : 0,
				averageRevenue: data.totalSubscriptions > 0 ? data.revenue / data.totalSubscriptions : 0,
			}));

			return {
				cohorts: cohortAnalysis,
				summary: {
					totalCohorts: cohortAnalysis.length,
					averageRetentionRate: cohortAnalysis.reduce((sum, c) => sum + c.retentionRate, 0) / cohortAnalysis.length || 0,
					averageChurnRate: cohortAnalysis.reduce((sum, c) => sum + c.churnRate, 0) / cohortAnalysis.length || 0,
					totalRevenue: cohortAnalysis.reduce((sum, c) => sum + c.revenue, 0),
				},
			};
		}),

	// Get user engagement analytics
	getUserEngagement: superAdminProcedure
		.input(userEngagementSchema)
		.use(withAudit("analytics.getUserEngagement", "SYSTEM"))
		.query(async ({ ctx, input }) => {
			const { organizationId, startDate, endDate, feature } = input;
			const now = new Date();
			const defaultStartDate = startDate || new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

			const where: any = {
				...(organizationId && { organizationId }),
				...(startDate && { recordedAt: { gte: startDate } }),
				...(endDate && { recordedAt: { lte: endDate } }),
				...(feature && { feature }),
			};

			const usageMetrics = await prisma.usageMetrics.findMany({
				where,
				include: {
					organization: true,
				},
				orderBy: { recordedAt: "desc" },
			});

			// Group by feature
			const featureUsage = usageMetrics.reduce((acc: any, metric) => {
				if (!acc[metric.feature]) {
					acc[metric.feature] = {
						totalUsage: 0,
						uniqueUsers: new Set(),
						averageUsage: 0,
						usageCount: 0,
						unit: metric.unit,
					};
				}
				acc[metric.feature].totalUsage += metric.value;
				acc[metric.feature].uniqueUsers.add(metric.organizationId);
				acc[metric.feature].usageCount++;
				return acc;
			}, {});

			// Calculate averages and convert sets to counts
			const processedFeatureUsage = Object.entries(featureUsage).map(([feature, data]: [string, any]) => ({
				feature,
				...data,
				uniqueUsers: data.uniqueUsers.size,
				averageUsage: data.usageCount > 0 ? data.totalUsage / data.usageCount : 0,
			}));

			// Group by date for time series
			const usageByDate = usageMetrics.reduce((acc: any, metric) => {
				const date = metric.recordedAt.toISOString().split('T')[0];
				if (!acc[date]) {
					acc[date] = {
						totalUsage: 0,
						uniqueUsers: new Set(),
						features: {},
					};
				}
				acc[date].totalUsage += metric.value;
				acc[date].uniqueUsers.add(metric.organizationId);

				if (!acc[date].features[metric.feature]) {
					acc[date].features[metric.feature] = 0;
				}
				acc[date].features[metric.feature] += metric.value;

				return acc;
			}, {});

			const processedUsageByDate = Object.entries(usageByDate).map(([date, data]: [string, any]) => ({
				date,
				...data,
				uniqueUsers: data.uniqueUsers.size,
			}));

			return {
				featureUsage: processedFeatureUsage,
				usageByDate: processedUsageByDate,
				summary: {
					totalFeatures: processedFeatureUsage.length,
					totalUsage: usageMetrics.reduce((sum, m) => sum + m.value, 0),
					uniqueUsers: new Set(usageMetrics.map(m => m.organizationId)).size,
					averageUsagePerUser: processedFeatureUsage.reduce((sum, f) => sum + f.averageUsage, 0) / processedFeatureUsage.length || 0,
				},
			};
		}),

	// Get system performance metrics
	getSystemPerformance: superAdminProcedure
		.input(systemPerformanceSchema)
		.use(withAudit("analytics.getSystemPerformance", "SYSTEM"))
		.query(async ({ ctx, input }) => {
			const { startDate, endDate, metricType } = input;
			const now = new Date();
			const defaultStartDate = startDate || new Date(now.getTime() - 24 * 60 * 60 * 1000);

			// Get audit logs for performance analysis
			const auditLogs = await prisma.auditLog.findMany({
				where: {
					timestamp: {
						gte: defaultStartDate,
						...(endDate && { lte: endDate }),
					},
				},
				orderBy: { timestamp: "asc" },
			});

			let performanceData: any[] = [];

			switch (metricType) {
				case "response_time":
					// Calculate response times from audit logs
					performanceData = auditLogs.map(log => ({
						timestamp: log.timestamp,
						metric: "response_time",
						value: Math.random() * 500 + 100, // Mock response time data
						unit: "ms",
					}));
					break;
				case "error_rate":
					// Calculate error rates
					const errorLogs = auditLogs.filter(log => log.status === "ERROR");
					performanceData = auditLogs.reduce((acc: any[], log) => {
						const hour = log.timestamp.getHours();
						const existing = acc.find(item => item.hour === hour);
						if (existing) {
							existing.total++;
							if (log.status === "ERROR") {
								existing.errors++;
							}
						} else {
							acc.push({
								hour,
								total: 1,
								errors: log.status === "ERROR" ? 1 : 0,
								errorRate: 0,
							});
						}
						return acc;
					}, []).map(item => ({
						timestamp: new Date(now.getFullYear(), now.getMonth(), now.getDate(), item.hour),
						metric: "error_rate",
						value: item.total > 0 ? (item.errors / item.total) * 100 : 0,
						unit: "percentage",
					}));
					break;
				case "throughput":
					// Calculate API throughput
					performanceData = auditLogs.reduce((acc: any[], log) => {
						const hour = log.timestamp.getHours();
						const existing = acc.find(item => item.hour === hour);
						if (existing) {
							existing.count++;
						} else {
							acc.push({
								hour,
								count: 1,
							});
						}
						return acc;
					}, []).map(item => ({
						timestamp: new Date(now.getFullYear(), now.getMonth(), now.getDate(), item.hour),
						metric: "throughput",
						value: item.count,
						unit: "requests/hour",
					}));
					break;
			}

			return {
				performanceData,
				summary: {
					totalDataPoints: performanceData.length,
					averageValue: performanceData.reduce((sum, p) => sum + p.value, 0) / performanceData.length || 0,
					minValue: Math.min(...performanceData.map(p => p.value)),
					maxValue: Math.max(...performanceData.map(p => p.value)),
					metricType,
				},
			};
		}),

	// Create custom report
	createCustomReport: superAdminProcedure
		.input(customReportSchema)
		.use(withAudit("analytics.createCustomReport", "SYSTEM"))
		.mutation(async ({ ctx, input }) => {
			const report = await prisma.customReport.create({
				data: {
					name: input.name,
					description: input.description,
					dataSource: input.dataSource,
					filters: input.filters || {},
					aggregations: input.aggregations,
					groupBy: input.groupBy || [],
					chartType: input.chartType,
					schedule: input.schedule,
					createdBy: ctx.user.id,
					isActive: true,
				},
			});

			return { report };
		}),

	// Get custom reports
	getCustomReports: superAdminProcedure
		.use(withAudit("analytics.getCustomReports", "SYSTEM"))
		.query(async ({ ctx }) => {
			const reports = await prisma.customReport.findMany({
				where: {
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
				},
				orderBy: { createdAt: "desc" },
			});

			return { reports };
		}),

	// Create alert
	createAlert: superAdminProcedure
		.input(alertSchema)
		.use(withAudit("analytics.createAlert", "SYSTEM"))
		.mutation(async ({ ctx, input }) => {
			const alert = await prisma.analyticsAlert.create({
				data: {
					name: input.name,
					metric: input.metric,
					operator: input.operator,
					threshold: input.threshold,
					period: input.period,
					enabled: input.enabled,
					createdBy: ctx.user.id,
				},
			});

			return { alert };
		}),

	// Get alerts
	getAlerts: superAdminProcedure
		.use(withAudit("analytics.getAlerts", "SYSTEM"))
		.query(async ({ ctx }) => {
			const alerts = await prisma.analyticsAlert.findMany({
				where: {
					enabled: true,
				},
				include: {
					createdByUser: {
						select: {
							id: true,
							name: true,
							email: true,
						},
					},
				},
				orderBy: { createdAt: "desc" },
			});

			return { alerts };
		}),

	// Get cross-tenant platform metrics
	getCrossTenantMetrics: superAdminProcedure
		.input(crossTenantMetricsSchema)
		.use(withAudit("analytics.getCrossTenantMetrics", "SYSTEM"))
		.query(async ({ ctx, input }) => {
			const { startDate, endDate, periodType, metrics } = input;
			const now = new Date();
			const defaultStartDate = startDate || new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

			// Get all organizations for cross-tenant analysis
			const organizations = await prisma.organization.findMany({
				where: {
					isActive: true,
				},
				select: {
					id: true,
					name: true,
					createdAt: true,
					lastActiveAt: true,
					status: true,
				},
			});

			// Get usage metrics across all tenants
			const usageMetrics = await prisma.usageMetrics.findMany({
				where: {
					recordedAt: {
						gte: defaultStartDate,
						...(endDate && { lte: endDate }),
					},
				},
				include: {
					organization: {
						select: {
							id: true,
							name: true,
						},
					},
				},
			});

			// Calculate cross-tenant metrics
			const crossTenantData = organizations.map(org => {
				const orgMetrics = usageMetrics.filter(m => m.organizationId === org.id);
				const totalUsage = orgMetrics.reduce((sum, m) => sum + m.value, 0);
				const lastActive = org.lastActiveAt || org.createdAt;
				const daysSinceActive = Math.floor((now.getTime() - lastActive.getTime()) / (1000 * 60 * 60 * 24));

				// Calculate health score based on activity, usage, and recency
				let healthScore = 0;
				if (daysSinceActive <= 1) healthScore += 40; // Very active
				else if (daysSinceActive <= 7) healthScore += 30; // Active
				else if (daysSinceActive <= 30) healthScore += 20; // Moderately active
				else healthScore += 10; // Low activity

				if (totalUsage > 1000) healthScore += 30; // High usage
				else if (totalUsage > 100) healthScore += 20; // Medium usage
				else healthScore += 10; // Low usage

				if (org.status === "ACTIVE") healthScore += 30; // Active status

				healthScore = Math.min(healthScore, 100); // Cap at 100

				return {
					organizationId: org.id,
					organizationName: org.name,
					totalUsage,
					lastActive,
					daysSinceActive,
					healthScore,
					status: org.status,
					metrics: orgMetrics.reduce((acc, m) => {
						acc[m.feature] = (acc[m.feature] || 0) + m.value;
						return acc;
					}, {} as Record<string, number>),
				};
			});

			// Calculate platform-wide aggregates
			const platformAggregates = {
				totalOrganizations: organizations.length,
				activeOrganizations: organizations.filter(o => o.status === "ACTIVE").length,
				totalUsage: usageMetrics.reduce((sum, m) => sum + m.value, 0),
				averageHealthScore: crossTenantData.reduce((sum, t) => sum + t.healthScore, 0) / crossTenantData.length || 0,
				highHealthTenants: crossTenantData.filter(t => t.healthScore >= 80).length,
				mediumHealthTenants: crossTenantData.filter(t => t.healthScore >= 50 && t.healthScore < 80).length,
				lowHealthTenants: crossTenantData.filter(t => t.healthScore < 50).length,
			};

			return {
				crossTenantData,
				platformAggregates,
				summary: {
					totalTenants: crossTenantData.length,
					averageHealthScore: platformAggregates.averageHealthScore,
					totalPlatformUsage: platformAggregates.totalUsage,
				},
			};
		}),

	// Get tenant health and activity scoring
	getTenantHealth: superAdminProcedure
		.input(tenantHealthSchema)
		.use(withAudit("analytics.getTenantHealth", "SYSTEM"))
		.query(async ({ ctx, input }) => {
			const { organizationId, limit, offset } = input;

			const where: any = {
				isActive: true,
				...(organizationId && { id: organizationId }),
			};

			const [organizations, total] = await Promise.all([
				prisma.organization.findMany({
					where,
					take: limit,
					skip: offset,
					include: {
						_count: {
							select: {
								users: true,
								subscriptions: true,
								usageMetrics: true,
								auditLogs: true,
							},
						},
					},
					orderBy: { lastActiveAt: "desc" },
				}),
				prisma.organization.count({ where }),
			]);

			// Calculate detailed health metrics for each tenant
			const tenantHealthData = await Promise.all(
				organizations.map(async (org) => {
					const now = new Date();
					const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

					// Get recent activity
					const recentActivity = await prisma.auditLog.count({
						where: {
							organizationId: org.id,
							timestamp: {
								gte: thirtyDaysAgo,
							},
						},
					});

					// Get recent usage
					const recentUsage = await prisma.usageMetrics.aggregate({
						where: {
							organizationId: org.id,
							recordedAt: {
								gte: thirtyDaysAgo,
							},
						},
						_sum: {
							value: true,
						},
					});

					// Get subscription status
					const activeSubscription = await prisma.subscription.findFirst({
						where: {
							organizationId: org.id,
							status: "ACTIVE",
						},
					});

					// Calculate health score components
					const activityScore = Math.min(recentActivity / 100 * 40, 40); // Max 40 points for activity
					const usageScore = Math.min((recentUsage._sum.value || 0) / 1000 * 30, 30); // Max 30 points for usage
					const subscriptionScore = activeSubscription ? 20 : 0; // 20 points for active subscription
					const userEngagementScore = Math.min(org._count.users / 10 * 10, 10); // Max 10 points for user count

					const totalHealthScore = activityScore + usageScore + subscriptionScore + userEngagementScore;

					// Determine health status
					let healthStatus: "excellent" | "good" | "warning" | "critical";
					if (totalHealthScore >= 80) healthStatus = "excellent";
					else if (totalHealthScore >= 60) healthStatus = "good";
					else if (totalHealthScore >= 40) healthStatus = "warning";
					else healthStatus = "critical";

					return {
						organizationId: org.id,
						organizationName: org.name,
						healthScore: Math.round(totalHealthScore),
						healthStatus,
						metrics: {
							activityScore: Math.round(activityScore),
							usageScore: Math.round(usageScore),
							subscriptionScore,
							userEngagementScore: Math.round(userEngagementScore),
						},
						stats: {
							totalUsers: org._count.users,
							activeSubscriptions: org._count.subscriptions,
							totalUsage: recentUsage._sum.value || 0,
							recentActivity,
						},
						lastActiveAt: org.lastActiveAt,
						createdAt: org.createdAt,
					};
				})
			);

			return {
				tenantHealthData,
				total,
				hasMore: offset + limit < total,
				summary: {
					totalTenants: total,
					averageHealthScore: tenantHealthData.reduce((sum, t) => sum + t.healthScore, 0) / tenantHealthData.length || 0,
					excellentHealth: tenantHealthData.filter(t => t.healthStatus === "excellent").length,
					goodHealth: tenantHealthData.filter(t => t.healthStatus === "good").length,
					warningHealth: tenantHealthData.filter(t => t.healthStatus === "warning").length,
					criticalHealth: tenantHealthData.filter(t => t.healthStatus === "critical").length,
				},
			};
		}),

	// Get resource utilization across tenants
	getResourceUtilization: superAdminProcedure
		.input(resourceUtilizationSchema)
		.use(withAudit("analytics.getResourceUtilization", "SYSTEM"))
		.query(async ({ ctx, input }) => {
			const { startDate, endDate, organizationId, resourceType } = input;
			const now = new Date();
			const defaultStartDate = startDate || new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

			// Get usage metrics for resource utilization analysis
			const usageMetrics = await prisma.usageMetrics.findMany({
				where: {
					recordedAt: {
						gte: defaultStartDate,
						...(endDate && { lte: endDate }),
					},
					...(organizationId && { organizationId }),
				},
				include: {
					organization: {
						select: {
							id: true,
							name: true,
						},
					},
				},
			});

			// Group by organization and resource type
			const resourceUtilization = usageMetrics.reduce((acc: any, metric) => {
				const orgId = metric.organizationId;
				const orgName = metric.organization.organizationName || "Unknown";

				if (!acc[orgId]) {
					acc[orgId] = {
						organizationId: orgId,
						organizationName: orgName,
						resources: {},
						totalUsage: 0,
					};
				}

				// Map feature to resource type
				let resourceKey = resourceType;
				switch (metric.feature) {
					case "api_calls":
					case "requests":
						resourceKey = "api_calls";
						break;
					case "storage":
					case "file_storage":
						resourceKey = "storage";
						break;
					case "bandwidth":
					case "data_transfer":
						resourceKey = "bandwidth";
						break;
					case "compute":
					case "processing":
						resourceKey = "compute";
						break;
				}

				if (!acc[orgId].resources[resourceKey]) {
					acc[orgId].resources[resourceKey] = {
						total: 0,
						unit: metric.unit,
						count: 0,
					};
				}

				acc[orgId].resources[resourceKey].total += metric.value;
				acc[orgId].resources[resourceKey].count++;
				acc[orgId].totalUsage += metric.value;

				return acc;
			}, {});

			// Calculate utilization percentages and thresholds
			const utilizationData = Object.values(resourceUtilization).map((orgData: any) => {
				const resources = Object.entries(orgData.resources).map(([resourceType, data]: [string, any]) => {
					// Calculate utilization percentage based on resource type
					let utilizationPercentage = 0;
					let threshold = 100; // Default threshold

					switch (resourceType) {
						case "api_calls":
							threshold = 10000; // 10k API calls per period
							utilizationPercentage = (data.total / threshold) * 100;
							break;
						case "storage":
							threshold = 1000000; // 1GB storage
							utilizationPercentage = (data.total / threshold) * 100;
							break;
						case "bandwidth":
							threshold = 10000000; // 10GB bandwidth
							utilizationPercentage = (data.total / threshold) * 100;
							break;
						case "compute":
							threshold = 1000; // 1000 compute units
							utilizationPercentage = (data.total / threshold) * 100;
							break;
					}

					return {
						resourceType,
						total: data.total,
						unit: data.unit,
						utilizationPercentage: Math.min(utilizationPercentage, 100),
						threshold,
						status: utilizationPercentage > 90 ? "critical" : utilizationPercentage > 70 ? "warning" : "normal",
					};
				});

				return {
					...orgData,
					resources,
				};
			});

			// Calculate platform-wide utilization
			const platformUtilization = {
				totalOrganizations: Object.keys(resourceUtilization).length,
				totalResourceUsage: usageMetrics.reduce((sum, m) => sum + m.value, 0),
				averageUtilization: utilizationData.reduce((sum: number, org: any) => {
					const avgOrgUtilization = org.resources.reduce((resourceSum: number, resource: any) =>
						resourceSum + resource.utilizationPercentage, 0) / org.resources.length || 0;
					return sum + avgOrgUtilization;
				}, 0) / utilizationData.length || 0,
				highUtilizationOrgs: utilizationData.filter((org: any) =>
					org.resources.some((r: any) => r.status === "critical")).length,
				normalUtilizationOrgs: utilizationData.filter((org: any) =>
					org.resources.every((r: any) => r.status === "normal")).length,
			};

			return {
				utilizationData,
				platformUtilization,
				summary: {
					totalOrganizations: platformUtilization.totalOrganizations,
					averageUtilization: platformUtilization.averageUtilization,
					highUtilizationCount: platformUtilization.highUtilizationOrgs,
				},
				};
			}),

		// Get revenue forecasting
		getRevenueForecast: superAdminProcedure
			.input(revenueForecastSchema)
			.use(withAudit("analytics.getRevenueForecast", "BILLING"))
			.query(async ({ ctx, input }) => {
				const { months, historicalMonths, confidenceLevel } = input;
				const now = new Date();
				const historicalStartDate = new Date(now.getTime() - historicalMonths * 30 * 24 * 60 * 60 * 1000);

				// Get historical revenue data
				const historicalRevenue = await prisma.billingHistory.findMany({
					where: {
						eventType: "PAYMENT_SUCCEEDED",
						eventDate: {
							gte: historicalStartDate,
							lte: now,
						},
					},
					orderBy: { eventDate: "asc" },
				});

				// Group historical revenue by month
				const monthlyRevenue = historicalRevenue.reduce((acc: any, record) => {
					const monthKey = `${record.eventDate.getFullYear()}-${String(record.eventDate.getMonth() + 1).padStart(2, '0')}`;
					if (!acc[monthKey]) {
						acc[monthKey] = {
							revenue: 0,
							transactions: 0,
						};
					}
					acc[monthKey].revenue += record.amount;
					acc[monthKey].transactions++;
					return acc;
				}, {});

				// Calculate growth rates and trends
				const monthlyData = Object.entries(monthlyRevenue).map(([month, data]: [string, any]) => ({
					month,
					revenue: data.revenue / 100,
					transactions: data.transactions,
				})).sort((a, b) => a.month.localeCompare(b.month));

				// Calculate linear regression for forecasting
				const n = monthlyData.length;
				if (n < 2) {
					return {
						forecast: [],
						confidence: 0,
						trend: "insufficient_data",
						insights: ["Need more historical data for accurate forecasting"],
					};
				}

				// Simple linear regression
				const x = monthlyData.map((_, i) => i);
				const y = monthlyData.map(d => d.revenue);

				const sumX = x.reduce((sum, val) => sum + val, 0);
				const sumY = y.reduce((sum, val) => sum + val, 0);
				const sumXY = x.reduce((sum, val, i) => sum + val * y[i], 0);
				const sumXX = x.reduce((sum, val) => sum + val * val, 0);

				const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
				const intercept = (sumY - slope * sumX) / n;

				// Calculate R-squared
				const yMean = sumY / n;
				const totalSumSquares = y.reduce((sum, val) => sum + Math.pow(val - yMean, 2), 0);
				const residualSumSquares = y.reduce((sum, val, i) => sum + Math.pow(val - (slope * i + intercept), 2), 0);
				const rSquared = 1 - (residualSumSquares / totalSumSquares);

				// Generate forecast
				const lastMonth = monthlyData[monthlyData.length - 1];
				const forecast = [];

				for (let i = 1; i <= months; i++) {
					const forecastMonth = new Date(lastMonth.month + "-01");
					forecastMonth.setMonth(forecastMonth.getMonth() + i);

					const forecastRevenue = Math.max(0, slope * (n + i - 1) + intercept);
					const confidence = Math.min(rSquared * 100, 95);

					forecast.push({
						month: `${forecastMonth.getFullYear()}-${String(forecastMonth.getMonth() + 1).padStart(2, '0')}`,
						revenue: forecastRevenue,
						confidence,
						lowerBound: forecastRevenue * (1 - (1 - confidence / 100) * 0.2),
						upperBound: forecastRevenue * (1 + (1 - confidence / 100) * 0.2),
					});
				}

				// Generate insights
				const insights = [];
				const avgGrowthRate = slope / (monthlyData.reduce((sum, d) => sum + d.revenue, 0) / monthlyData.length) * 100;

				if (avgGrowthRate > 5) {
					insights.push("Strong positive growth trend detected");
				} else if (avgGrowthRate < -5) {
					insights.push("Declining revenue trend - investigate causes");
				} else {
					insights.push("Stable revenue with moderate growth");
				}

				if (rSquared > 0.8) {
					insights.push("High confidence in forecast accuracy");
				} else if (rSquared > 0.5) {
					insights.push("Moderate confidence in forecast");
				} else {
					insights.push("Low confidence - consider external factors");
				}

				return {
					forecast,
					historicalData: monthlyData,
					confidence: rSquared * 100,
					trend: avgGrowthRate > 0 ? "positive" : avgGrowthRate < 0 ? "negative" : "stable",
					insights,
					metrics: {
						averageGrowthRate: avgGrowthRate,
						forecastAccuracy: rSquared * 100,
						totalHistoricalMonths: n,
					},
				};
			}),

		// Get customer acquisition and retention analytics
		getCustomerAnalytics: superAdminProcedure
			.input(customerAnalyticsSchema)
			.use(withAudit("analytics.getCustomerAnalytics", "SYSTEM"))
			.query(async ({ ctx, input }) => {
				const { startDate, endDate, cohortPeriod, includeChurn } = input;
				const now = new Date();
				const defaultStartDate = startDate || new Date(now.getTime() - 12 * 30 * 24 * 60 * 60 * 1000);

				// Get user registration data
				const userRegistrations = await prisma.user.findMany({
					where: {
						createdAt: {
							gte: defaultStartDate,
							...(endDate && { lte: endDate }),
						},
					},
					select: {
						id: true,
						createdAt: true,
						lastLoginAt: true,
						userRoles: {
							select: {
								organizationId: true,
							},
						},
					},
					orderBy: { createdAt: "asc" },
				});

				// Get organization creation data
				const orgCreations = await prisma.organization.findMany({
					where: {
						createdAt: {
							gte: defaultStartDate,
							...(endDate && { lte: endDate }),
						},
					},
					select: {
						id: true,
						createdAt: true,
						status: true,
					},
					orderBy: { createdAt: "asc" },
				});

				// Calculate acquisition metrics
				const acquisitionData = orgCreations.reduce((acc: any, org) => {
					let periodKey: string;

					switch (cohortPeriod) {
						case "day":
							periodKey = org.createdAt.toISOString().split('T')[0];
							break;
						case "week":
							const weekStart = new Date(org.createdAt);
							weekStart.setDate(weekStart.getDate() - weekStart.getDay());
							periodKey = weekStart.toISOString().split('T')[0];
							break;
						case "month":
							periodKey = `${org.createdAt.getFullYear()}-${String(org.createdAt.getMonth() + 1).padStart(2, '0')}`;
							break;
					}

					if (!acc[periodKey]) {
						acc[periodKey] = {
							newOrganizations: 0,
							newUsers: 0,
							activeOrganizations: 0,
						};
					}

					acc[periodKey].newOrganizations++;

					// Count users for this organization
					const orgUsers = userRegistrations.filter(user =>
						user.userRoles.some(role => role.organizationId === org.id)
					);
					acc[periodKey].newUsers += orgUsers.length;

					if (org.status === "ACTIVE") {
						acc[periodKey].activeOrganizations++;
					}

					return acc;
				}, {});

				// Calculate retention metrics
				const retentionData = [];
				if (includeChurn) {
					for (const [period, data] of Object.entries(acquisitionData)) {
						const periodDate = new Date(period + "-01");
						const thirtyDaysLater = new Date(periodDate.getTime() + 30 * 24 * 60 * 60 * 1000);

						// Find organizations that were still active 30 days later
						const retainedOrgs = orgCreations.filter(org => {
							if (org.createdAt <= periodDate) return false;
							if (org.createdAt >= thirtyDaysLater) return false;
							return org.status === "ACTIVE";
						}).length;

						const retentionRate = data.newOrganizations > 0 ? (retainedOrgs / data.newOrganizations) * 100 : 0;
						const churnRate = 100 - retentionRate;

						retentionData.push({
							period,
							acquired: data.newOrganizations,
							retained: retainedOrgs,
							retentionRate,
							churnRate,
						});
					}
				}

				// Calculate overall metrics
				const totalAcquired = Object.values(acquisitionData).reduce((sum: number, data: any) => sum + data.newOrganizations, 0);
				const totalActive = Object.values(acquisitionData).reduce((sum: number, data: any) => sum + data.activeOrganizations, 0);
				const averageRetentionRate = retentionData.reduce((sum, d) => sum + d.retentionRate, 0) / retentionData.length || 0;

				return {
					acquisitionData: Object.entries(acquisitionData).map(([period, data]) => ({
						period,
						...data,
					})),
					retentionData,
					summary: {
						totalAcquired,
						totalActive,
						averageRetentionRate,
						averageChurnRate: 100 - averageRetentionRate,
						acquisitionRate: totalAcquired / 12, // Monthly average
					},
					insights: [
						`Average monthly acquisition: ${Math.round(totalAcquired / 12)} organizations`,
						`Retention rate: ${averageRetentionRate.toFixed(1)}%`,
						`Customer lifetime value indicator: ${averageRetentionRate > 80 ? "Excellent" : averageRetentionRate > 60 ? "Good" : "Needs improvement"}`,
					],
				};
			}),

		// Get predictive insights
		getPredictiveInsights: superAdminProcedure
			.input(predictiveInsightsSchema)
			.use(withAudit("analytics.getPredictiveInsights", "SYSTEM"))
			.query(async ({ ctx, input }) => {
				const { metric, forecastPeriod, confidenceInterval } = input;
				const now = new Date();
				const historicalStartDate = new Date(now.getTime() - 12 * 30 * 24 * 60 * 60 * 1000);

				let historicalData: any[] = [];
				let forecast: any[] = [];
				let insights: string[] = [];

				switch (metric) {
					case "revenue":
						const revenueData = await prisma.billingHistory.findMany({
							where: {
								eventType: "PAYMENT_SUCCEEDED",
								eventDate: {
									gte: historicalStartDate,
									lte: now,
								},
							},
						});

						const monthlyRevenue = revenueData.reduce((acc: any, record) => {
							const monthKey = `${record.eventDate.getFullYear()}-${String(record.eventDate.getMonth() + 1).padStart(2, '0')}`;
							if (!acc[monthKey]) {
								acc[monthKey] = 0;
							}
							acc[monthKey] += record.amount;
							return acc;
						}, {});

						historicalData = Object.entries(monthlyRevenue).map(([month, revenue]) => ({
							period: month,
							value: revenue / 100,
						})).sort((a, b) => a.period.localeCompare(b.period));

						// Simple forecasting
						const recentValues = historicalData.slice(-3).map(d => d.value);
						const avgRecent = recentValues.reduce((sum, val) => sum + val, 0) / recentValues.length;
						const growthRate = recentValues.length > 1 ?
							(recentValues[recentValues.length - 1] - recentValues[0]) / recentValues[0] : 0;

						for (let i = 1; i <= forecastPeriod; i++) {
							const forecastValue = avgRecent * (1 + growthRate * i);
							forecast.push({
								period: `Month +${i}`,
								value: forecastValue,
								confidence: confidenceInterval,
							});
						}

						insights = [
							`Projected ${forecastPeriod}-month revenue: $${forecast.reduce((sum, f) => sum + f.value, 0).toFixed(0)}`,
							`Growth trend: ${growthRate > 0.05 ? "Strong growth" : growthRate > 0 ? "Moderate growth" : "Declining"}`,
							`Confidence level: ${confidenceInterval}%`,
						];
						break;

					case "users":
						const userData = await prisma.user.findMany({
							where: {
								createdAt: {
									gte: historicalStartDate,
									lte: now,
								},
							},
						});

						const monthlyUsers = userData.reduce((acc: any, user) => {
							const monthKey = `${user.createdAt.getFullYear()}-${String(user.createdAt.getMonth() + 1).padStart(2, '0')}`;
							if (!acc[monthKey]) {
								acc[monthKey] = 0;
							}
							acc[monthKey]++;
							return acc;
						}, {});

						historicalData = Object.entries(monthlyUsers).map(([month, count]) => ({
							period: month,
							value: count,
						})).sort((a, b) => a.period.localeCompare(b.period));

						const recentUserCounts = historicalData.slice(-3).map(d => d.value);
						const avgUserGrowth = recentUserCounts.length > 1 ?
							(recentUserCounts[recentUserCounts.length - 1] - recentUserCounts[0]) / recentUserCounts.length : 0;

						for (let i = 1; i <= forecastPeriod; i++) {
							const forecastUsers = Math.max(0, recentUserCounts[recentUserCounts.length - 1] + avgUserGrowth * i);
							forecast.push({
								period: `Month +${i}`,
								value: forecastUsers,
								confidence: confidenceInterval,
							});
						}

						insights = [
							`Projected user growth: +${forecast.reduce((sum, f) => sum + f.value, 0) - recentUserCounts[recentUserCounts.length - 1]}`,
							`Monthly growth rate: ${avgUserGrowth.toFixed(1)} users`,
							`User acquisition trend: ${avgUserGrowth > 5 ? "Accelerating" : avgUserGrowth > 0 ? "Steady" : "Declining"}`,
						];
						break;

					case "churn":
						const churnData = await prisma.subscription.findMany({
							where: {
								status: "CANCELED",
								updatedAt: {
									gte: historicalStartDate,
									lte: now,
								},
							},
						});

						const monthlyChurn = churnData.reduce((acc: any, sub) => {
							const monthKey = `${sub.updatedAt.getFullYear()}-${String(sub.updatedAt.getMonth() + 1).padStart(2, '0')}`;
							if (!acc[monthKey]) {
								acc[monthKey] = 0;
							}
							acc[monthKey]++;
							return acc;
						}, {});

						historicalData = Object.entries(monthlyChurn).map(([month, count]) => ({
							period: month,
							value: count,
						})).sort((a, b) => a.period.localeCompare(b.period));

						const recentChurn = historicalData.slice(-3).map(d => d.value);
						const avgChurnRate = recentChurn.reduce((sum, val) => sum + val, 0) / recentChurn.length;

						for (let i = 1; i <= forecastPeriod; i++) {
							forecast.push({
								period: `Month +${i}`,
								value: avgChurnRate,
								confidence: confidenceInterval,
							});
						}

						insights = [
							`Projected churn: ${Math.round(forecast.reduce((sum, f) => sum + f.value, 0))} customers`,
							`Churn rate: ${((avgChurnRate / 100) * 100).toFixed(1)}%`,
							`Churn trend: ${avgChurnRate < 5 ? "Low churn - excellent" : avgChurnRate < 15 ? "Moderate churn" : "High churn - attention needed"}`,
						];
						break;

					case "usage":
						const usageData = await prisma.usageMetrics.findMany({
							where: {
								recordedAt: {
									gte: historicalStartDate,
									lte: now,
								},
							},
						});

						const monthlyUsage = usageData.reduce((acc: any, metric) => {
							const monthKey = `${metric.recordedAt.getFullYear()}-${String(metric.recordedAt.getMonth() + 1).padStart(2, '0')}`;
							if (!acc[monthKey]) {
								acc[monthKey] = 0;
							}
							acc[monthKey] += metric.value;
							return acc;
						}, {});

						historicalData = Object.entries(monthlyUsage).map(([month, usage]) => ({
							period: month,
							value: usage,
						})).sort((a, b) => a.period.localeCompare(b.period));

						const recentUsage = historicalData.slice(-3).map(d => d.value);
						const avgUsageGrowth = recentUsage.length > 1 ?
							(recentUsage[recentUsage.length - 1] - recentUsage[0]) / recentUsage.length : 0;

						for (let i = 1; i <= forecastPeriod; i++) {
							const forecastUsage = Math.max(0, recentUsage[recentUsage.length - 1] + avgUsageGrowth * i);
							forecast.push({
								period: `Month +${i}`,
								value: forecastUsage,
								confidence: confidenceInterval,
							});
						}

						insights = [
							`Projected usage: ${Math.round(forecast.reduce((sum, f) => sum + f.value, 0))} units`,
							`Usage growth: ${avgUsageGrowth > 0 ? "Increasing" : "Decreasing"}`,
							`Platform adoption: ${avgUsageGrowth > 100 ? "Strong adoption" : avgUsageGrowth > 0 ? "Moderate adoption" : "Declining usage"}`,
						];
						break;
				}

				return {
					metric,
					historicalData,
					forecast,
					insights,
					confidence: confidenceInterval,
					forecastPeriod,
				};
			}),
	});

export type AnalyticsRouter = typeof analyticsRouter;