import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const createTeamTemplateSchema = z.object({
	organizationId: z.string(),
	name: z.string().min(1, "Name is required").max(100, "Name must be less than 100 characters"),
	description: z.string().optional(),
	category: z.enum(["DEPARTMENT", "PROJECT", "ROLE_BASED", "CUSTOM"]).default("DEPARTMENT"),
	config: z.record(z.any()), // Contains roles, permissions, settings, etc.
	isPublic: z.boolean().default(false),
	metadata: z.record(z.any()).optional(),
});

const updateTeamTemplateSchema = z.object({
	id: z.string(),
	name: z.string().min(1).max(100).optional(),
	description: z.string().optional(),
	category: z.enum(["DEPARTMENT", "PROJECT", "ROLE_BASED", "CUSTOM"]).optional(),
	config: z.record(z.any()).optional(),
	isPublic: z.boolean().optional(),
	isActive: z.boolean().optional(),
	metadata: z.record(z.any()).optional(),
});

const createTeamFromTemplateSchema = z.object({
	templateId: z.string(),
	organizationId: z.string(),
	name: z.string().min(1, "Name is required").max(100, "Name must be less than 100 characters"),
	description: z.string().optional(),
	settings: z.record(z.any()).optional(),
});

export const teamTemplatesRouter = router({
	// Get all team templates for an organization
	getAll: protectedProcedure
		.input(z.object({
			organizationId: z.string(),
			category: z.enum(["DEPARTMENT", "PROJECT", "ROLE_BASED", "CUSTOM"]).optional(),
			isPublic: z.boolean().optional(),
			limit: z.number().min(1).max(100).default(20),
			offset: z.number().min(0).default(0),
		}))
		.use(withAudit("teamTemplates.getAll", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId, category, isPublic, limit, offset } = input;

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization's team templates",
				});
			}

			const where: any = {
				organizationId,
				isActive: true,
				...(category && { category }),
				...(isPublic !== undefined && { isPublic }),
			};

			const [templates, total] = await Promise.all([
				prisma.teamTemplate.findMany({
					where,
					include: {
						createdByUser: {
							select: {
								id: true,
								name: true,
								email: true,
							},
						},
						_count: {
							select: {
								teams: true,
							},
						},
					},
					take: limit,
					skip: offset,
					orderBy: { createdAt: "desc" },
				}),
				prisma.teamTemplate.count({ where }),
			]);

			return {
				templates,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get team template by ID
	getById: protectedProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("teamTemplates.getById", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { id } = input;

			const template = await prisma.teamTemplate.findUnique({
				where: { id },
				include: {
					organization: {
						select: {
							id: true,
							name: true,
							slug: true,
						},
					},
					createdByUser: {
						select: {
							id: true,
							name: true,
							email: true,
						},
					},
					_count: {
						select: {
							teams: true,
						},
					},
				},
			});

			if (!template) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team template not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: template.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this team template",
				});
			}

			return { template };
		}),

	// Create team template
	create: adminProcedure
		.input(createTeamTemplateSchema)
		.use(withAudit("teamTemplates.create", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const {
				organizationId,
				name,
				description,
				category,
				config,
				isPublic,
				metadata,
			} = input;

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization",
				});
			}

			// Check if template name already exists in organization
			const existingTemplate = await prisma.teamTemplate.findFirst({
				where: {
					organizationId,
					name,
					isActive: true,
				},
			});

			if (existingTemplate) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Team template with this name already exists",
				});
			}

			// Create team template
			const template = await prisma.teamTemplate.create({
				data: {
					organizationId,
					name,
					description,
					category,
					config,
					isPublic,
					metadata,
					isActive: true,
					createdBy: ctx.user.id,
					createdAt: new Date(),
					updatedAt: new Date(),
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
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team_template.created",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "TeamTemplate",
				resourceId: template.id,
				action: "CREATE",
				description: `Team template ${template.name} created`,
				details: { category, organizationId },
			});

			return { template };
		}),

	// Update team template
	update: adminProcedure
		.input(updateTeamTemplateSchema)
		.use(withAudit("teamTemplates.update", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const {
				id,
				name,
				description,
				category,
				config,
				isPublic,
				isActive,
				metadata,
			} = input;

			// Get existing template
			const existingTemplate = await prisma.teamTemplate.findUnique({
				where: { id },
			});

			if (!existingTemplate) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team template not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: existingTemplate.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this team template",
				});
			}

			// Check for name conflicts if name is being updated
			if (name && name !== existingTemplate.name) {
				const conflictingTemplate = await prisma.teamTemplate.findFirst({
					where: {
						organizationId: existingTemplate.organizationId,
						name,
						isActive: true,
					},
				});

				if (conflictingTemplate) {
					throw new TRPCError({
						code: "CONFLICT",
						message: "Team template with this name already exists",
					});
				}
			}

			// Update template
			const updatedTemplate = await prisma.teamTemplate.update({
				where: { id },
				data: {
					...(name && { name }),
					...(description !== undefined && { description }),
					...(category && { category }),
					...(config && { config }),
					...(isPublic !== undefined && { isPublic }),
					...(isActive !== undefined && { isActive }),
					...(metadata && { metadata }),
					updatedAt: new Date(),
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
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team_template.updated",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "TeamTemplate",
				resourceId: updatedTemplate.id,
				action: "UPDATE",
				description: `Team template ${updatedTemplate.name} updated`,
				details: { changes: { name, category, isActive } },
			});

			return { template: updatedTemplate };
		}),

	// Delete team template
	delete: adminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("teamTemplates.delete", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Get existing template
			const existingTemplate = await prisma.teamTemplate.findUnique({
				where: { id },
			});

			if (!existingTemplate) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team template not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: existingTemplate.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this team template",
				});
			}

			// Check if template is being used by teams
			const teamsUsingTemplate = await prisma.team.count({
				where: { teamTemplateId: id },
			});

			if (teamsUsingTemplate > 0) {
				throw new TRPCError({
					code: "CONFLICT",
					message: `Cannot delete template that is being used by ${teamsUsingTemplate} teams`,
				});
			}

			// Soft delete template
			await prisma.teamTemplate.update({
				where: { id },
				data: {
					isActive: false,
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team_template.deleted",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "TeamTemplate",
				resourceId: id,
				action: "DELETE",
				description: `Team template ${existingTemplate.name} deleted`,
			});

			return { success: true };
		}),

	// Create team from template
	createTeamFromTemplate: adminProcedure
		.input(createTeamFromTemplateSchema)
		.use(withAudit("teamTemplates.createTeamFromTemplate", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { templateId, organizationId, name, description, settings } = input;

			// Get template
			const template = await prisma.teamTemplate.findUnique({
				where: { id: templateId },
				include: {
					organization: {
						select: {
							id: true,
							name: true,
							maxTeams: true,
						},
					},
				},
			});

			if (!template) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Team template not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization",
				});
			}

			// Check organization team limits
			const currentTeamCount = await prisma.team.count({
				where: { organizationId, isActive: true },
			});

			if (currentTeamCount >= template.organization.maxTeams) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: `Organization has reached maximum team limit (${template.organization.maxTeams})`,
				});
			}

			// Create team from template
			const team = await prisma.team.create({
				data: {
					name,
					description,
					organizationId,
					settings: {
						...template.config,
						...settings,
					},
					isActive: true,
					teamTemplateId: templateId,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Update template usage count
			await prisma.teamTemplate.update({
				where: { id: templateId },
				data: {
					usageCount: { increment: 1 },
					updatedAt: new Date(),
				},
			});

			// Create team members based on template configuration
			if (template.config.members && Array.isArray(template.config.members)) {
				for (const memberConfig of template.config.members) {
					await prisma.userRole.create({
						data: {
							userId: memberConfig.userId,
							roleId: memberConfig.roleId,
							teamId: team.id,
							organizationId,
							assignedBy: ctx.user.id,
							assignedAt: new Date(),
							isActive: true,
							createdAt: new Date(),
							updatedAt: new Date(),
						},
					});
				}
			}

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "team.created_from_template",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Team",
				resourceId: team.id,
				action: "CREATE",
				description: `Team ${team.name} created from template ${template.name}`,
				details: { templateId, organizationId },
			});

			return { team };
		}),

	// Get template usage statistics
	getUsageStats: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("teamTemplates.getUsageStats", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId } = input;

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this organization's template statistics",
				});
			}

			const [
				totalTemplates,
				activeTemplates,
				totalUsage,
				usageByCategory,
			] = await Promise.all([
				prisma.teamTemplate.count({
					where: { organizationId, isActive: true },
				}),
				prisma.teamTemplate.count({
					where: { organizationId, isActive: true, usageCount: { gt: 0 } },
				}),
				prisma.teamTemplate.aggregate({
					where: { organizationId, isActive: true },
					_sum: { usageCount: true },
				}),
				prisma.teamTemplate.groupBy({
					where: { organizationId, isActive: true },
					by: ["category"],
					_sum: { usageCount: true },
					_count: true,
				}),
			]);

			return {
				totalTemplates,
				activeTemplates,
				totalUsage: usageByCategory.reduce((sum, cat) => sum + (cat._sum.usageCount || 0), 0),
				usageByCategory: usageByCategory.map(cat => ({
					category: cat.category,
					count: cat._count,
					usage: cat._sum.usageCount || 0,
				})),
			};
		}),
});

export type TeamTemplatesRouter = typeof teamTemplatesRouter;