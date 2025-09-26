import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Enhanced input validation schemas
const bulkUserSchema = z.object({
	userIds: z.array(z.string()),
	action: z.enum(["suspend", "activate", "delete", "bulk_update"]),
	updates: z.object({
		name: z.string().optional(),
		email: z.string().email().optional(),
		image: z.string().url().optional(),
		status: z.enum(["ACTIVE", "SUSPENDED", "DELETED", "PENDING_VERIFICATION"]).optional(),
	}).optional(),
});

const importUsersSchema = z.object({
	users: z.array(z.object({
		name: z.string(),
		email: z.string().email(),
		image: z.string().url().optional(),
	})),
	organizationId: z.string().optional(),
});

const exportUsersSchema = z.object({
	format: z.enum(["csv", "json", "xlsx"]).default("csv"),
	filters: z.object({
		organizationId: z.string().optional(),
		status: z.enum(["ACTIVE", "SUSPENDED", "DELETED", "PENDING_VERIFICATION"]).optional(),
		search: z.string().optional(),
		limit: z.number().min(1).max(100).default(20),
		offset: z.number().min(0).default(0),
	}).optional(),
});

const userFiltersSchema = z.object({
	organizationId: z.string().optional(),
	status: z.enum(["ACTIVE", "SUSPENDED", "DELETED", "PENDING_VERIFICATION"]).optional(),
	search: z.string().optional(),
	limit: z.number().min(1).max(100).default(20),
	offset: z.number().min(0).default(0),
});

export const usersEnhancedRouter = router({
	// Enhanced bulk operations
	bulkAction: adminProcedure
		.input(bulkUserSchema)
		.use(withAudit("users.bulkAction", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { userIds, action, updates } = input;

			let updateData: any = {};
			let auditAction = "";
			let auditDescription = "";

			switch (action) {
				case "suspend":
					updateData = {
						status: "SUSPENDED",
						suspendedAt: new Date(),
					};
					auditAction = "SUSPEND";
					auditDescription = `Users suspended: ${userIds.length}`;
					break;
				case "activate":
					updateData = {
						status: "ACTIVE",
						suspendedAt: null,
					};
					auditAction = "ACTIVATE";
					auditDescription = `Users activated: ${userIds.length}`;
					break;
				case "delete":
					// Soft delete users
					updateData = {
						status: "DELETED",
						deletedAt: new Date(),
					};
					auditAction = "DELETE";
					auditDescription = `Users deleted: ${userIds.length}`;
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
					auditDescription = `Users updated: ${userIds.length}`;
					break;
			}

			// Update all users
			const result = await prisma.user.updateMany({
				where: {
					id: { in: userIds },
				},
				data: updateData,
			});

			// Audit log for each user
			for (const userId of userIds) {
				await auditLog({
					prisma: ctx.prisma,
					eventName: `users.${action}`,
					category: "USER_MANAGEMENT",
					actorId: ctx.session.user.id,
					resourceType: "User",
					resourceId: userId,
					action: auditAction,
					description: `User ${action}d`,
					details: { userId, action, updates },
				});
			}

			return {
				success: true,
				updatedCount: result.count,
				message: `${result.count} users ${action}d successfully`,
			};
		}),

	// Import users from CSV/JSON
	importUsers: adminProcedure
		.input(importUsersSchema)
		.use(withAudit("users.importUsers", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { users, organizationId } = input;

			const createdUsers = [];
			const errors = [];

			for (const userData of users) {
				try {
					// Check if user already exists
					const existingUser = await prisma.user.findUnique({
						where: { email: userData.email },
					});

					if (existingUser) {
						errors.push(`User with email ${userData.email} already exists`);
						continue;
					}

					// Create user
					const user = await prisma.user.create({
						data: {
							name: userData.name,
							email: userData.email,
							image: userData.image,
							emailVerified: false,
							status: "ACTIVE",
						},
					});

					createdUsers.push(user);

					// Audit log
					await auditLog({
						prisma: ctx.prisma,
						eventName: "user.created",
						category: "USER_MANAGEMENT",
						actorId: ctx.session.user.id,
						resourceType: "User",
						resourceId: user.id,
						action: "CREATE",
						description: `User ${user.name} imported`,
						details: { email: user.email },
					});
				} catch (error) {
					errors.push(`Failed to create user ${userData.email}: ${error}`);
				}
			}

			return {
				success: true,
				createdCount: createdUsers.length,
				errorCount: errors.length,
				errors,
				message: `Imported ${createdUsers.length} users successfully`,
			};
		}),

	// Export users with filters
	exportUsers: adminProcedure
		.input(exportUsersSchema)
		.use(withAudit("users.exportUsers", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { format, filters } = input;

			const where: any = {
				...(filters?.search && {
					OR: [
						{ name: { contains: filters.search, mode: "insensitive" as const } },
						{ email: { contains: filters.search, mode: "insensitive" as const } },
					],
				}),
				...(filters?.status && { status: filters.status }),
			};

			const users = await prisma.user.findMany({
				where,
				orderBy: { createdAt: "desc" },
			});

			// Convert to export format
			const exportData = users.map(user => ({
				id: user.id,
				name: user.name,
				email: user.email,
				image: user.image || "",
				status: user.status,
				createdAt: user.createdAt.toISOString(),
				lastLoginAt: user.lastLoginAt?.toISOString() || "",
				lastActiveAt: user.lastActiveAt?.toISOString() || "",
			}));

			// In a real implementation, you would generate the actual file
			// For now, return the data
			return {
				success: true,
				format,
				count: users.length,
				data: exportData,
				downloadUrl: `/api/export/users?format=${format}&data=${encodeURIComponent(JSON.stringify(exportData))}`,
			};
		}),

	// Get users with advanced filtering
	getAll: superAdminProcedure
		.input(userFiltersSchema)
		.use(withAudit("users.getAll", "USER_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId, status, search, limit, offset } = input;

			const where: any = {
				...(search && {
					OR: [
						{ name: { contains: search, mode: "insensitive" as const } },
						{ email: { contains: search, mode: "insensitive" as const } },
					],
				}),
				...(status && { status }),
			};

			const [users, total] = await Promise.all([
				prisma.user.findMany({
					where,
					take: limit,
					skip: offset,
					orderBy: { createdAt: "desc" },
					include: {
						_count: {
							select: {
								sessions: true,
								accounts: true,
							},
						},
					},
				}),
				prisma.user.count({ where }),
			]);

			return {
				users,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get enhanced user statistics
	getStats: superAdminProcedure
		.use(withAudit("users.getStats", "USER_MANAGEMENT"))
		.query(async ({ ctx }) => {
			const [
				totalUsers,
				activeUsers,
				suspendedUsers,
				deletedUsers,
				pendingUsers,
				usersWithLastLogin,
			] = await Promise.all([
				prisma.user.count(),
				prisma.user.count({ where: { status: "ACTIVE" } }),
				prisma.user.count({ where: { status: "SUSPENDED" } }),
				prisma.user.count({ where: { status: "DELETED" } }),
				prisma.user.count({ where: { status: "PENDING_VERIFICATION" } }),
				prisma.user.count({
					where: {
						lastLoginAt: {
							gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Last 30 days
						},
					},
				}),
			]);

			return {
				totalUsers,
				activeUsers,
				suspendedUsers,
				deletedUsers,
				pendingUsers,
				activePercentage: totalUsers > 0 ? (activeUsers / totalUsers) * 100 : 0,
				activeLast30Days: usersWithLastLogin,
				averageSessionsPerUser: 0, // Would need session data
			};
		}),
});

export type UsersEnhancedRouter = typeof usersEnhancedRouter;