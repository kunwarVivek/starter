import { Polar } from "@polar-sh/sdk";
import { TRPCError } from "@trpc/server";
import prisma from "../db";
import { auditLog } from "./audit";

export const polarClient = new Polar({
	accessToken: process.env.POLAR_ACCESS_TOKEN,
	server: process.env.NODE_ENV === "production" ? "production" : "sandbox",
});

// Types for Polar.sh integration
export interface CreateSubscriptionParams {
	organizationId: string;
	planId: string;
	customerId?: string;
	customerEmail?: string;
	paymentMethodId?: string;
	metadata?: Record<string, any>;
}

export interface UpdateSubscriptionParams {
	subscriptionId: string;
	planId?: string;
	quantity?: number;
	cancelAtPeriodEnd?: boolean;
	metadata?: Record<string, any>;
}

export interface CreateCustomerParams {
	organizationId: string;
	email: string;
	name?: string;
	metadata?: Record<string, any>;
}

// Customer management functions
export const createPolarCustomer = async (params: CreateCustomerParams) => {
	try {
		const customer = await polarClient.customers.create({
			email: params.email,
			name: params.name,
			metadata: {
				organizationId: params.organizationId,
				...params.metadata,
			},
		});

		// Store customer mapping in database
		await prisma.organization.update({
			where: { id: params.organizationId },
			data: {
				metadata: {
					polarCustomerId: customer.id,
				} as any,
			},
		});

		return customer;
	} catch (error) {
		console.error("Error creating Polar customer:", error);
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Failed to create customer in Polar",
		});
	}
};

export const getPolarCustomer = async (organizationId: string) => {
	try {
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
			return null;
		}

		const customer = await polarClient.customers.get(polarCustomerId);
		return customer;
	} catch (error) {
		console.error("Error fetching Polar customer:", error);
		return null;
	}
};

// Product/Plan management functions
export const createPolarProduct = async (planId: string) => {
	try {
		const plan = await prisma.subscriptionPlan.findUnique({
			where: { id: planId },
		});

		if (!plan) {
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Plan not found",
			});
		}

		const product = await polarClient.products.create({
			name: plan.name,
			description: plan.description || `${plan.name} subscription plan`,
			metadata: {
				planId: plan.id,
				maxUsers: plan.maxUsers,
				maxTeams: plan.maxTeams,
			},
		});

		// Store product mapping
		await prisma.subscriptionPlan.update({
			where: { id: planId },
			data: {
				metadata: {
					polarProductId: product.id,
				} as any,
			},
		});

		return product;
	} catch (error) {
		console.error("Error creating Polar product:", error);
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Failed to create product in Polar",
		});
	}
};

export const getPolarProduct = async (planId: string) => {
	try {
		const plan = await prisma.subscriptionPlan.findUnique({
			where: { id: planId },
		});

		if (!plan) {
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Plan not found",
			});
		}

		const polarProductId = (plan.metadata as any)?.polarProductId;
		if (!polarProductId) {
			return null;
		}

		const product = await polarClient.products.get(polarProductId);
		return product;
	} catch (error) {
		console.error("Error fetching Polar product:", error);
		return null;
	}
};

// Subscription management functions
export const createPolarSubscription = async (params: CreateSubscriptionParams) => {
	try {
		const organization = await prisma.organization.findUnique({
			where: { id: params.organizationId },
		});

		if (!organization) {
			throw new TRPCError({
				code: "NOT_FOUND",
				message: "Organization not found",
			});
		}

		// Get or create customer
		let customer = await getPolarCustomer(params.organizationId);
		if (!customer) {
			customer = await createPolarCustomer({
				organizationId: params.organizationId,
				email: params.customerEmail || `${params.organizationId}@organization.local`,
				name: organization.name,
			});
		}

		// Get or create product
		let product = await getPolarProduct(params.planId);
		if (!product) {
			product = await createPolarProduct(params.planId);
		}

		const subscription = await polarClient.subscriptions.create({
			customerId: customer.id,
			productId: product.id,
			quantity: 1,
			metadata: {
				organizationId: params.organizationId,
				planId: params.planId,
				...params.metadata,
			},
		});

		return subscription;
	} catch (error) {
		console.error("Error creating Polar subscription:", error);
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Failed to create subscription in Polar",
		});
	}
};

