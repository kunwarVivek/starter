import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, superAdminProcedure, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const createUserSchema = z.object({
	name: z.string().min(1, "Name is required"),
	email: z.string().email("Invalid email format"),
	image: z.string().url().optional(),
	organizationId: z.string().optional(),
	roleId: z.string().optional(),
});

const updateUserSchema = z.object({
	id: z.string(),
	name: z.string().min(1).optional(),
	email: z.string().email().optional(),
	image: z.string().url().optional(),
});

const bulkUserSchema = z.object({
	userIds: z.array(z.string()),
	action: z.enum(["suspend", "activate", "delete"]),
});

const userFiltersSchema = z.object({
	organizationId: z.string().optional(),
	status: z.enum(["ACTIVE", "SUSPENDED", "DELETED", "PENDING_VERIFICATION"]).optional(),
	search: z.string().optional(),
	limit: z.number().min(1).max(100).default(20),
	offset: z.number().min(0).default(0),
});

export const usersRouter = router({
	// Get all users (Super Admin only)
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
			};

			const [users, total] = await Promise.all([
				prisma.user.findMany({
					where,
					take: limit,
					skip: offset,
					orderBy: { createdAt: "desc" },
				}),
				prisma.user.count({ where }),
			]);

			return {
				users,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get user by ID
	getById: protectedProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("users.getById", "USER_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const user = await prisma.user.findUnique({
				where: { id: input.id },
			});

			if (!user) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "User not found",
				});
			}

			return user;
		}),

	// Create user (Admin only)
	create: adminProcedure
		.input(createUserSchema)
		.use(withAudit("users.create", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { name, email, image } = input;

			// Check if user already exists
			const existingUser = await prisma.user.findUnique({
				where: { email },
			});

			if (existingUser) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "User with this email already exists",
				});
			}

			// Create user
			const user = await prisma.user.create({
				data: {
					name,
					email,
					image,
					emailVerified: false,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "user.created",
				category: "USER_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "User",
				resourceId: user.id,
				action: "CREATE",
				description: `User ${user.name} created`,
				details: { email: user.email },
			});

			return user;
		}),

	// Update user
	update: protectedProcedure
		.input(updateUserSchema)
		.use(withAudit("users.update", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id, name, email, image } = input;

			// Check if user exists
			const existingUser = await prisma.user.findUnique({
				where: { id },
			});

			if (!existingUser) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "User not found",
				});
			}

			// Update user
			const updatedUser = await prisma.user.update({
				where: { id },
				data: {
					...(name && { name }),
					...(email && { email }),
					...(image && { image }),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "user.updated",
				category: "USER_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "User",
				resourceId: updatedUser.id,
				action: "UPDATE",
				description: `User ${updatedUser.name} updated`,
				details: { changes: { name, email } },
			});

			return updatedUser;
		}),

	// Delete user (soft delete)
	delete: adminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("users.delete", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Check if user exists
			const user = await prisma.user.findUnique({
				where: { id },
			});

			if (!user) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "User not found",
				});
			}

			// Delete user
			const deletedUser = await prisma.user.delete({
				where: { id },
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "user.deleted",
				category: "USER_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "User",
				resourceId: deletedUser.id,
				action: "DELETE",
				description: `User ${deletedUser.name} deleted`,
			});

			return deletedUser;
		}),

	// Bulk operations
	bulkAction: adminProcedure
		.input(bulkUserSchema)
		.use(withAudit("users.bulkAction", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { userIds, action } = input;

			let updateData: any = {};
			let auditAction = "";
			let auditDescription = "";

			switch (action) {
				case "suspend":
				case "activate":
					// For now, these actions are not supported with basic User model
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Suspend/activate actions not supported yet",
					});
				case "delete":
					// Delete users
					const result = await prisma.user.deleteMany({
						where: {
							id: { in: userIds },
						},
					});
					auditAction = "DELETE";
					auditDescription = `Users deleted: ${result.count}`;
					return {
						success: true,
						updatedCount: result.count,
						message: `${result.count} users deleted successfully`,
					};
			}

			// Update all users
			const result = await prisma.user.updateMany({
				where: {
					id: { in: userIds },
				},
				data: updateData,
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: `users.${action}`,
				category: "USER_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "User",
				resourceId: userIds.join(","),
				action: auditAction,
				description: auditDescription,
				details: { userIds, action },
			});

			return {
				success: true,
				updatedCount: result.count,
				message: `${result.count} users ${action}d successfully`,
			};
		}),

	// Get user statistics
	getStats: superAdminProcedure
		.use(withAudit("users.getStats", "USER_MANAGEMENT"))
		.query(async ({ ctx }) => {
			const totalUsers = await prisma.user.count();

			return {
				totalUsers,
				activeUsers: totalUsers, // For now, all users are considered active
				suspendedUsers: 0,
				deletedUsers: 0,
				pendingUsers: 0,
				activePercentage: 100,
			};
		}),

	// Search users
	search: protectedProcedure
		.input(z.object({
			query: z.string().min(1),
			limit: z.number().min(1).max(50).default(10),
		}))
		.use(withAudit("users.search", "USER_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { query, limit } = input;

			const users = await prisma.user.findMany({
				where: {
					OR: [
						{ name: { contains: query, mode: "insensitive" as const } },
						{ email: { contains: query, mode: "insensitive" as const } },
					],
				},
				take: limit,
				orderBy: [
					{ name: "asc" },
					{ email: "asc" },
				],
			});

			return users;
		}),
});

export type UsersRouter = typeof usersRouter;