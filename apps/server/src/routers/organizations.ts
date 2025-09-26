import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const createOrganizationSchema = z.object({
	name: z.string().min(1, "Name is required"),
	slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens"),
	description: z.string().optional(),
	domain: z.string().url().optional(),
	settings: z.record(z.any()).optional(),
	subscriptionTier: z.enum(["free", "pro", "enterprise"]).default("free"),
	maxUsers: z.number().min(1).default(5),
	maxTeams: z.number().min(1).default(1),
});

const updateOrganizationSchema = z.object({
	id: z.string(),
	name: z.string().min(1).optional(),
	slug: z.string().min(1).regex(/^[a-z0-9-]+$/).optional(),
	description: z.string().optional(),
	domain: z.string().url().optional(),
	settings: z.any().optional(),
	subscriptionTier: z.enum(["free", "pro", "enterprise"]).optional(),
	maxUsers: z.number().min(1).optional(),
	maxTeams: z.number().min(1).optional(),
	status: z.enum(["ACTIVE", "SUSPENDED", "DELETED"]).optional(),
	isActive: z.boolean().optional(),
});

const organizationFiltersSchema = z.object({
	status: z.enum(["ACTIVE", "SUSPENDED", "DELETED"]).optional(),
	subscriptionTier: z.enum(["free", "pro", "enterprise"]).optional(),
	search: z.string().optional(),
	limit: z.number().min(1).max(100).default(20),
	offset: z.number().min(0).default(0),
});