export const updatePolarSubscription = async (params: UpdateSubscriptionParams) => {
	try {
		const subscription = await polarClient.subscriptions.update(params.subscriptionId, {
			...(params.planId && { productId: params.planId }),
			...(params.quantity && { quantity: params.quantity }),
			...(params.cancelAtPeriodEnd !== undefined && { cancelAtPeriodEnd: params.cancelAtPeriodEnd }),
			...(params.metadata && { metadata: params.metadata }),
		});

		return subscription;
	} catch (error) {
		console.error("Error updating Polar subscription:", error);
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Failed to update subscription in Polar",
		});
	}
};

export const cancelPolarSubscription = async (subscriptionId: string, cancelAtPeriodEnd: boolean = true) => {
	try {
		const subscription = await polarClient.subscriptions.update(subscriptionId, {
			cancelAtPeriodEnd,
		});

		return subscription;
	} catch (error) {
		console.error("Error canceling Polar subscription:", error);
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Failed to cancel subscription in Polar",
		});
	}
};

// Invoice management functions
export const getPolarInvoices = async (customerId: string) => {
	try {
		const invoices = await polarClient.invoices.list({
			customerId,
		});

		return invoices;
	} catch (error) {
		console.error("Error fetching Polar invoices:", error);
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Failed to fetch invoices from Polar",
		});
	}
};

export const getPolarInvoice = async (invoiceId: string) => {
	try {
		const invoice = await polarClient.invoices.get(invoiceId);
		return invoice;
	} catch (error) {
		console.error("Error fetching Polar invoice:", error);
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "Failed to fetch invoice from Polar",
		});
	}
};

// Webhook handling for Polar.sh events
export const handlePolarWebhook = async (event: any, ctx: any) => {
	try {
		switch (event.type) {
			case "subscription.created":
				await handleSubscriptionCreated(event.data, ctx);
				break;
			case "subscription.updated":
				await handleSubscriptionUpdated(event.data, ctx);
				break;
			case "subscription.canceled":
				await handleSubscriptionCanceled(event.data, ctx);
				break;
			case "invoice.created":
				await handleInvoiceCreated(event.data, ctx);
				break;
			case "invoice.paid":
				await handleInvoicePaid(event.data, ctx);
				break;
			case "invoice.payment_failed":
				await handleInvoicePaymentFailed(event.data, ctx);
				break;
			default:
				console.log(`Unhandled webhook event: ${event.type}`);
		}
	} catch (error) {
		console.error("Error handling Polar webhook:", error);
		throw error;
	}
};

const handleSubscriptionCreated = async (data: any, ctx: any) => {
	const { organizationId } = data.metadata;

	await prisma.subscription.updateMany({
		where: { organizationId },
		data: {
			status: "ACTIVE",
			updatedAt: new Date(),
		},
	});

	await auditLog({
		prisma: ctx.prisma,
		eventName: "subscription.polar_created",
		category: "BILLING",
		actorId: "system",
		resourceType: "Subscription",
		resourceId: data.id,
		action: "CREATE",
		description: `Subscription created in Polar: ${data.id}`,
		details: data,
	});
};

const handleSubscriptionUpdated = async (data: any, ctx: any) => {
	const { organizationId } = data.metadata;

	await prisma.subscription.updateMany({
		where: { organizationId },
		data: {
			status: data.status,
			cancelAtPeriodEnd: data.cancelAtPeriodEnd,
			updatedAt: new Date(),
		},
	});

	await auditLog({
		prisma: ctx.prisma,
		eventName: "subscription.polar_updated",
		category: "BILLING",
		actorId: "system",
		resourceType: "Subscription",
		resourceId: data.id,
		action: "UPDATE",
		description: `Subscription updated in Polar: ${data.id}`,
		details: data,
	});
};

