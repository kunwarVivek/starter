import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const createOrganizationSettingSchema = z.object({
	organizationId: z.string(),
	key: z.string().min(1, "Key is required"),
	value: z.any(),
	description: z.string().optional(),
	category: z.enum(["SECURITY", "COMPLIANCE", "FEATURES", "INTEGRATIONS", "WORKFLOWS", "CUSTOM"]),
	isPublic: z.boolean().default(false),
	isSystem: z.boolean().default(false),
});

const updateOrganizationSettingSchema = z.object({
	id: z.string(),
	value: z.any().optional(),
	description: z.string().optional(),
	isPublic: z.boolean().optional(),
	isActive: z.boolean().optional(),
});

const bulkUpdateSettingsSchema = z.object({
	organizationId: z.string(),
	settings: z.array(z.object({
		key: z.string(),
		value: z.any(),
		description: z.string().optional(),
		category: z.enum(["SECURITY", "COMPLIANCE", "FEATURES", "INTEGRATIONS", "WORKFLOWS", "CUSTOM"]),
		isPublic: z.boolean().default(false),
	})),
});

export const organizationSettingsRouter = router({
	// Get all settings for an organization
	getAll: protectedProcedure
		.input(z.object({
			organizationId: z.string(),
			category: z.enum(["SECURITY", "COMPLIANCE", "FEATURES", "INTEGRATIONS", "WORKFLOWS", "CUSTOM"]).optional(),
			isPublic: z.boolean().optional(),
			limit: z.number().min(1).max(100).default(20),
			offset: z.number().min(0).default(0),
		}))
		.use(withAudit("organizationSettings.getAll", "ORGANIZATION_MANAGEMENT"))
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
					message: "You don't have access to this organization's settings",
				});
			}

			const where: any = {
				organizationId,
				isActive: true,
				...(category && { category }),
				...(isPublic !== undefined && { isPublic }),
			};

			const [settings, total] = await Promise.all([
				prisma.organizationSetting.findMany({
					where,
					orderBy: { createdAt: "desc" },
					take: limit,
					skip: offset,
				}),
				prisma.organizationSetting.count({ where }),
			]);

			return {
				settings,
				total,
				hasMore: offset + limit < total,
			};
		}),

	// Get setting by key
	getByKey: protectedProcedure
		.input(z.object({
			organizationId: z.string(),
			key: z.string(),
		}))
		.use(withAudit("organizationSettings.getByKey", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId, key } = input;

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
					message: "You don't have access to this organization's settings",
				});
			}

			const setting = await prisma.organizationSetting.findUnique({
				where: {
					organizationId_key: {
						organizationId,
						key,
					},
				},
			});

			if (!setting) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Setting not found",
				});
			}

			return { setting };
		}),

	// Create organization setting
	create: adminProcedure
		.input(createOrganizationSettingSchema)
		.use(withAudit("organizationSettings.create", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const {
				organizationId,
				key,
				value,
				description,
				category,
				isPublic,
				isSystem,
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

			// Check if setting already exists
			const existingSetting = await prisma.organizationSetting.findUnique({
				where: {
					organizationId_key: {
						organizationId,
						key,
					},
				},
			});

			if (existingSetting) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Setting with this key already exists",
				});
			}

			// Create setting
			const setting = await prisma.organizationSetting.create({
				data: {
					organizationId,
					key,
					value,
					description,
					category,
					isPublic,
					isSystem,
					isActive: true,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization_setting.created",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "OrganizationSetting",
				resourceId: setting.id,
				action: "CREATE",
				description: `Organization setting ${setting.key} created`,
				details: { key, category, organizationId },
			});

			return { setting };
		}),

	// Update organization setting
	update: adminProcedure
		.input(updateOrganizationSettingSchema)
		.use(withAudit("organizationSettings.update", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id, value, description, isPublic, isActive } = input;

			// Get existing setting
			const existingSetting = await prisma.organizationSetting.findUnique({
				where: { id },
			});

			if (!existingSetting) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Setting not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: existingSetting.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this setting",
				});
			}

			// Update setting
			const updatedSetting = await prisma.organizationSetting.update({
				where: { id },
				data: {
					...(value !== undefined && { value }),
					...(description !== undefined && { description }),
					...(isPublic !== undefined && { isPublic }),
					...(isActive !== undefined && { isActive }),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization_setting.updated",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "OrganizationSetting",
				resourceId: updatedSetting.id,
				action: "UPDATE",
				description: `Organization setting ${updatedSetting.key} updated`,
				details: { changes: { value: value !== undefined, isActive } },
			});

			return { setting: updatedSetting };
		}),

	// Delete organization setting
	delete: adminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("organizationSettings.delete", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Get existing setting
			const existingSetting = await prisma.organizationSetting.findUnique({
				where: { id },
			});

			if (!existingSetting) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Setting not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: existingSetting.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this setting",
				});
			}

			// Prevent deletion of system settings
			if (existingSetting.isSystem) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Cannot delete system settings",
				});
			}

			// Soft delete setting
			await prisma.organizationSetting.update({
				where: { id },
				data: {
					isActive: false,
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization_setting.deleted",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "OrganizationSetting",
				resourceId: id,
				action: "DELETE",
				description: `Organization setting ${existingSetting.key} deleted`,
			});

			return { success: true };
		}),

	// Bulk update settings
	bulkUpdate: adminProcedure
		.input(bulkUpdateSettingsSchema)
		.use(withAudit("organizationSettings.bulkUpdate", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { organizationId, settings } = input;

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

			const results = [];
			const errors = [];

			for (const settingData of settings) {
				try {
					// Check if setting exists
					const existingSetting = await prisma.organizationSetting.findUnique({
						where: {
							organizationId_key: {
								organizationId,
								key: settingData.key,
							},
						},
					});

					if (existingSetting) {
						// Update existing setting
						const updatedSetting = await prisma.organizationSetting.update({
							where: {
								organizationId_key: {
									organizationId,
									key: settingData.key,
								},
							},
							data: {
								value: settingData.value,
								description: settingData.description,
								category: settingData.category,
								isPublic: settingData.isPublic,
								updatedAt: new Date(),
							},
						});
						results.push({ key: settingData.key, action: "updated", setting: updatedSetting });
					} else {
						// Create new setting
						const newSetting = await prisma.organizationSetting.create({
							data: {
								organizationId,
								key: settingData.key,
								value: settingData.value,
								description: settingData.description,
								category: settingData.category,
								isPublic: settingData.isPublic,
								isActive: true,
								createdAt: new Date(),
								updatedAt: new Date(),
							},
						});
						results.push({ key: settingData.key, action: "created", setting: newSetting });
					}
				} catch (error) {
					errors.push({ key: settingData.key, error: error instanceof Error ? error.message : "Unknown error" });
				}
			}

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization_settings.bulk_updated",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Organization",
				resourceId: organizationId,
				action: "UPDATE",
				description: `Bulk update of ${settings.length} organization settings`,
				details: { updatedCount: results.length, errorCount: errors.length },
			});

			return {
				success: true,
				results,
				errors,
				summary: {
					total: settings.length,
					updated: results.filter(r => r.action === "updated").length,
					created: results.filter(r => r.action === "created").length,
					errors: errors.length,
				},
			};
		}),

	// Get settings by category
	getByCategory: protectedProcedure
		.input(z.object({
			organizationId: z.string(),
			category: z.enum(["SECURITY", "COMPLIANCE", "FEATURES", "INTEGRATIONS", "WORKFLOWS", "CUSTOM"]),
		}))
		.use(withAudit("organizationSettings.getByCategory", "ORGANIZATION_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId, category } = input;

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
					message: "You don't have access to this organization's settings",
				});
			}

			const settings = await prisma.organizationSetting.findMany({
				where: {
					organizationId,
					category,
					isActive: true,
				},
				orderBy: { key: "asc" },
			});

			return { settings };
		}),

	// Get public settings (for client-side access)
	getPublicSettings: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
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
					message: "You don't have access to this organization",
				});
			}

			const settings = await prisma.organizationSetting.findMany({
				where: {
					organizationId,
					isPublic: true,
					isActive: true,
				},
				select: {
					key: true,
					value: true,
					category: true,
				},
				orderBy: { category: "asc", key: "asc" },
			});

			// Group settings by category
			const settingsByCategory = settings.reduce((acc: any, setting) => {
				if (!acc[setting.category]) {
					acc[setting.category] = {};
				}
				acc[setting.category][setting.key] = setting.value;
				return acc;
			}, {});

			return { settings: settingsByCategory };
		}),
});

export type OrganizationSettingsRouter = typeof organizationSettingsRouter;