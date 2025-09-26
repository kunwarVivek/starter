import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit, publicProcedure } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { polarClient, handlePolarWebhook } from "../lib/payments";

// Input validation schemas
const createSubscriptionSchema = z.object({
	organizationId: z.string(),
	planId: z.string().min(1, "Plan ID is required"),
	planName: z.string().min(1, "Plan name is required"),
	currency: z.string().default("USD"),
	unitAmount: z.number().min(0, "Unit amount must be non-negative"),
	quantity: z.number().min(1).default(1),
	billingCycle: z.enum(["MONTHLY", "YEARLY", "QUARTERLY"]).default("MONTHLY"),
	paymentMethodId: z.string().optional(),
	metadata: z.record(z.unknown()).optional(),
});

const updateSubscriptionSchema = z.object({
	id: z.string(),
	planId: z.string().optional(),
	planName: z.string().optional(),
	status: z.enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "UNPAID", "INCOMPLETE"]).optional(),
	unitAmount: z.number().min(0).optional(),
	quantity: z.number().min(1).optional(),
	billingCycle: z.enum(["MONTHLY", "YEARLY", "QUARTERLY"]).optional(),
	paymentMethodId: z.string().optional(),
	cancelAtPeriodEnd: z.boolean().optional(),
	metadata: z.any().optional(),
});

const subscriptionFiltersSchema = z.object({
 	organizationId: z.string().optional(),
 	status: z.enum(["TRIALING", "ACTIVE", "PAST_DUE", "CANCELED", "UNPAID", "INCOMPLETE"]).optional(),
 	planId: z.string().optional(),
 	billingCycle: z.enum(["MONTHLY", "YEARLY", "QUARTERLY"]).optional(),
 	search: z.string().optional(),
 	limit: z.number().min(1).max(100).default(20),
 	offset: z.number().min(0).default(0),
});

// Plan Management Schemas
const createPlanSchema = z.object({
 	name: z.string().min(1, "Plan name is required"),
 	description: z.string().optional(),
 	price: z.number().min(0, "Price must be non-negative"),
 	currency: z.string().default("USD"),
 	billingCycle: z.enum(["MONTHLY", "YEARLY", "QUARTERLY"]).default("MONTHLY"),
 	features: z.array(z.object({
 		name: z.string(),
 		value: z.union([z.string(), z.number(), z.boolean()]),
 		limit: z.number().optional(),
 	})),
 	maxUsers: z.number().min(1).default(5),
 	maxTeams: z.number().min(1).default(1),
 	isActive: z.boolean().default(true),
 	trialDays: z.number().min(0).default(14),
 	metadata: z.record(z.string(), z.unknown()).optional(),
});

const updatePlanSchema = z.object({
 	id: z.string(),
 	name: z.string().optional(),
 	description: z.string().optional(),
 	price: z.number().min(0).optional(),
 	currency: z.string().optional(),
 	billingCycle: z.enum(["MONTHLY", "YEARLY", "QUARTERLY"]).optional(),
 	features: z.array(z.object({
 		name: z.string(),
 		value: z.union([z.string(), z.number(), z.boolean()]),
 		limit: z.number().optional(),
 	})).optional(),
 	maxUsers: z.number().min(1).optional(),
 	maxTeams: z.number().min(1).optional(),
 	isActive: z.boolean().optional(),
 	trialDays: z.number().min(0).optional(),
 	metadata: z.any().optional(),
});

// Usage Tracking Schemas
const recordUsageSchema = z.object({
 	organizationId: z.string(),
 	feature: z.string().min(1, "Feature name is required"),
 	value: z.number().default(1),
 	metadata: z.record(z.string(), z.unknown()).optional(),
});