const handleSubscriptionCanceled = async (data: any, ctx: any) => {
	const { organizationId } = data.metadata;

	await prisma.subscription.updateMany({
		where: { organizationId },
		data: {
			status: "CANCELED",
			canceledAt: new Date(),
			updatedAt: new Date(),
		},
	});

	await auditLog({
		prisma: ctx.prisma,
		eventName: "subscription.polar_canceled",
		category: "BILLING",
		actorId: "system",
		resourceType: "Subscription",
		resourceId: data.id,
		action: "CANCEL",
		description: `Subscription canceled in Polar: ${data.id}`,
		details: data,
	});
};

const handleInvoiceCreated = async (data: any, ctx: any) => {
	await prisma.billingHistory.create({
		data: {
			subscriptionId: data.subscriptionId,
			organizationId: data.customer.metadata.organizationId,
			eventType: "INVOICE_CREATED",
			amount: data.amount,
			currency: data.currency,
			externalId: data.id,
			externalStatus: data.status,
			description: `Invoice created: ${data.id}`,
			status: "PENDING",
			eventDate: new Date(data.createdAt),
			createdAt: new Date(),
			updatedAt: new Date(),
		},
	});

	await auditLog({
		prisma: ctx.prisma,
		eventName: "invoice.polar_created",
		category: "BILLING",
		actorId: "system",
		resourceType: "BillingHistory",
		resourceId: data.id,
		action: "CREATE",
		description: `Invoice created in Polar: ${data.id}`,
		details: data,
	});
};

const handleInvoicePaid = async (data: any, ctx: any) => {
	await prisma.billingHistory.updateMany({
		where: { externalId: data.id },
		data: {
			status: "SUCCEEDED",
			externalStatus: data.status,
			updatedAt: new Date(),
		},
	});

	await auditLog({
		prisma: ctx.prisma,
		eventName: "invoice.polar_paid",
		category: "BILLING",
		actorId: "system",
		resourceType: "BillingHistory",
		resourceId: data.id,
		action: "UPDATE",
		description: `Invoice paid in Polar: ${data.id}`,
		details: data,
	});
};

const handleInvoicePaymentFailed = async (data: any, ctx: any) => {
	await prisma.billingHistory.updateMany({
		where: { externalId: data.id },
		data: {
			status: "FAILED",
			externalStatus: data.status,
			failureReason: data.failureReason,
			updatedAt: new Date(),
		},
	});

	await auditLog({
		prisma: ctx.prisma,
		eventName: "invoice.polar_payment_failed",
		category: "BILLING",
		actorId: "system",
		resourceType: "BillingHistory",
		resourceId: data.id,
		action: "UPDATE",
		description: `Invoice payment failed in Polar: ${data.id}`,
		details: data,
	});
};

// Payment Method Management
export interface PaymentMethodParams {
  organizationId: string;
  type: 'card' | 'bank_account' | 'paypal' | 'apple_pay' | 'google_pay';
  metadata?: Record<string, any>;
}

export interface CreatePaymentMethodParams extends PaymentMethodParams {
  customerId: string;
  billingDetails?: {
    name?: string;
    email?: string;
    address?: {
      line1: string;
      line2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
  };
}

export interface UpdatePaymentMethodParams {
  paymentMethodId: string;
  billingDetails?: {
    name?: string;
    email?: string;
    address?: {
      line1: string;
      line2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
  };
  metadata?: Record<string, any>;
}

// Enhanced payment method functions
export const createPaymentMethod = async (params: CreatePaymentMethodParams) => {
  try {
    const paymentMethod = await polarClient.paymentMethods.create({
      customerId: params.customerId,
      type: params.type,
      billingDetails: params.billingDetails,
      metadata: {
        organizationId: params.organizationId,
        ...params.metadata,
      },
    });

    // Store payment method mapping in database
    await prisma.organization.update({
      where: { id: params.organizationId },
      data: {
        metadata: {
          paymentMethods: {
            [paymentMethod.id]: {
              type: params.type,
              isDefault: false,
              createdAt: new Date(),
            },
          },
        } as any,
      },
    });

    return paymentMethod;
  } catch (error) {
    console.error("Error creating payment method:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create payment method",
    });
  }
};

export const getPaymentMethods = async (organizationId: string) => {
  try {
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
      return [];
    }

    const paymentMethods = await polarClient.paymentMethods.list({
      customerId: polarCustomerId,
    });

    return paymentMethods;
  } catch (error) {
    console.error("Error fetching payment methods:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to fetch payment methods",
    });
  }
};

