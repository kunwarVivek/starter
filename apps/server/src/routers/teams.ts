import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const createTeamSchema = z.object({
	name: z.string().min(1, "Name is required").max(100, "Name must be less than 100 characters"),
	description: z.string().optional(),
	organizationId: z.string(),
	settings: z.record(z.any()).optional(),
});

const updateTeamSchema = z.object({
	id: z.string(),
	name: z.string().min(1).max(100).optional(),
	description: z.string().optional(),
	settings: z.record(z.any()).optional(),
	isActive: z.boolean().optional(),
});

const teamFiltersSchema = z.object({
	organizationId: z.string(),
	status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
	search: z.string().optional(),
	limit: z.number().min(1).max(100).default(20),
	offset: z.number().min(0).default(0),
});

const addTeamMemberSchema = z.object({
	teamId: z.string(),
	userId: z.string(),
	roleId: z.string(),
});

const removeTeamMemberSchema = z.object({
	teamId: z.string(),
	userId: z.string(),
});

const bulkTeamMemberSchema = z.object({
	teamId: z.string(),
	userIds: z.array(z.string()),
	roleId: z.string(),
});

export const teamsRouter = router({
	// Get all teams for an organization
	getAll: protectedProcedure
		.input(teamFiltersSchema)
		.use(withAudit("teams.getAll", "TEAM_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId, status, search, limit, offset } = input;

			const where: any = {
				organizationId,
				...(status && { isActive: status === "ACTIVE" }),
				...(search && {
					OR: [
						{ name: { contains: search, mode: "insensitive" as const } },
						{ description: { contains: search, mode: "insensitive" as const } },
					],
				}),
			};

			const [teams, total] = await Promise.all([
				prisma.team.findMany({
					where,
					include: {
						_count: {
							select: {
								members: true,
								invitations: true,
							},
						},
						invitations: {
							where: { status: "PENDING" },
							select: { id: true },
						},
					},
					take: limit,
					skip: offset,
					orderBy: { createdAt: "desc" },
				}),
				prisma.team.count({ where }),
			]);

			return {
				teams,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get team by ID
	getById: protectedProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("teams.getById", "TEAM_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const team = await prisma.team.findUnique({
				where: { id: input.id },
				include: {
					_count: {
						select: {
							members: true,
							invitations: true,
						},
					},
					members: {
						include: {
							user: {
								select: {
									id: true,
									name: true,
									email: true,
									image: true,
									lastActiveAt: true,
								},
							},
							role: {
								select: {
									id: true,
									name: true,
									description: true,
									scope: true,
								},
							},
						},
					},
					invitations: {
						include: {
							role: {
								select: {
									id: true,
									name: true,
									description: true,
								},
							},
							inviter: {
								select: {
									id: true,
									name: true,
									email: true,
								},
							},
						},
					},
				},
			});

			if (!team) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team not found",
				});
			}

			return team;
		}),

	// Create team
	create: adminProcedure
		.input(createTeamSchema)
		.use(withAudit("teams.create", "TEAM_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { name, description, organizationId, settings } = input;

			// Check if organization exists and user has access
			const organization = await prisma.organization.findUnique({
				where: { id: organizationId },
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Check organization team limits
			const currentTeamCount = await prisma.team.count({
				where: { organizationId, isActive: true },
			});

			if (currentTeamCount >= organization.maxTeams) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: `Organization has reached maximum team limit (${organization.maxTeams})`,
				});
			}

			// Create team
			const team = await prisma.team.create({
				data: {
					name,
					description,
					organizationId,
					settings,
					isActive: true,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team.created",
				category: "TEAM_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Team",
				resourceId: team.id,
				action: "CREATE",
				description: `Team ${team.name} created`,
				details: { organizationId, name: team.name },
			});

			return team;
		}),

	// Update team
	update: adminProcedure
		.input(updateTeamSchema)
		.use(withAudit("teams.update", "TEAM_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id, name, description, settings, isActive } = input;

			// Check if team exists
			const existingTeam = await prisma.team.findUnique({
				where: { id },
			});

			if (!existingTeam) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team not found",
				});
			}

			// Update team
			const updatedTeam = await prisma.team.update({
				where: { id },
				data: {
					...(name && { name }),
					...(description && { description }),
					...(settings && { settings }),
					...(isActive !== undefined && { isActive }),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team.updated",
				category: "TEAM_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Team",
				resourceId: updatedTeam.id,
				action: "UPDATE",
				description: `Team ${updatedTeam.name} updated`,
				details: { changes: { name, description, isActive } },
			});

			return updatedTeam;
		}),

	// Delete team (soft delete)
	delete: adminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("teams.delete", "TEAM_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Check if team exists
			const team = await prisma.team.findUnique({
				where: { id },
			});

			if (!team) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team not found",
				});
			}

			// Soft delete team
			const deletedTeam = await prisma.team.update({
				where: { id },
				data: {
					isActive: false,
					deletedAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team.deleted",
				category: "TEAM_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Team",
				resourceId: deletedTeam.id,
				action: "DELETE",
				description: `Team ${deletedTeam.name} deleted`,
			});

			return deletedTeam;
		}),

	// Add team member
	addMember: adminProcedure
		.input(addTeamMemberSchema)
		.use(withAudit("teams.addMember", "TEAM_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { teamId, userId, roleId } = input;

			// Check if team exists
			const team = await prisma.team.findUnique({
				where: { id: teamId },
			});

			if (!team) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team not found",
				});
			}

			// Check if user exists
			const user = await prisma.user.findUnique({
				where: { id: userId },
			});

			if (!user) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "User not found",
				});
			}

			// Check if role exists and is appropriate for team scope
			const role = await prisma.role.findUnique({
				where: { id: roleId },
			});

			if (!role) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Role not found",
				});
			}

			// Check if user is already a member
			const existingMembership = await prisma.userRole.findUnique({
				where: {
					userId_roleId_teamId_organizationId: {
						userId,
						roleId,
						teamId,
						organizationId: team.organizationId,
					},
				},
			});

			if (existingMembership) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "User is already a member of this team with this role",
				});
			}

			// Add user to team
			const userRole = await prisma.userRole.create({
				data: {
					userId,
					roleId,
					teamId,
					organizationId: team.organizationId,
					assignedBy: ctx.session.user.id,
					assignedAt: new Date(),
					isActive: true,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team.member_added",
				category: "TEAM_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Team",
				resourceId: teamId,
				action: "UPDATE",
				description: `User ${user.name} added to team ${team.name}`,
				details: { userId, roleId, teamId },
			});

			return userRole;
		}),

	// Remove team member
	removeMember: adminProcedure
		.input(removeTeamMemberSchema)
		.use(withAudit("teams.removeMember", "TEAM_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { teamId, userId } = input;

			// Check if team exists
			const team = await prisma.team.findUnique({
				where: { id: teamId },
			});

			if (!team) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team not found",
				});
			}

			// Find and remove user role
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId,
					teamId,
					organizationId: team.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "User is not a member of this team",
				});
			}

			// Deactivate the user role
			const updatedUserRole = await prisma.userRole.update({
				where: { id: userRole.id },
				data: {
					isActive: false,
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team.member_removed",
				category: "TEAM_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Team",
				resourceId: teamId,
				action: "UPDATE",
				description: `User removed from team ${team.name}`,
				details: { userId, teamId },
			});

			return updatedUserRole;
		}),

	// Bulk add team members
	bulkAddMembers: adminProcedure
		.input(bulkTeamMemberSchema)
		.use(withAudit("teams.bulkAddMembers", "TEAM_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { teamId, userIds, roleId } = input;

			// Check if team exists
			const team = await prisma.team.findUnique({
				where: { id: teamId },
			});

			if (!team) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team not found",
				});
			}

			// Check if role exists
			const role = await prisma.role.findUnique({
				where: { id: roleId },
			});

			if (!role) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Role not found",
				});
			}

			// Get existing members to avoid duplicates
			const existingMembers = await prisma.userRole.findMany({
				where: {
					teamId,
					organizationId: team.organizationId,
					isActive: true,
				},
				select: { userId: true },
			});

			const existingMemberIds = existingMembers.map(m => m.userId);
			const newUserIds = userIds.filter(id => !existingMemberIds.includes(id));

			if (newUserIds.length === 0) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "All users are already members of this team",
				});
			}

			// Create user roles for new members
			const userRoles = await Promise.all(
				newUserIds.map(userId =>
					prisma.userRole.create({
						data: {
							userId,
							roleId,
							teamId,
							organizationId: team.organizationId,
							assignedBy: ctx.session.user.id,
							assignedAt: new Date(),
							isActive: true,
							createdAt: new Date(),
							updatedAt: new Date(),
						},
					})
				)
			);

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team.members_bulk_added",
				category: "TEAM_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Team",
				resourceId: teamId,
				action: "UPDATE",
				description: `${userRoles.length} users added to team ${team.name}`,
				details: { userIds: newUserIds, roleId, teamId },
			});

			return {
				success: true,
				addedCount: userRoles.length,
				skippedCount: userIds.length - newUserIds.length,
			};
		}),

	// Get team statistics
	getStats: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("teams.getStats", "TEAM_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId } = input;

			const [
				totalTeams,
				activeTeams,
				inactiveTeams,
				totalMembers,
				pendingInvitations,
			] = await Promise.all([
				prisma.team.count({ where: { organizationId } }),
				prisma.team.count({ where: { organizationId, isActive: true } }),
				prisma.team.count({ where: { organizationId, isActive: false } }),
				prisma.userRole.count({
					where: {
						organizationId,
						isActive: true,
						teamId: { not: null },
					},
				}),
				prisma.invitation.count({
					where: {
						organizationId,
						status: "PENDING",
						teamId: { not: null },
					},
				}),
			]);

			return {
				totalTeams,
				activeTeams,
				inactiveTeams,
				totalMembers,
				pendingInvitations,
				activePercentage: totalTeams > 0 ? (activeTeams / totalTeams) * 100 : 0,
			};
		}),

	// Search teams
	search: protectedProcedure
		.input(z.object({
			organizationId: z.string(),
			query: z.string().min(1),
			limit: z.number().min(1).max(50).default(10),
		}))
		.use(withAudit("teams.search", "TEAM_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId, query, limit } = input;

			const teams = await prisma.team.findMany({
				where: {
					organizationId,
					isActive: true,
					OR: [
						{ name: { contains: query, mode: "insensitive" as const } },
						{ description: { contains: query, mode: "insensitive" as const } },
					],
				},
				include: {
					_count: {
						select: {
							members: true,
						},
					},
				},
				take: limit,
				orderBy: [
					{ name: "asc" },
				],
			});

			return teams;
		}),
});

export type TeamsRouter = typeof teamsRouter;