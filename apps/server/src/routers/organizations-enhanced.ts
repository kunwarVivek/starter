import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Enhanced input validation schemas
const bulkOrganizationSchema = z.object({
	organizationIds: z.array(z.string()),
	action: z.enum(["suspend", "activate", "delete", "bulk_update", "change_tier"]),
	updates: z.object({
		subscriptionTier: z.enum(["free", "pro", "enterprise"]).optional(),
		maxUsers: z.number().min(1).optional(),
		maxTeams: z.number().min(1).optional(),
		settings: z.record(z.any()).optional(),
	}).optional(),
});

const importOrganizationsSchema = z.object({
	organizations: z.array(z.object({
		name: z.string(),
		slug: z.string().regex(/^[a-z0-9-]+$/),
		description: z.string().optional(),
		domain: z.string().url().optional(),
		subscriptionTier: z.enum(["free", "pro", "enterprise"]).default("free"),
		maxUsers: z.number().min(1).default(5),
		maxTeams: z.number().min(1).default(1),
	})),
});

const exportOrganizationsSchema = z.object({
	format: z.enum(["csv", "json", "xlsx"]).default("csv"),
	filters: z.object({
		status: z.enum(["ACTIVE", "SUSPENDED", "DELETED"]).optional(),
		subscriptionTier: z.enum(["free", "pro", "enterprise"]).optional(),
		search: z.string().optional(),
		limit: z.number().min(1).max(100).default(20),
		offset: z.number().min(0).default(0),
	}).optional(),
});