export const updatePaymentMethod = async (params: UpdatePaymentMethodParams) => {
  try {
    const paymentMethod = await polarClient.paymentMethods.update(params.paymentMethodId, {
      billingDetails: params.billingDetails,
      metadata: params.metadata,
    });

    return paymentMethod;
  } catch (error) {
    console.error("Error updating payment method:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to update payment method",
    });
  }
};

export const deletePaymentMethod = async (paymentMethodId: string, organizationId: string) => {
  try {
    await polarClient.paymentMethods.delete(paymentMethodId);

    // Remove from organization metadata
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (organization) {
      const metadata = organization.metadata as any;
      if (metadata?.paymentMethods?.[paymentMethodId]) {
        delete metadata.paymentMethods[paymentMethodId];
        await prisma.organization.update({
          where: { id: organizationId },
          data: { metadata },
        });
      }
    }

    return { success: true };
  } catch (error) {
    console.error("Error deleting payment method:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to delete payment method",
    });
  }
};

export const setDefaultPaymentMethod = async (paymentMethodId: string, organizationId: string) => {
  try {
    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Organization not found",
      });
    }

    const metadata = organization.metadata as any;
    const paymentMethods = metadata?.paymentMethods || {};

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
      data: { metadata: { ...metadata, paymentMethods } },
    });

    return { success: true };
  } catch (error) {
    console.error("Error setting default payment method:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to set default payment method",
    });
  }
};

// Enhanced subscription creation with payment method
export const createSubscriptionWithPaymentMethod = async (params: CreateSubscriptionParams & { paymentMethodId?: string }) => {
  try {
    const organization = await prisma.organization.findUnique({
      where: { id: params.organizationId },
    });

    if (!organization) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Organization not found",
      });
    }

    // Get or create customer
    let customer = await getPolarCustomer(params.organizationId);
    if (!customer) {
      customer = await createPolarCustomer({
        organizationId: params.organizationId,
        email: params.customerEmail || `${params.organizationId}@organization.local`,
        name: organization.name,
      });
    }

    // Get or create product
    let product = await getPolarProduct(params.planId);
    if (!product) {
      product = await createPolarProduct(params.planId);
    }

    // Create subscription with payment method if provided
    const subscriptionData: any = {
      customerId: customer.id,
      productId: product.id,
      quantity: 1,
      metadata: {
        organizationId: params.organizationId,
        planId: params.planId,
        ...params.metadata,
      },
    };

    if (params.paymentMethodId) {
      subscriptionData.defaultPaymentMethodId = params.paymentMethodId;
    }

    const subscription = await polarClient.subscriptions.create(subscriptionData);

    return subscription;
  } catch (error) {
    console.error("Error creating subscription with payment method:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create subscription with payment method",
    });
  }
};

// Process payment for existing subscription
export const processPayment = async (subscriptionId: string, amount: number, currency: string = 'USD') => {
  try {
    const payment = await polarClient.payments.create({
      subscriptionId,
      amount,
      currency,
    });

    return payment;
  } catch (error) {
    console.error("Error processing payment:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to process payment",
    });
  }
};

// Retry failed payment
export const retryPayment = async (paymentId: string) => {
  try {
    const payment = await polarClient.payments.retry(paymentId);
    return payment;
  } catch (error) {
    console.error("Error retrying payment:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to retry payment",
    });
  }
};

// Refund payment
export const refundPayment = async (paymentId: string, amount?: number, reason?: string) => {
  try {
    const refund = await polarClient.payments.refund(paymentId, {
      amount,
      reason,
    });

    return refund;
  } catch (error) {
    console.error("Error refunding payment:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to refund payment",
    });
  }
};