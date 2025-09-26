import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";
import { polarClient } from "../lib/payments";

// Input validation schemas
const billingHistoryFiltersSchema = z.object({
  organizationId: z.string().optional(),
  subscriptionId: z.string().optional(),
  eventType: z.enum([
    "SUBSCRIPTION_CREATED",
    "SUBSCRIPTION_UPDATED",
    "SUBSCRIPTION_CANCELED",
    "PAYMENT_SUCCEEDED",
    "PAYMENT_FAILED",
    "INVOICE_CREATED",
    "INVOICE_PAID",
    "INVOICE_OVERDUE",
    "CREDIT_APPLIED",
    "REFUND_ISSUED"
  ]).optional(),
  status: z.enum(["PENDING", "PROCESSING", "SUCCEEDED", "FAILED", "CANCELED", "REFUNDED"]).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  search: z.string().optional(),
  limit: z.number().min(1).max(100).default(20),
  offset: z.number().min(0).default(0),
});

const invoiceFiltersSchema = z.object({
  organizationId: z.string().optional(),
  subscriptionId: z.string().optional(),
  status: z.enum(["draft", "open", "paid", "void", "uncollectible"]).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  limit: z.number().min(1).max(100).default(20),
  offset: z.number().min(0).default(0),
});

const paymentMethodSchema = z.object({
  organizationId: z.string(),
  type: z.enum(['card', 'bank_account', 'paypal', 'apple_pay', 'google_pay']),
  billingDetails: z.object({
    name: z.string().optional(),
    email: z.string().optional(),
    address: z.object({
      line1: z.string(),
      line2: z.string().optional(),
      city: z.string(),
      state: z.string(),
      postalCode: z.string(),
      country: z.string(),
    }).optional(),
  }).optional(),
  metadata: z.record(z.unknown()).optional(),
});

