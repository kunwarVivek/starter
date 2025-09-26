import { initTRPC, TRPCError } from "@trpc/server";
import type { Context } from "./context";

export const t = initTRPC.context<Context>().create();

export const router = t.router;

export const publicProcedure = t.procedure;

// Base protected procedure with session validation
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
	if (!ctx.session) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Authentication required",
			cause: "No session",
		});
	}
	return next({
		ctx: {
			...ctx,
			session: ctx.session,
		},
	});
});

// Organization context procedure - requires user to be part of an organization
export const organizationProcedure = protectedProcedure.use(async ({ ctx, next }) => {
	if (!ctx.session.user?.id) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "User ID required",
		});
	}

	// For now, we'll create a basic organization check
	// TODO: Implement proper organization context when schema is fixed
	return next({
		ctx: {
			...ctx,
			session: ctx.session,
			// Placeholder for organization context
		},
	});
});

// Organization-specific procedure - requires specific organization context
export const orgSpecificProcedure = organizationProcedure.use(async ({ ctx, input, next }) => {
	const organizationId = (input as any)?.organizationId;

	if (!organizationId) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Organization ID required",
		});
	}

	// TODO: Implement proper organization access verification
	return next({
		ctx: {
			...ctx,
			session: ctx.session,
			organizationId,
		},
	});
});

// Admin procedure - requires admin role in organization
export const adminProcedure = orgSpecificProcedure.use(async ({ ctx, next }) => {
	// TODO: Implement proper admin role verification
	return next({
		ctx: {
			...ctx,
			session: ctx.session,
			organizationId: ctx.organizationId,
			isAdmin: true,
		},
	});
});

// Super admin procedure - requires global super admin role
export const superAdminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
	// TODO: Implement proper super admin role verification
	return next({
		ctx: {
			...ctx,
			session: ctx.session,
			isSuperAdmin: true,
		},
	});
});

// Basic audit logging middleware
export const withAudit = (eventName: string, category: string) =>
	t.middleware(async ({ ctx, input, next }) => {
		const result = await next();

		// Basic audit logging to console for now
		console.log(`[AUDIT] ${eventName}: ${category}`, {
			userId: ctx.session?.user?.id,
			input: JSON.stringify(input),
		});

		return result;
	});