const usageFiltersSchema = z.object({
 	organizationId: z.string().optional(),
 	feature: z.string().optional(),
 	periodType: z.enum(["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("DAILY"),
 	startDate: z.string().datetime().optional(),
 	endDate: z.string().datetime().optional(),
 	limit: z.number().min(1).max(100).default(50),
 	offset: z.number().min(0).default(0),
});

// Feature Access Control Schema
const checkFeatureAccessSchema = z.object({
 	organizationId: z.string(),
 	feature: z.string().min(1, "Feature name is required"),
});

export const subscriptionsRouter = router({
	// Get all subscriptions (Super Admin only)
	getAll: superAdminProcedure
		.input(subscriptionFiltersSchema)
		.use(withAudit("subscriptions.getAll", "BILLING"))
		.query(async ({ ctx, input }) => {
			const { organizationId, status, planId, billingCycle, search, limit, offset } = input;

			const where: any = {
				...(organizationId && { organizationId }),
				...(status && { status }),
				...(planId && { planId }),
				...(billingCycle && { billingCycle }),
				...(search && {
					OR: [
						{ planName: { contains: search, mode: "insensitive" as const } },
						{ planId: { contains: search, mode: "insensitive" as const } },
					],
				}),
			};

			const [subscriptions, total] = await Promise.all([
				prisma.subscription.findMany({
					where,
					include: {
						organization: true,
						billingHistory: {
							take: 5,
							orderBy: { eventDate: "desc" },
						},
					},
					take: limit,
					skip: offset,
					orderBy: { createdAt: "desc" },
				}),
				prisma.subscription.count({ where }),
			]);

			return {
				subscriptions,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get subscription by ID
	getById: protectedProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("subscriptions.getById", "BILLING"))
		.query(async ({ ctx, input }) => {
			const subscription = await prisma.subscription.findUnique({
				where: { id: input.id },
				include: {
					organization: true,
					billingHistory: {
						orderBy: { eventDate: "desc" },
					},
				},
			});

			if (!subscription) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Subscription not found",
				});
			}

			return subscription;
		}),

	// Get subscriptions by organization
	getByOrganization: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("subscriptions.getByOrganization", "BILLING"))
		.query(async ({ ctx, input }) => {
			const subscriptions = await prisma.subscription.findMany({
				where: { organizationId: input.organizationId },
				include: {
					billingHistory: {
						take: 10,
						orderBy: { eventDate: "desc" },
					},
				},
				orderBy: { createdAt: "desc" },
			});

			return subscriptions;
		}),

	// Create subscription (Admin only)
	create: adminProcedure
		.input(createSubscriptionSchema)
		.use(withAudit("subscriptions.create", "BILLING"))
		.mutation(async ({ ctx, input }) => {
			const {
				organizationId,
				planId,
				planName,
				currency,
				unitAmount,
				quantity,
				billingCycle,
				paymentMethodId,
				metadata,
			} = input;

			// Check if organization exists
			const organization = await prisma.organization.findUnique({
				where: { id: organizationId },
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Check for existing active subscription
			const existingSubscription = await prisma.subscription.findFirst({
				where: {
					organizationId,
					status: { in: ["TRIALING", "ACTIVE"] },
				},
			});

			if (existingSubscription) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Organization already has an active subscription",
				});
			}

			// Calculate period dates
			const now = new Date();
			let currentPeriodEnd: Date;

			switch (billingCycle) {
				case "MONTHLY":
					currentPeriodEnd = new Date(now.setMonth(now.getMonth() + 1));
					break;
				case "YEARLY":
					currentPeriodEnd = new Date(now.setFullYear(now.getFullYear() + 1));
					break;
				case "QUARTERLY":
					currentPeriodEnd = new Date(now.setMonth(now.getMonth() + 3));
					break;
				default:
					currentPeriodEnd = new Date(now.setMonth(now.getMonth() + 1));
			}

			// Create subscription
			const subscription = await prisma.subscription.create({
				data: {
					organizationId,
					planId,
					planName,
					status: "TRIALING",
					currentPeriodStart: new Date(),
					currentPeriodEnd,
					cancelAtPeriodEnd: false,
					currency,
					unitAmount,
					quantity,
					billingCycle,
					paymentMethodId,
					metadata: metadata as any,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Create billing history entry
			await prisma.billingHistory.create({
				data: {
					subscriptionId: subscription.id,
					organizationId,
					eventType: "SUBSCRIPTION_CREATED",
					amount: unitAmount * quantity,
					currency,
					description: `Subscription created: ${planName}`,
					status: "SUCCEEDED",
					eventDate: new Date(),
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Update organization subscription tier
			await prisma.organization.update({
				where: { id: organizationId },
				data: {
					subscriptionTier: planName.toLowerCase(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "subscription.created",
				category: "BILLING",
				actorId: ctx.session.user.id,
				resourceType: "Subscription",
				resourceId: subscription.id,
				action: "CREATE",
				description: `Subscription ${planName} created for organization ${organization.name}`,
				details: { planId, unitAmount, quantity, billingCycle },
			});

			return subscription;
		}),

	// Update subscription
	update: adminProcedure
		.input(updateSubscriptionSchema)
		.use(withAudit("subscriptions.update", "BILLING"))
		.mutation(async ({ ctx, input }) => {
			const {
				id,
				planId,
				planName,
				status,
				unitAmount,
				quantity,
				billingCycle,
				paymentMethodId,
				cancelAtPeriodEnd,
				metadata,
			} = input;

			// Check if subscription exists
			const existingSubscription = await prisma.subscription.findUnique({
				where: { id },
			});

			if (!existingSubscription) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Subscription not found",
				});
			}

			// Update subscription
			const updatedSubscription = await prisma.subscription.update({
				where: { id },
				data: {
					...(planId && { planId }),
					...(planName && { planName }),
					...(status && { status }),
					...(unitAmount && { unitAmount }),
					...(quantity && { quantity }),
					...(billingCycle && { billingCycle }),
					...(paymentMethodId && { paymentMethodId }),
					...(cancelAtPeriodEnd !== undefined && { cancelAtPeriodEnd }),
					...(metadata && { metadata }),
					updatedAt: new Date(),
				},
			});

			// Create billing history entry for status changes
			if (status && status !== existingSubscription.status) {
				await prisma.billingHistory.create({
					data: {
						subscriptionId: id,
						organizationId: existingSubscription.organizationId,
						eventType: "SUBSCRIPTION_UPDATED",
						amount: (unitAmount || existingSubscription.unitAmount) * (quantity || existingSubscription.quantity),
						currency: existingSubscription.currency,
						description: `Subscription status changed to ${status}`,
						status: "SUCCEEDED",
						eventDate: new Date(),
						createdAt: new Date(),
						updatedAt: new Date(),
					},
				});
			}

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "subscription.updated",
				category: "BILLING",
				actorId: ctx.session.user.id,
				resourceType: "Subscription",
				resourceId: updatedSubscription.id,
				action: "UPDATE",
				description: `Subscription ${updatedSubscription.planName} updated`,
				details: { changes: { planId, planName, status, unitAmount, quantity } },
			});

			return updatedSubscription;
		}),

	// Cancel subscription
	cancel: adminProcedure
		.input(z.object({
			id: z.string(),
			cancelAtPeriodEnd: z.boolean().default(true),
		}))
		.use(withAudit("subscriptions.cancel", "BILLING"))
		.mutation(async ({ ctx, input }) => {
			const { id, cancelAtPeriodEnd } = input;

			// Check if subscription exists
			const subscription = await prisma.subscription.findUnique({
				where: { id },
			});

			if (!subscription) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Subscription not found",
				});
			}

			// Cancel subscription
			const cancelledSubscription = await prisma.subscription.update({
				where: { id },
				data: {
					status: cancelAtPeriodEnd ? "ACTIVE" : "CANCELED",
					cancelAtPeriodEnd,
					canceledAt: cancelAtPeriodEnd ? null : new Date(),
					updatedAt: new Date(),
				},
			});

			// Create billing history entry
			await prisma.billingHistory.create({
				data: {
					subscriptionId: id,
					organizationId: subscription.organizationId,
					eventType: "SUBSCRIPTION_CANCELED",
					amount: 0,
					currency: subscription.currency,
					description: `Subscription cancelled${cancelAtPeriodEnd ? ' at period end' : ' immediately'}`,
					status: "SUCCEEDED",
					eventDate: new Date(),
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "subscription.cancelled",
				category: "BILLING",
				actorId: ctx.session.user.id,
				resourceType: "Subscription",
				resourceId: cancelledSubscription.id,
				action: "CANCEL",
				description: `Subscription ${cancelledSubscription.planName} cancelled`,
				details: { cancelAtPeriodEnd },
			});

			return cancelledSubscription;
		}),

	// Get subscription statistics
	getStats: superAdminProcedure
		.use(withAudit("subscriptions.getStats", "BILLING"))
		.query(async ({ ctx }) => {
			const [
				totalSubscriptions,
				activeSubscriptions,
				trialingSubscriptions,
				canceledSubscriptions,
				pastDueSubscriptions,
				monthlyRevenue,
				yearlyRevenue,
			] = await Promise.all([
				prisma.subscription.count(),
				prisma.subscription.count({ where: { status: "ACTIVE" } }),
				prisma.subscription.count({ where: { status: "TRIALING" } }),
				prisma.subscription.count({ where: { status: "CANCELED" } }),
				prisma.subscription.count({ where: { status: "PAST_DUE" } }),
				prisma.subscription.aggregate({
					where: { status: "ACTIVE" },
					_sum: {
						unitAmount: true,
					},
				}),
				prisma.subscription.aggregate({
					where: { status: "ACTIVE", billingCycle: "YEARLY" },
					_sum: {
						unitAmount: true,
					},
				}),
			]);

			return {
				totalSubscriptions,
				activeSubscriptions,
				trialingSubscriptions,
				canceledSubscriptions,
				pastDueSubscriptions,
				activePercentage: totalSubscriptions > 0 ? (activeSubscriptions / totalSubscriptions) * 100 : 0,
				monthlyRevenue: (monthlyRevenue._sum.unitAmount || 0) / 100,
				yearlyRevenue: (yearlyRevenue._sum.unitAmount || 0) / 100,
				totalRevenue: ((monthlyRevenue._sum.unitAmount || 0) + (yearlyRevenue._sum.unitAmount || 0)) / 100,
			};
		}),

	// Get billing history
	getBillingHistory: protectedProcedure
		.input(z.object({
			subscriptionId: z.string(),
			limit: z.number().min(1).max(100).default(20),
			offset: z.number().min(0).default(0),
		}))
		.use(withAudit("subscriptions.getBillingHistory", "BILLING"))
		.query(async ({ ctx, input }) => {
			const { subscriptionId, limit, offset } = input;

			const billingHistory = await prisma.billingHistory.findMany({
				where: { subscriptionId },
				orderBy: { eventDate: "desc" },
				take: limit,
				skip: offset,
			});

			const total = await prisma.billingHistory.count({
				where: { subscriptionId },
			});

			return {
				billingHistory,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// ============================================================================
	// PLAN MANAGEMENT APIs
	// ============================================================================

	// Get all plans
	getPlans: superAdminProcedure
		.input(z.object({
			isActive: z.boolean().optional(),
			limit: z.number().min(1).max(100).default(20),
			offset: z.number().min(0).default(0),
		}))
		.use(withAudit("subscriptions.getPlans", "BILLING"))
		.query(async ({ input }) => {
			const { isActive, limit, offset } = input;

			const where: any = {
				...(isActive !== undefined && { isActive }),
			};

			const [plans, total] = await Promise.all([
				prisma.subscriptionPlan.findMany({
					where,
					take: limit,
					skip: offset,
					orderBy: { createdAt: "desc" },
				}),
				prisma.subscriptionPlan.count({ where }),
			]);

			return {
				plans,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get plan by ID
	getPlanById: protectedProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("subscriptions.getPlanById", "BILLING"))
		.query(async ({ input }) => {
			const plan = await prisma.subscriptionPlan.findUnique({
				where: { id: input.id },
			});

			if (!plan) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Plan not found",
				});
			}

			return plan;
		}),

	// Create plan (Super Admin only)
	createPlan: superAdminProcedure
		.input(createPlanSchema)
		.use(withAudit("subscriptions.createPlan", "BILLING"))
		.mutation(async ({ ctx, input }) => {
			const {
				name,
				description,
				price,
				currency,
				billingCycle,
				features,
				maxUsers,
				maxTeams,
				isActive,
				trialDays,
				metadata,
			} = input;

			// Check if plan name already exists
			const existingPlan = await prisma.subscriptionPlan.findFirst({
				where: { name },
			});

			if (existingPlan) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Plan with this name already exists",
				});
			}

			const plan = await prisma.subscriptionPlan.create({
				data: {
					name,
					description,
					price,
					currency,
					billingCycle,
					features: features as any,
					maxUsers,
					maxTeams,
					isActive,
					trialDays,
					metadata: metadata as any,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "plan.created",
				category: "BILLING",
				actorId: ctx.session.user.id,
				resourceType: "SubscriptionPlan",
				resourceId: plan.id,
				action: "CREATE",
				description: `Plan ${name} created`,
				details: { price, billingCycle, maxUsers },
			});

			return plan;
		}),

	// Update plan
	updatePlan: superAdminProcedure
		.input(updatePlanSchema)
		.use(withAudit("subscriptions.updatePlan", "BILLING"))
		.mutation(async ({ ctx, input }) => {
			const {
				id,
				name,
				description,
				price,
				currency,
				billingCycle,
				features,
				maxUsers,
				maxTeams,
				isActive,
				trialDays,
				metadata,
			} = input;

			// Check if plan exists
			const existingPlan = await prisma.subscriptionPlan.findUnique({
				where: { id },
			});

			if (!existingPlan) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Plan not found",
				});
			}

			// Check for name conflicts if name is being changed
			if (name && name !== existingPlan.name) {
				const nameConflict = await prisma.subscriptionPlan.findFirst({
					where: { name },
				});

				if (nameConflict) {
					throw new TRPCError({
						code: "CONFLICT",
						message: "Plan with this name already exists",
					});
				}
			}

			const updatedPlan = await prisma.subscriptionPlan.update({
				where: { id },
				data: {
					...(name && { name }),
					...(description !== undefined && { description }),
					...(price !== undefined && { price }),
					...(currency && { currency }),
					...(billingCycle && { billingCycle }),
					...(features && { features: features as any }),
					...(maxUsers !== undefined && { maxUsers }),
					...(maxTeams !== undefined && { maxTeams }),
					...(isActive !== undefined && { isActive }),
					...(trialDays !== undefined && { trialDays }),
					...(metadata && { metadata: metadata as any }),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "plan.updated",
				category: "BILLING",
				actorId: ctx.session.user.id,
				resourceType: "SubscriptionPlan",
				resourceId: updatedPlan.id,
				action: "UPDATE",
				description: `Plan ${updatedPlan.name} updated`,
				details: { changes: { name, price, maxUsers } },
			});

			return updatedPlan;
		}),

	// Delete plan (soft delete)
	deletePlan: superAdminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("subscriptions.deletePlan", "BILLING"))
		.mutation(async ({ ctx, input }) => {
			const plan = await prisma.subscriptionPlan.findUnique({
				where: { id: input.id },
			});

			if (!plan) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Plan not found",
				});
			}

			// Check if plan is being used by any subscriptions
			const activeSubscriptions = await prisma.subscription.count({
				where: { planId: input.id },
			});

			if (activeSubscriptions > 0) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Cannot delete plan with active subscriptions",
				});
			}

			await prisma.subscriptionPlan.update({
				where: { id: input.id },
				data: {
					isActive: false,
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "plan.deleted",
				category: "BILLING",
				actorId: ctx.session.user.id,
				resourceType: "SubscriptionPlan",
				resourceId: plan.id,
				action: "DELETE",
				description: `Plan ${plan.name} deactivated`,
			});

			return { success: true };
		}),

	// ============================================================================
	// USAGE TRACKING APIs
	// ============================================================================

	// Record feature usage
	recordUsage: protectedProcedure
		.input(recordUsageSchema)
		.use(withAudit("subscriptions.recordUsage", "BILLING"))
		.mutation(async ({ ctx, input }) => {
			const { organizationId, feature, value, metadata } = input;

			// Check if organization exists and has an active subscription
			const organization = await prisma.organization.findUnique({
				where: { id: organizationId },
				include: {
					subscriptions: {
						where: { status: { in: ["TRIALING", "ACTIVE"] } },
						orderBy: { createdAt: "desc" },
						take: 1,
					},
				},
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Check subscription status
			if (organization.subscriptions.length === 0) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Organization has no active subscription",
				});
			}

			const now = new Date();
			const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
			const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000 - 1);

			// Record usage
			const usage = await prisma.usageMetrics.create({
				data: {
					organizationId,
					feature,
					metricType: "COUNTER",
					value,
					unit: "count",
					periodStart: startOfDay,
					periodEnd: endOfDay,
					periodType: "DAILY",
					metadata: metadata as any,
					recordedAt: now,
					createdAt: now,
					updatedAt: now,
				},
			});

			// Check for quota limits if applicable
			const subscription = organization.subscriptions[0];
			const plan = await prisma.subscriptionPlan.findUnique({
				where: { name: subscription.planName },
			});

			if (plan) {
				const featureLimit = plan.features.find((f: any) => f.name === feature)?.limit;
				if (featureLimit) {
					const dailyUsage = await prisma.usageMetrics.aggregate({
						where: {
							organizationId,
							feature,
							periodStart: startOfDay,
							periodEnd: endOfDay,
						},
						_sum: { value: true },
					});

					const totalUsage = (dailyUsage._sum.value || 0) + value;
					if (totalUsage > featureLimit) {
						// Log quota exceeded but don't block (for now)
						await auditLog({
							prisma: ctx.prisma,
							eventName: "usage.quota_exceeded",
							category: "BILLING",
							actorId: ctx.session.user.id,
							resourceType: "UsageMetrics",
							resourceId: usage.id,
							action: "QUOTA_EXCEEDED",
							description: `Feature ${feature} quota exceeded: ${totalUsage}/${featureLimit}`,
							details: { feature, usage: totalUsage, limit: featureLimit },
						});
					}
				}
			}

			return usage;
		}),

	// Get usage metrics
	getUsage: protectedProcedure
		.input(usageFiltersSchema)
		.use(withAudit("subscriptions.getUsage", "BILLING"))
		.query(async ({ ctx, input }) => {
			const { organizationId, feature, periodType, startDate, endDate, limit, offset } = input;

			const where: any = {
				...(organizationId && { organizationId }),
				...(feature && { feature }),
				...(periodType && { periodType }),
				...(startDate && endDate && {
					periodStart: { gte: new Date(startDate) },
					periodEnd: { lte: new Date(endDate) },
				}),
			};

			const [usage, total] = await Promise.all([
				prisma.usageMetrics.findMany({
					where,
					include: { organization: true },
					take: limit,
					skip: offset,
					orderBy: { recordedAt: "desc" },
				}),
				prisma.usageMetrics.count({ where }),
			]);

			// Aggregate usage by feature and period
			const aggregatedUsage = await prisma.usageMetrics.groupBy({
				by: ["feature", "periodType"],
				where,
				_sum: { value: true },
				_count: { id: true },
				orderBy: { feature: "asc" },
			});

			return {
				usage,
				aggregatedUsage,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get usage summary for organization
	getUsageSummary: protectedProcedure
		.input(z.object({
			organizationId: z.string(),
			periodType: z.enum(["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("DAILY"),
			days: z.number().min(1).max(365).default(30),
		}))
		.use(withAudit("subscriptions.getUsageSummary", "BILLING"))
		.query(async ({ input }) => {
			const { organizationId, periodType, days } = input;
			const endDate = new Date();
			const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

			const usage = await prisma.usageMetrics.findMany({
				where: {
					organizationId,
					periodStart: { gte: startDate },
					periodEnd: { lte: endDate },
				},
				orderBy: { recordedAt: "desc" },
			});

			// Calculate totals by feature
			const featureTotals = usage.reduce((acc, record) => {
				if (!acc[record.feature]) {
					acc[record.feature] = 0;
				}
				acc[record.feature] += record.value;
				return acc;
			}, {} as Record<string, number>);

			return {
				totalUsage: usage.reduce((sum, record) => sum + record.value, 0),
				featureTotals,
				periodType,
				days,
				recordCount: usage.length,
			};
		}),

	// ============================================================================
	// FEATURE ACCESS CONTROL APIs
	// ============================================================================

	// Check feature access
	checkFeatureAccess: protectedProcedure
		.input(checkFeatureAccessSchema)
		.use(withAudit("subscriptions.checkFeatureAccess", "BILLING"))
		.query(async ({ input }) => {
			const { organizationId, feature } = input;

			// Get organization with subscription
			const organization = await prisma.organization.findUnique({
				where: { id: organizationId },
				include: {
					subscriptions: {
						where: { status: { in: ["TRIALING", "ACTIVE"] } },
						orderBy: { createdAt: "desc" },
						take: 1,
					},
				},
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			if (organization.subscriptions.length === 0) {
				return {
					hasAccess: false,
					reason: "No active subscription",
					feature,
					organizationId,
				};
			}

			const subscription = organization.subscriptions[0];

			// Check if feature is available in the plan
			const plan = await prisma.subscriptionPlan.findUnique({
				where: { name: subscription.planName },
			});

			if (!plan) {
				return {
					hasAccess: false,
					reason: "Plan not found",
					feature,
					organizationId,
				};
			}

			const planFeature = plan.features.find((f: any) => f.name === feature);

			if (!planFeature) {
				return {
					hasAccess: false,
					reason: "Feature not available in current plan",
					feature,
					organizationId,
				};
			}

			// Check usage limits if applicable
			let usageExceeded = false;
			let currentUsage = 0;
			let limit = 0;

			if (planFeature.limit) {
				const now = new Date();
				const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

				const dailyUsage = await prisma.usageMetrics.aggregate({
					where: {
						organizationId,
						feature,
						periodStart: startOfDay,
					},
					_sum: { value: true },
				});

				currentUsage = dailyUsage._sum.value || 0;
				limit = planFeature.limit;
				usageExceeded = currentUsage >= limit;
			}

			return {
				hasAccess: !usageExceeded,
				reason: usageExceeded ? "Usage limit exceeded" : "Access granted",
				feature,
				organizationId,
				currentUsage,
				limit,
				usageExceeded,
				planName: plan.name,
			};
		}),

	// Get feature access overview for organization
	getFeatureAccessOverview: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("subscriptions.getFeatureAccessOverview", "BILLING"))
		.query(async ({ input }) => {
			const organization = await prisma.organization.findUnique({
				where: { id: input.organizationId },
				include: {
					subscriptions: {
						where: { status: { in: ["TRIALING", "ACTIVE"] } },
						orderBy: { createdAt: "desc" },
						take: 1,
					},
				},
			});

			if (!organization || organization.subscriptions.length === 0) {
				return {
					organizationId: input.organizationId,
					planName: null,
					features: [],
				};
			}

			const subscription = organization.subscriptions[0];
			const plan = await prisma.subscriptionPlan.findUnique({
				where: { name: subscription.planName },
			});

			if (!plan) {
				return {
					organizationId: input.organizationId,
					planName: subscription.planName,
					features: [],
				};
			}

			const now = new Date();
			const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

			// Get current usage for all features
			const featureUsage = await prisma.usageMetrics.groupBy({
				by: ["feature"],
				where: {
					organizationId: input.organizationId,
					periodStart: startOfDay,
				},
				_sum: { value: true },
			});

			const featuresWithUsage = plan.features.map((feature: any) => {
				const usage = featureUsage.find(u => u.feature === feature.name);
				const currentUsage = usage?._sum.value || 0;

				return {
					name: feature.name,
					value: feature.value,
					limit: feature.limit,
					currentUsage,
					usageExceeded: feature.limit ? currentUsage >= feature.limit : false,
					remaining: feature.limit ? Math.max(0, feature.limit - currentUsage) : null,
				};
			});

			return {
				organizationId: input.organizationId,
				planName: plan.name,
				features: featuresWithUsage,
			};
		}),

	// ============================================================================
	// POLAR.SH WEBHOOK HANDLER
	// ============================================================================

	// Handle Polar.sh webhooks
	handleWebhook: publicProcedure
		.input(z.object({
			type: z.string(),
			data: z.any(),
			signature: z.string().optional(),
		}))
		.mutation(async ({ ctx, input }) => {
			const { type, data, signature } = input;

			// Verify webhook signature if provided
			if (signature && process.env.POLAR_WEBHOOK_SECRET) {
				// TODO: Implement signature verification
				// const isValid = verifyPolarSignature(signature, JSON.stringify(input), process.env.POLAR_WEBHOOK_SECRET);
				// if (!isValid) {
				// 	throw new TRPCError({
				// 		code: "UNAUTHORIZED",
				// 		message: "Invalid webhook signature",
				// 	});
				// }
			}

			await handlePolarWebhook({ type, data }, ctx);

			return { success: true, message: `Webhook ${type} processed successfully` };
		}),
});

export type SubscriptionsRouter = typeof subscriptionsRouter;