const analyticsFiltersSchema = z.object({
  organizationId: z.string().optional(),
  periodType: z.enum(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("MONTHLY"),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  includeRefunds: z.boolean().default(true),
});

export const billingRouter = router({
  // ============================================================================
  // BILLING HISTORY APIs
  // ============================================================================

  // Get comprehensive billing history
  getBillingHistory: protectedProcedure
    .input(billingHistoryFiltersSchema)
    .use(withAudit("billing.getBillingHistory", "BILLING"))
    .query(async ({ ctx, input }) => {
      const {
        organizationId,
        subscriptionId,
        eventType,
        status,
        startDate,
        endDate,
        search,
        limit,
        offset
      } = input;

      const where: any = {
        ...(organizationId && { organizationId }),
        ...(subscriptionId && { subscriptionId }),
        ...(eventType && { eventType }),
        ...(status && { status }),
        ...(startDate && endDate && {
          eventDate: {
            gte: new Date(startDate),
            lte: new Date(endDate),
          },
        }),
        ...(search && {
          OR: [
            { description: { contains: search, mode: "insensitive" as const } },
            { externalId: { contains: search, mode: "insensitive" as const } },
          ],
        }),
      };

      const [billingHistory, total] = await Promise.all([
        prisma.billingHistory.findMany({
          where,
          include: {
            subscription: {
              include: {
                organization: true,
              },
            },
          },
          take: limit,
          skip: offset,
          orderBy: { eventDate: "desc" },
        }),
        prisma.billingHistory.count({ where }),
      ]);

      return {
        billingHistory,
        total,
        hasMore: offset + limit < total,
      };
    }),

  // Export billing history
  exportBillingHistory: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
      startDate: z.string().datetime(),
      endDate: z.string().datetime(),
      format: z.enum(["csv", "json", "pdf"]).default("csv"),
    }))
    .use(withAudit("billing.exportBillingHistory", "BILLING"))
    .query(async ({ ctx, input }) => {
      const { organizationId, startDate, endDate, format } = input;

      const where: any = {
        ...(organizationId && { organizationId }),
        eventDate: {
          gte: new Date(startDate),
          lte: new Date(endDate),
        },
      };

      const billingHistory = await prisma.billingHistory.findMany({
        where,
        include: {
          subscription: {
            include: {
              organization: true,
            },
          },
        },
        orderBy: { eventDate: "desc" },
      });

      // Format data based on requested format
      if (format === "csv") {
        const csvData = billingHistory.map(record => ({
          date: record.eventDate.toISOString(),
          type: record.eventType,
          description: record.description,
          amount: record.amount / 100, // Convert cents to dollars
          currency: record.currency,
          status: record.status,
          organization: record.subscription?.organization?.name || "Unknown",
          subscription: record.subscription?.planName || "Unknown",
        }));

        return {
          format: "csv",
          data: csvData,
          filename: `billing-history-${new Date().toISOString().split('T')[0]}.csv`,
        };
      }

      return {
        format,
        data: billingHistory,
        filename: `billing-history-${new Date().toISOString().split('T')[0]}.${format}`,
      };
    }),

  // ============================================================================
  // INVOICE MANAGEMENT APIs
  // ============================================================================

  // Get invoices
  getInvoices: protectedProcedure
    .input(invoiceFiltersSchema)
    .use(withAudit("billing.getInvoices", "BILLING"))
    .query(async ({ ctx, input }) => {
      const { organizationId, subscriptionId, status, startDate, endDate, limit, offset } = input;

      const where: any = {
        ...(organizationId && { organizationId }),
        ...(subscriptionId && { subscriptionId }),
        ...(status && { externalStatus: status }),
        ...(startDate && endDate && {
          eventDate: {
            gte: new Date(startDate),
            lte: new Date(endDate),
          },
        }),
      };

      const [invoices, total] = await Promise.all([
        prisma.billingHistory.findMany({
          where: {
            ...where,
            eventType: { in: ["INVOICE_CREATED", "INVOICE_PAID", "INVOICE_OVERDUE"] },
          },
          include: {
            subscription: {
              include: {
                organization: true,
              },
            },
          },
          take: limit,
          skip: offset,
          orderBy: { eventDate: "desc" },
        }),
        prisma.billingHistory.count({
          where: {
            ...where,
            eventType: { in: ["INVOICE_CREATED", "INVOICE_PAID", "INVOICE_OVERDUE"] },
          },
        }),
      ]);

      return {
        invoices,
        total,
        hasMore: offset + limit < total,
      };
    }),

  // Get invoice by ID
  getInvoiceById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .use(withAudit("billing.getInvoiceById", "BILLING"))
    .query(async ({ ctx, input }) => {
      const invoice = await prisma.billingHistory.findUnique({
        where: { id: input.id },
        include: {
          subscription: {
            include: {
              organization: true,
            },
          },
        },
      });

      if (!invoice) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Invoice not found",
        });
      }

      return invoice;
    }),

  // Generate invoice
  generateInvoice: adminProcedure
    .input(z.object({
      subscriptionId: z.string(),
      amount: z.number().min(0),
      description: z.string().optional(),
      dueDate: z.string().datetime().optional(),
    }))
    .use(withAudit("billing.generateInvoice", "BILLING"))
    .mutation(async ({ ctx, input }) => {
      const { subscriptionId, amount, description, dueDate } = input;

      const subscription = await prisma.subscription.findUnique({
        where: { id: subscriptionId },
        include: { organization: true },
      });

      if (!subscription) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Subscription not found",
        });
      }

      const invoice = await prisma.billingHistory.create({
        data: {
          subscriptionId,
          organizationId: subscription.organizationId,
          eventType: "INVOICE_CREATED",
          amount,
          currency: subscription.currency,
          externalStatus: "draft",
          description: description || `Invoice for ${subscription.planName}`,
          status: "PENDING",
          eventDate: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      // Audit log
      await auditLog({
        prisma: ctx.prisma,
        eventName: "invoice.generated",
        category: "BILLING",
        actorId: ctx.session.user.id,
        resourceType: "BillingHistory",
        resourceId: invoice.id,
        action: "CREATE",
        description: `Invoice generated for subscription ${subscription.planName}`,
        details: { amount, subscriptionId },
      });

      return invoice;
    }),

  // ============================================================================
  // PAYMENT METHOD APIs
  // ============================================================================

  // Get payment methods
  getPaymentMethods: protectedProcedure
    .input(z.object({ organizationId: z.string() }))
    .use(withAudit("billing.getPaymentMethods", "BILLING"))
    .query(async ({ ctx, input }) => {
      const organization = await prisma.organization.findUnique({
        where: { id: input.organizationId },
      });

      if (!organization) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Organization not found",
        });
      }

      const polarCustomerId = (organization.metadata as any)?.polarCustomerId;
      if (!polarCustomerId) {
        return [];
      }

      try {
        // Note: This would need to be implemented based on actual Polar.sh SDK
        // For now, return mock data structure
        const paymentMethods = await polarClient.customers.listPaymentMethods(polarCustomerId);
        return paymentMethods;
      } catch (error) {
        console.error("Error fetching payment methods:", error);
        return [];
      }
    }),

  // Add payment method
  addPaymentMethod: protectedProcedure
    .input(paymentMethodSchema)
    .use(withAudit("billing.addPaymentMethod", "BILLING"))
    .mutation(async ({ ctx, input }) => {
      const { organizationId, type, billingDetails, metadata } = input;

      const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
      });

      if (!organization) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Organization not found",
        });
      }

      const polarCustomerId = (organization.metadata as any)?.polarCustomerId;
      if (!polarCustomerId) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No customer found for organization",
        });
      }

      try {
        // Note: This would need to be implemented based on actual Polar.sh SDK
        const paymentMethod = await polarClient.customers.createPaymentMethod(polarCustomerId, {
          type,
          billingDetails,
          metadata: {
            organizationId,
            ...metadata,
          },
        });

        // Store payment method mapping in database
        const orgMetadata = organization.metadata as any;
        if (!orgMetadata.paymentMethods) {
          orgMetadata.paymentMethods = {};
        }

        orgMetadata.paymentMethods[paymentMethod.id] = {
          type,
          isDefault: Object.keys(orgMetadata.paymentMethods).length === 0,
          createdAt: new Date(),
        };

        await prisma.organization.update({
          where: { id: organizationId },
          data: { metadata: orgMetadata },
        });

        return paymentMethod;
      } catch (error) {
        console.error("Error adding payment method:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to add payment method",
        });
      }
    }),

  // Update payment method
  updatePaymentMethod: protectedProcedure
    .input(z.object({
      paymentMethodId: z.string(),
      organizationId: z.string(),
      billingDetails: paymentMethodSchema.shape.billingDetails.optional(),
      metadata: z.record(z.unknown()).optional(),
    }))
    .use(withAudit("billing.updatePaymentMethod", "BILLING"))
    .mutation(async ({ ctx, input }) => {
      const { paymentMethodId, organizationId, billingDetails, metadata } = input;

      try {
        // Note: This would need to be implemented based on actual Polar.sh SDK
        const paymentMethod = await polarClient.customers.updatePaymentMethod(paymentMethodId, {
          billingDetails,
          metadata,
        });

        return paymentMethod;
      } catch (error) {
        console.error("Error updating payment method:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update payment method",
        });
      }
    }),

  // Delete payment method
  deletePaymentMethod: protectedProcedure
    .input(z.object({
      paymentMethodId: z.string(),
      organizationId: z.string(),
    }))
    .use(withAudit("billing.deletePaymentMethod", "BILLING"))
    .mutation(async ({ ctx, input }) => {
      const { paymentMethodId, organizationId } = input;

      const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
      });

      if (!organization) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Organization not found",
        });
      }

      try {
        // Note: This would need to be implemented based on actual Polar.sh SDK
        await polarClient.customers.deletePaymentMethod(paymentMethodId);

        // Remove from organization metadata
        const orgMetadata = organization.metadata as any;
        if (orgMetadata.paymentMethods?.[paymentMethodId]) {
          delete orgMetadata.paymentMethods[paymentMethodId];
          await prisma.organization.update({
            where: { id: organizationId },
            data: { metadata: orgMetadata },
          });
        }

        return { success: true };
      } catch (error) {
        console.error("Error deleting payment method:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete payment method",
        });
      }
    }),

  // Set default payment method
  setDefaultPaymentMethod: protectedProcedure
    .input(z.object({
      paymentMethodId: z.string(),
      organizationId: z.string(),
    }))
    .use(withAudit("billing.setDefaultPaymentMethod", "BILLING"))
    .mutation(async ({ ctx, input }) => {
      const { paymentMethodId, organizationId } = input;

      const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
      });

      if (!organization) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Organization not found",
        });
      }

      const orgMetadata = organization.metadata as any;
      const paymentMethods = orgMetadata?.paymentMethods || {};

      // Set all payment methods to non-default
      Object.keys(paymentMethods).forEach(id => {
        paymentMethods[id].isDefault = false;
      });

      // Set the selected payment method as default
      if (paymentMethods[paymentMethodId]) {
        paymentMethods[paymentMethodId].isDefault = true;
      }

      await prisma.organization.update({
        where: { id: organizationId },
        data: { metadata: { ...orgMetadata, paymentMethods } },
      });

      return { success: true };
    }),

  // ============================================================================
  // BILLING ANALYTICS APIs
  // ============================================================================

  // Get revenue analytics
  getRevenueAnalytics: protectedProcedure
    .input(analyticsFiltersSchema)
    .use(withAudit("billing.getRevenueAnalytics", "BILLING"))
    .query(async ({ ctx, input }) => {
      const { organizationId, periodType, startDate, endDate, includeRefunds } = input;

      const where: any = {
        ...(organizationId && { organizationId }),
        eventType: {
          in: includeRefunds
            ? ["PAYMENT_SUCCEEDED", "REFUND_ISSUED"]
            : ["PAYMENT_SUCCEEDED"],
        },
        ...(startDate && endDate && {
          eventDate: {
            gte: new Date(startDate),
            lte: new Date(endDate),
          },
        }),
      };

      const billingData = await prisma.billingHistory.findMany({
        where,
        orderBy: { eventDate: "asc" },
      });

      // Aggregate revenue by period
      const revenueByPeriod = new Map();
      const totalRevenue = { gross: 0, net: 0, refunds: 0 };

      billingData.forEach(record => {
        const date = record.eventDate.toISOString().split('T')[0];
        const periodKey = periodType === "MONTHLY"
          ? `${date.substring(0, 7)}-01`
          : periodType === "WEEKLY"
          ? new Date(record.eventDate).toISOString().split('T')[0]
          : date;

        if (!revenueByPeriod.has(periodKey)) {
          revenueByPeriod.set(periodKey, { gross: 0, net: 0, refunds: 0, count: 0 });
        }

        const period = revenueByPeriod.get(periodKey);
        const amount = record.amount / 100; // Convert cents to dollars

        if (record.eventType === "PAYMENT_SUCCEEDED") {
          period.gross += amount;
          period.net += amount;
          totalRevenue.gross += amount;
          totalRevenue.net += amount;
        } else if (record.eventType === "REFUND_ISSUED") {
          period.refunds += amount;
          period.net -= amount;
          totalRevenue.refunds += amount;
          totalRevenue.net -= amount;
        }

        period.count++;
      });

      return {
        revenueByPeriod: Array.from(revenueByPeriod.entries()).map(([period, data]) => ({
          period,
          ...data,
        })),
        totalRevenue,
        periodType,
        recordCount: billingData.length,
      };
    }),

  // Get payment analytics
  getPaymentAnalytics: protectedProcedure
    .input(analyticsFiltersSchema)
    .use(withAudit("billing.getPaymentAnalytics", "BILLING"))
    .query(async ({ ctx, input }) => {
      const { organizationId, startDate, endDate } = input;

      const where: any = {
        ...(organizationId && { organizationId }),
        eventType: { in: ["PAYMENT_SUCCEEDED", "PAYMENT_FAILED"] },
        ...(startDate && endDate && {
          eventDate: {
            gte: new Date(startDate),
            lte: new Date(endDate),
          },
        }),
      };

      const [paymentData, totalPayments] = await Promise.all([
        prisma.billingHistory.findMany({
          where,
          orderBy: { eventDate: "desc" },
        }),
        prisma.billingHistory.count({ where }),
      ]);

      const analytics = {
        totalPayments,
        successfulPayments: paymentData.filter(p => p.eventType === "PAYMENT_SUCCEEDED").length,
        failedPayments: paymentData.filter(p => p.eventType === "PAYMENT_FAILED").length,
        successRate: totalPayments > 0 ? (paymentData.filter(p => p.eventType === "PAYMENT_SUCCEEDED").length / totalPayments) * 100 : 0,
        totalAmount: paymentData
          .filter(p => p.eventType === "PAYMENT_SUCCEEDED")
          .reduce((sum, p) => sum + (p.amount / 100), 0),
        failedAmount: paymentData
          .filter(p => p.eventType === "PAYMENT_FAILED")
          .reduce((sum, p) => sum + (p.amount / 100), 0),
        averagePaymentAmount: 0,
        paymentMethods: new Map(),
        failureReasons: new Map(),
      };

      // Calculate average payment amount
      const successfulPayments = paymentData.filter(p => p.eventType === "PAYMENT_SUCCEEDED");
      if (successfulPayments.length > 0) {
        analytics.averagePaymentAmount = analytics.totalAmount / successfulPayments.length;
      }

      // Analyze payment methods and failure reasons
      paymentData.forEach(payment => {
        const metadata = payment.metadata as any;

        if (payment.eventType === "PAYMENT_SUCCEEDED") {
          const method = metadata?.paymentMethod || "unknown";
          analytics.paymentMethods.set(method, (analytics.paymentMethods.get(method) || 0) + 1);
        } else if (payment.eventType === "PAYMENT_FAILED") {
          const reason = payment.failureReason || "unknown";
          analytics.failureReasons.set(reason, (analytics.failureReasons.get(reason) || 0) + 1);
        }
      });

      return {
        ...analytics,
        paymentMethods: Array.from(analytics.paymentMethods.entries()),
        failureReasons: Array.from(analytics.failureReasons.entries()),
      };
    }),

  // Get subscription analytics
  getSubscriptionAnalytics: protectedProcedure
    .input(z.object({
      organizationId: z.string().optional(),
    }))
    .use(withAudit("billing.getSubscriptionAnalytics", "BILLING"))
    .query(async ({ ctx, input }) => {
      const { organizationId } = input;

      const where: any = {
        ...(organizationId && { organizationId }),
      };

      const [
        totalSubscriptions,
        activeSubscriptions,
        trialingSubscriptions,
        canceledSubscriptions,
        pastDueSubscriptions,
        monthlyRevenue,
        yearlyRevenue,
        churnRate,
      ] = await Promise.all([
        prisma.subscription.count({ where }),
        prisma.subscription.count({ where: { ...where, status: "ACTIVE" } }),
        prisma.subscription.count({ where: { ...where, status: "TRIALING" } }),
        prisma.subscription.count({ where: { ...where, status: "CANCELED" } }),
        prisma.subscription.count({ where: { ...where, status: "PAST_DUE" } }),
        prisma.subscription.aggregate({
          where: { ...where, status: "ACTIVE", billingCycle: "MONTHLY" },
          _sum: { unitAmount: true },
        }),
        prisma.subscription.aggregate({
          where: { ...where, status: "ACTIVE", billingCycle: "YEARLY" },
          _sum: { unitAmount: true },
        }),
        // Calculate churn rate (canceled subscriptions in last 30 days)
        prisma.subscription.count({
          where: {
            ...where,
            status: "CANCELED",
            canceledAt: {
              gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
            },
          },
        }),
      ]);

      const totalRevenue = (monthlyRevenue._sum.unitAmount || 0) + (yearlyRevenue._sum.unitAmount || 0);

      return {
        totalSubscriptions,
        activeSubscriptions,
        trialingSubscriptions,
        canceledSubscriptions,
        pastDueSubscriptions,
        churnRate: totalSubscriptions > 0 ? (churnRate / totalSubscriptions) * 100 : 0,
        activePercentage: totalSubscriptions > 0 ? (activeSubscriptions / totalSubscriptions) * 100 : 0,
        monthlyRevenue: (monthlyRevenue._sum.unitAmount || 0) / 100,
        yearlyRevenue: (yearlyRevenue._sum.unitAmount || 0) / 100,
        totalRevenue: totalRevenue / 100,
        averageRevenuePerUser: activeSubscriptions > 0 ? totalRevenue / activeSubscriptions / 100 : 0,
      };
    }),
});

export type BillingRouter = typeof billingRouter;