export const organizationsRouter = router({
	// Get all organizations (Super Admin only)
	getAll: superAdminProcedure
		.input(organizationFiltersSchema)
		.use(withAudit("organizations.getAll", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { status, subscriptionTier, search, limit, offset } = input;

			const where: any = {
				...(status && { status }),
				...(subscriptionTier && { subscriptionTier }),
				...(search && {
					OR: [
						{ name: { contains: search, mode: "insensitive" as const } },
						{ slug: { contains: search, mode: "insensitive" as const } },
						{ description: { contains: search, mode: "insensitive" as const } },
					],
				}),
			};

			const [organizations, total] = await Promise.all([
				prisma.organization.findMany({
					where,
					include: {
						_count: {
							select: {
								users: true,
								teams: true,
							},
						},
					},
					take: limit,
					skip: offset,
					orderBy: { createdAt: "desc" },
				}),
				prisma.organization.count({ where }),
			]);

			return {
				organizations,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get organization by ID
	getById: protectedProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("organizations.getById", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const organization = await prisma.organization.findUnique({
				where: { id: input.id },
				include: {
					_count: {
						select: {
							users: true,
							teams: true,
							roles: true,
							permissions: true,
						},
					},
					branding: true,
					themes: true,
				},
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			return organization;
		}),

	// Get organization by slug
	getBySlug: protectedProcedure
		.input(z.object({ slug: z.string() }))
		.use(withAudit("organizations.getBySlug", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const organization = await prisma.organization.findUnique({
				where: { slug: input.slug },
				include: {
					_count: {
						select: {
							users: true,
							teams: true,
							roles: true,
							permissions: true,
						},
					},
					branding: true,
					themes: true,
				},
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			return organization;
		}),

	// Create organization (Super Admin only)
	create: superAdminProcedure
		.input(createOrganizationSchema)
		.use(withAudit("organizations.create", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const {
				name,
				slug,
				description,
				domain,
				settings,
				subscriptionTier,
				maxUsers,
				maxTeams,
			} = input;

			// Check if slug already exists
			const existingOrg = await prisma.organization.findFirst({
				where: {
					OR: [
						{ slug },
						{ domain },
					],
				},
			});

			if (existingOrg) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Organization with this slug or domain already exists",
				});
			}

			// Create organization
			const organization = await prisma.organization.create({
				data: {
					name,
					slug,
					description,
					domain,
					settings,
					subscriptionTier,
					maxUsers,
					maxTeams,
					status: "ACTIVE",
					isActive: true,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Create default roles for the organization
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

			for (const roleData of defaultRoles) {
				await prisma.role.create({
					data: {
						...roleData,
						organizationId: organization.id,
						isSystem: true,
						isActive: true,
						createdAt: new Date(),
						updatedAt: new Date(),
					},
				});
			}

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization.created",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Organization",
				resourceId: organization.id,
				action: "CREATE",
				description: `Organization ${organization.name} created`,
				details: { slug: organization.slug, subscriptionTier },
			});

			return organization;
		}),

	// Update organization
	update: adminProcedure
		.input(updateOrganizationSchema)
		.use(withAudit("organizations.update", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const {
				id,
				name,
				slug,
				description,
				domain,
				settings,
				subscriptionTier,
				maxUsers,
				maxTeams,
				status,
				isActive,
			} = input;

			// Check if organization exists
			const existingOrg = await prisma.organization.findUnique({
				where: { id },
			});

			if (!existingOrg) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Check for slug/domain conflicts
			if (slug || domain) {
				const conflictOrg = await prisma.organization.findFirst({
					where: {
						...(slug && { slug }),
						...(domain && { domain }),
						id: { not: id },
					},
				});

				if (conflictOrg) {
					throw new TRPCError({
						code: "CONFLICT",
						message: "Organization with this slug or domain already exists",
					});
				}
			}

			// Update organization
			const updatedOrg = await prisma.organization.update({
				where: { id },
				data: {
					...(name && { name }),
					...(slug && { slug }),
					...(description && { description }),
					...(domain && { domain }),
					...(settings && { settings }),
					...(subscriptionTier && { subscriptionTier }),
					...(maxUsers && { maxUsers }),
					...(maxTeams && { maxTeams }),
					...(status && { status }),
					...(isActive !== undefined && { isActive }),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization.updated",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Organization",
				resourceId: updatedOrg.id,
				action: "UPDATE",
				description: `Organization ${updatedOrg.name} updated`,
				details: { changes: { name, slug, subscriptionTier, status } },
			});

			return updatedOrg;
		}),

	// Delete organization (Super Admin only)
	delete: superAdminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("organizations.delete", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Check if organization exists
			const organization = await prisma.organization.findUnique({
				where: { id },
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Soft delete organization
			const deletedOrg = await prisma.organization.update({
				where: { id },
				data: {
					status: "DELETED",
					isActive: false,
					deletedAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization.deleted",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Organization",
				resourceId: deletedOrg.id,
				action: "DELETE",
				description: `Organization ${deletedOrg.name} deleted`,
			});

			return deletedOrg;
		}),

	// Suspend organization (Super Admin only)
	suspend: superAdminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("organizations.suspend", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Check if organization exists
			const organization = await prisma.organization.findUnique({
				where: { id },
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Suspend organization
			const suspendedOrg = await prisma.organization.update({
				where: { id },
				data: {
					status: "SUSPENDED",
					isActive: false,
					suspendedAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization.suspended",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Organization",
				resourceId: suspendedOrg.id,
				action: "SUSPEND",
				description: `Organization ${suspendedOrg.name} suspended`,
			});

			return suspendedOrg;
		}),

	// Reactivate organization (Super Admin only)
	reactivate: superAdminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("organizations.reactivate", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Check if organization exists
			const organization = await prisma.organization.findUnique({
				where: { id },
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Reactivate organization
			const reactivatedOrg = await prisma.organization.update({
				where: { id },
				data: {
					status: "ACTIVE",
					isActive: true,
					suspendedAt: null,
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization.reactivated",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Organization",
				resourceId: reactivatedOrg.id,
				action: "REACTIVATE",
				description: `Organization ${reactivatedOrg.name} reactivated`,
			});

			return reactivatedOrg;
		}),

	// Get organization statistics
	getStats: superAdminProcedure
		.use(withAudit("organizations.getStats", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx }) => {
			const [
				totalOrgs,
				activeOrgs,
				suspendedOrgs,
				deletedOrgs,
				freeOrgs,
				proOrgs,
				enterpriseOrgs,
			] = await Promise.all([
				prisma.organization.count(),
				prisma.organization.count({ where: { status: "ACTIVE", isActive: true } }),
				prisma.organization.count({ where: { status: "SUSPENDED" } }),
				prisma.organization.count({ where: { status: "DELETED" } }),
				prisma.organization.count({ where: { subscriptionTier: "free" } }),
				prisma.organization.count({ where: { subscriptionTier: "pro" } }),
				prisma.organization.count({ where: { subscriptionTier: "enterprise" } }),
			]);

			return {
				totalOrgs,
				activeOrgs,
				suspendedOrgs,
				deletedOrgs,
				freeOrgs,
				proOrgs,
				enterpriseOrgs,
				activePercentage: totalOrgs > 0 ? (activeOrgs / totalOrgs) * 100 : 0,
			};
		}),

	// Search organizations
	search: protectedProcedure
		.input(z.object({
			query: z.string().min(1),
			limit: z.number().min(1).max(50).default(10),
		}))
		.use(withAudit("organizations.search", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { query, limit } = input;

			const organizations = await prisma.organization.findMany({
				where: {
					OR: [
						{ name: { contains: query, mode: "insensitive" as const } },
						{ slug: { contains: query, mode: "insensitive" as const } },
						{ description: { contains: query, mode: "insensitive" as const } },
					],
					status: "ACTIVE",
					isActive: true,
				},
				take: limit,
				orderBy: [
					{ name: "asc" },
					{ slug: "asc" },
				],
			});

			return organizations;
		}),
});

export type OrganizationsRouter = typeof organizationsRouter;