export const organizationsEnhancedRouter = router({
	// Enhanced bulk operations
	bulkAction: adminProcedure
		.input(bulkOrganizationSchema)
		.use(withAudit("organizations.bulkAction", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { organizationIds, action, updates } = input;

			let updateData: any = {};
			let auditAction = "";
			let auditDescription = "";

			switch (action) {
				case "suspend":
					updateData = {
						status: "SUSPENDED",
						isActive: false,
						suspendedAt: new Date(),
					};
					auditAction = "SUSPEND";
					auditDescription = `Organizations suspended: ${organizationIds.length}`;
					break;
				case "activate":
					updateData = {
						status: "ACTIVE",
						isActive: true,
						suspendedAt: null,
					};
					auditAction = "ACTIVATE";
					auditDescription = `Organizations activated: ${organizationIds.length}`;
					break;
				case "delete":
					updateData = {
						status: "DELETED",
						isActive: false,
						deletedAt: new Date(),
					};
					auditAction = "DELETE";
					auditDescription = `Organizations deleted: ${organizationIds.length}`;
					break;
				case "change_tier":
					if (!updates?.subscriptionTier) {
						throw new TRPCError({
							code: "BAD_REQUEST",
							message: "Subscription tier required for change_tier action",
						});
					}
					updateData = {
						subscriptionTier: updates.subscriptionTier,
						...updates,
						updatedAt: new Date(),
					};
					auditAction = "UPDATE";
					auditDescription = `Organizations tier changed: ${organizationIds.length}`;
					break;
				case "bulk_update":
					if (!updates) {
						throw new TRPCError({
							code: "BAD_REQUEST",
							message: "Updates required for bulk_update action",
						});
					}
					updateData = {
						...updates,
						updatedAt: new Date(),
					};
					auditAction = "UPDATE";
					auditDescription = `Organizations updated: ${organizationIds.length}`;
					break;
			}

			// Update all organizations
			const result = await prisma.organization.updateMany({
				where: {
					id: { in: organizationIds },
				},
				data: updateData,
			});

			// Audit log for each organization
			for (const orgId of organizationIds) {
				await auditLog({
					prisma: ctx.prisma,
					eventName: `organizations.${action}`,
					category: "ORGANIZATION_MANAGEMENT",
					actorId: ctx.session.user.id,
					resourceType: "Organization",
					resourceId: orgId,
					action: auditAction,
					description: `Organization ${action}d`,
					details: { orgId, action, updates },
				});
			}

			return {
				success: true,
				updatedCount: result.count,
				message: `${result.count} organizations ${action}d successfully`,
			};
		}),

	// Import organizations from CSV/JSON
	importOrganizations: adminProcedure
		.input(importOrganizationsSchema)
		.use(withAudit("organizations.importOrganizations", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { organizations } = input;

			const createdOrgs = [];
			const errors = [];

			for (const orgData of organizations) {
				try {
					// Check if organization already exists
					const existingOrg = await prisma.organization.findFirst({
						where: {
							OR: [
								{ slug: orgData.slug },
								{ domain: orgData.domain },
							],
						},
					});

					if (existingOrg) {
						errors.push(`Organization with slug ${orgData.slug} or domain ${orgData.domain} already exists`);
						continue;
					}

					// Create organization
					const organization = await prisma.organization.create({
						data: {
							name: orgData.name,
							slug: orgData.slug,
							description: orgData.description,
							domain: orgData.domain,
							subscriptionTier: orgData.subscriptionTier,
							maxUsers: orgData.maxUsers,
							maxTeams: orgData.maxTeams,
							status: "ACTIVE",
							isActive: true,
						},
					});

					createdOrgs.push(organization);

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
						description: `Organization ${organization.name} imported`,
						details: { slug: organization.slug, subscriptionTier: organization.subscriptionTier },
					});
				} catch (error) {
					errors.push(`Failed to create organization ${orgData.name}: ${error}`);
				}
			}

			return {
				success: true,
				createdCount: createdOrgs.length,
				errorCount: errors.length,
				errors,
				message: `Imported ${createdOrgs.length} organizations successfully`,
			};
		}),

	// Export organizations with filters
	exportOrganizations: adminProcedure
		.input(exportOrganizationsSchema)
		.use(withAudit("organizations.exportOrganizations", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { format, filters } = input;

			const where: any = {
				...(filters?.status && { status: filters.status }),
				...(filters?.subscriptionTier && { subscriptionTier: filters.subscriptionTier }),
				...(filters?.search && {
					OR: [
						{ name: { contains: filters.search, mode: "insensitive" as const } },
						{ slug: { contains: filters.search, mode: "insensitive" as const } },
						{ description: { contains: filters.search, mode: "insensitive" as const } },
					],
				}),
			};

			const organizations = await prisma.organization.findMany({
				where,
				include: {
					_count: {
						select: {
							users: true,
							teams: true,
						},
					},
				},
				orderBy: { createdAt: "desc" },
			});

			// Convert to export format
			const exportData = organizations.map(org => ({
				id: org.id,
				name: org.name,
				slug: org.slug,
				description: org.description || "",
				domain: org.domain || "",
				subscriptionTier: org.subscriptionTier,
				maxUsers: org.maxUsers,
				maxTeams: org.maxTeams,
				status: org.status,
				isActive: org.isActive,
				userCount: org._count.users,
				teamCount: org._count.teams,
				createdAt: org.createdAt.toISOString(),
				lastActiveAt: org.lastActiveAt?.toISOString() || "",
			}));

			return {
				success: true,
				format,
				count: organizations.length,
				data: exportData,
				downloadUrl: `/api/export/organizations?format=${format}&data=${encodeURIComponent(JSON.stringify(exportData))}`,
			};
		}),

	// Get enhanced organization statistics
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
				orgsWithUsers,
				orgsWithTeams,
			] = await Promise.all([
				prisma.organization.count(),
				prisma.organization.count({ where: { status: "ACTIVE", isActive: true } }),
				prisma.organization.count({ where: { status: "SUSPENDED" } }),
				prisma.organization.count({ where: { status: "DELETED" } }),
				prisma.organization.count({ where: { subscriptionTier: "free" } }),
				prisma.organization.count({ where: { subscriptionTier: "pro" } }),
				prisma.organization.count({ where: { subscriptionTier: "enterprise" } }),
				prisma.organization.count({ where: { users: { some: {} } } }),
				prisma.organization.count({ where: { teams: { some: {} } } }),
			]);

			// Get average metrics
			const orgsWithMetrics = await prisma.organization.findMany({
				select: {
					_count: {
						select: {
							users: true,
							teams: true,
						},
					},
				},
			});

			const totalUsers = orgsWithMetrics.reduce((sum, org) => sum + org._count.users, 0);
			const totalTeams = orgsWithMetrics.reduce((sum, org) => sum + org._count.teams, 0);
			const averageUsersPerOrg = orgsWithMetrics.length > 0 ? totalUsers / orgsWithMetrics.length : 0;
			const averageTeamsPerOrg = orgsWithMetrics.length > 0 ? totalTeams / orgsWithMetrics.length : 0;

			return {
				totalOrgs,
				activeOrgs,
				suspendedOrgs,
				deletedOrgs,
				freeOrgs,
				proOrgs,
				enterpriseOrgs,
				activePercentage: totalOrgs > 0 ? (activeOrgs / totalOrgs) * 100 : 0,
				orgsWithUsers,
				orgsWithTeams,
				averageUsersPerOrg,
				averageTeamsPerOrg,
				totalUsersAcrossOrgs: totalUsers,
				totalTeamsAcrossOrgs: totalTeams,
			};
		}),
});

export type OrganizationsEnhancedRouter = typeof organizationsEnhancedRouter;