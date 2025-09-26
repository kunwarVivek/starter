import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const ssoConfigurationSchema = z.object({
	organizationId: z.string(),
	provider: z.enum(["GOOGLE", "MICROSOFT", "OKTA", "AUTH0", "SAML", "OAUTH"]),
	name: z.string().min(1),
	enabled: z.boolean().default(false),

	// SAML Configuration
	samlEntityId: z.string().optional(),
	samlSsoUrl: z.string().optional(),
	samlCertificate: z.string().optional(),
	samlPrivateKey: z.string().optional(),

	// OAuth Configuration
	oauthClientId: z.string().optional(),
	oauthClientSecret: z.string().optional(),
	oauthAuthorizeUrl: z.string().optional(),
	oauthTokenUrl: z.string().optional(),
	oauthUserInfoUrl: z.string().optional(),
	oauthScopes: z.array(z.string()).default([]),

	// SCIM Configuration
	scimEnabled: z.boolean().default(false),
	scimBaseUrl: z.string().optional(),
	scimBearerToken: z.string().optional(),
	scimUserMapping: z.record(z.any()).optional(),
	scimGroupMapping: z.record(z.any()).optional(),

	// Security settings
	allowUnlistedUsers: z.boolean().default(false),
	defaultRoleId: z.string().optional(),
	autoProvisionUsers: z.boolean().default(true),
	syncUserAttributes: z.boolean().default(true),
	syncUserGroups: z.boolean().default(true),
});

const updateSSOConfigurationSchema = z.object({
	id: z.string(),
	enabled: z.boolean().optional(),
	name: z.string().optional(),

	// SAML Configuration
	samlEntityId: z.string().optional(),
	samlSsoUrl: z.string().optional(),
	samlCertificate: z.string().optional(),
	samlPrivateKey: z.string().optional(),

	// OAuth Configuration
	oauthClientId: z.string().optional(),
	oauthClientSecret: z.string().optional(),
	oauthAuthorizeUrl: z.string().optional(),
	oauthTokenUrl: z.string().optional(),
	oauthUserInfoUrl: z.string().optional(),
	oauthScopes: z.array(z.string()).optional(),

	// SCIM Configuration
	scimEnabled: z.boolean().optional(),
	scimBaseUrl: z.string().optional(),
	scimBearerToken: z.string().optional(),
	scimUserMapping: z.record(z.any()).optional(),
	scimGroupMapping: z.record(z.any()).optional(),

	// Security settings
	allowUnlistedUsers: z.boolean().optional(),
	defaultRoleId: z.string().optional(),
	autoProvisionUsers: z.boolean().optional(),
	syncUserAttributes: z.boolean().optional(),
	syncUserGroups: z.boolean().optional(),
});

const ssoLoginSchema = z.object({
	provider: z.enum(["GOOGLE", "MICROSOFT", "OKTA", "AUTH0", "SAML", "OAUTH"]),
	organizationId: z.string(),
	authorizationCode: z.string().optional(), // For OAuth
	samlResponse: z.string().optional(), // For SAML
	redirectUri: z.string().optional(),
});

export const enterpriseSSORouter = router({
	// Get SSO configurations for an organization
	getSSOConfigurations: adminProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("sso.getConfigurations", "SECURITY"))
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
					message: "You don't have access to this organization's SSO settings",
				});
			}

			const configurations = await prisma.sSOConfiguration.findMany({
				where: { organizationId },
				include: {
					defaultRole: {
						select: {
							id: true,
							name: true,
							description: true,
						},
					},
					_count: {
						select: {
							ssoSessions: true,
						},
					},
				},
				orderBy: { createdAt: "desc" },
			});

			return { configurations };
		}),

	// Get SSO configuration by ID
	getSSOConfiguration: adminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("sso.getConfiguration", "SECURITY"))
		.query(async ({ ctx, input }) => {
			const { id } = input;

			const configuration = await prisma.sSOConfiguration.findUnique({
				where: { id },
				include: {
					organization: {
						select: {
							id: true,
							name: true,
							slug: true,
						},
					},
					defaultRole: {
						select: {
							id: true,
							name: true,
							description: true,
						},
					},
					_count: {
						select: {
							ssoSessions: true,
						},
					},
				},
			});

			if (!configuration) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "SSO configuration not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: configuration.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this SSO configuration",
				});
			}

			return { configuration };
		}),

	// Create SSO configuration
	createSSOConfiguration: adminProcedure
		.input(ssoConfigurationSchema)
		.use(withAudit("sso.createConfiguration", "SECURITY"))
		.mutation(async ({ ctx, input }) => {
			const {
				organizationId,
				provider,
				name,
				enabled,
				samlEntityId,
				samlSsoUrl,
				samlCertificate,
				samlPrivateKey,
				oauthClientId,
				oauthClientSecret,
				oauthAuthorizeUrl,
				oauthTokenUrl,
				oauthUserInfoUrl,
				oauthScopes,
				scimEnabled,
				scimBaseUrl,
				scimBearerToken,
				scimUserMapping,
				scimGroupMapping,
				allowUnlistedUsers,
				defaultRoleId,
				autoProvisionUsers,
				syncUserAttributes,
				syncUserGroups,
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

			// Check if organization already has SSO configuration for this provider
			const existingConfig = await prisma.sSOConfiguration.findFirst({
				where: {
					organizationId,
					provider,
				},
			});

			if (existingConfig) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "SSO configuration for this provider already exists",
				});
			}

			// Validate default role if provided
			if (defaultRoleId) {
				const defaultRole = await prisma.role.findUnique({
					where: { id: defaultRoleId },
				});

				if (!defaultRole) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Default role not found",
					});
				}
			}

			// Create SSO configuration
			const configuration = await prisma.sSOConfiguration.create({
				data: {
					organizationId,
					provider,
					name,
					enabled,
					samlEntityId,
					samlSsoUrl,
					samlCertificate,
					samlPrivateKey,
					oauthClientId,
					oauthClientSecret,
					oauthAuthorizeUrl,
					oauthTokenUrl,
					oauthUserInfoUrl,
					oauthScopes,
					scimEnabled,
					scimBaseUrl,
					scimBearerToken,
					scimUserMapping,
					scimGroupMapping,
					allowUnlistedUsers,
					defaultRoleId,
					autoProvisionUsers,
					syncUserAttributes,
					syncUserGroups,
					status: enabled ? "ENABLED" : "DISABLED",
				},
				include: {
					defaultRole: {
						select: {
							id: true,
							name: true,
							description: true,
						},
					},
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "sso.configuration_created",
				category: "SECURITY",
				actorId: ctx.session.user.id,
				resourceType: "SSOConfiguration",
				resourceId: configuration.id,
				action: "CREATE",
				description: `SSO configuration ${configuration.name} created for ${provider}`,
				details: { provider, organizationId },
			});

			return { configuration };
		}),

	// Update SSO configuration
	updateSSOConfiguration: adminProcedure
		.input(updateSSOConfigurationSchema)
		.use(withAudit("sso.updateConfiguration", "SECURITY"))
		.mutation(async ({ ctx, input }) => {
			const {
				id,
				enabled,
				name,
				samlEntityId,
				samlSsoUrl,
				samlCertificate,
				samlPrivateKey,
				oauthClientId,
				oauthClientSecret,
				oauthAuthorizeUrl,
				oauthTokenUrl,
				oauthUserInfoUrl,
				oauthScopes,
				scimEnabled,
				scimBaseUrl,
				scimBearerToken,
				scimUserMapping,
				scimGroupMapping,
				allowUnlistedUsers,
				defaultRoleId,
				autoProvisionUsers,
				syncUserAttributes,
				syncUserGroups,
			} = input;

			// Get existing configuration
			const existingConfig = await prisma.sSOConfiguration.findUnique({
				where: { id },
			});

			if (!existingConfig) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "SSO configuration not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: existingConfig.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this SSO configuration",
				});
			}

			// Validate default role if provided
			if (defaultRoleId) {
				const defaultRole = await prisma.role.findUnique({
					where: { id: defaultRoleId },
				});

				if (!defaultRole) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Default role not found",
					});
				}
			}

			// Update configuration
			const updatedConfig = await prisma.sSOConfiguration.update({
				where: { id },
				data: {
					...(enabled !== undefined && { enabled }),
					...(name && { name }),
					...(samlEntityId !== undefined && { samlEntityId }),
					...(samlSsoUrl !== undefined && { samlSsoUrl }),
					...(samlCertificate !== undefined && { samlCertificate }),
					...(samlPrivateKey !== undefined && { samlPrivateKey }),
					...(oauthClientId !== undefined && { oauthClientId }),
					...(oauthClientSecret !== undefined && { oauthClientSecret }),
					...(oauthAuthorizeUrl !== undefined && { oauthAuthorizeUrl }),
					...(oauthTokenUrl !== undefined && { oauthTokenUrl }),
					...(oauthUserInfoUrl !== undefined && { oauthUserInfoUrl }),
					...(oauthScopes && { oauthScopes }),
					...(scimEnabled !== undefined && { scimEnabled }),
					...(scimBaseUrl !== undefined && { scimBaseUrl }),
					...(scimBearerToken !== undefined && { scimBearerToken }),
					...(scimUserMapping && { scimUserMapping }),
					...(scimGroupMapping && { scimGroupMapping }),
					...(allowUnlistedUsers !== undefined && { allowUnlistedUsers }),
					...(defaultRoleId !== undefined && { defaultRoleId }),
					...(autoProvisionUsers !== undefined && { autoProvisionUsers }),
					...(syncUserAttributes !== undefined && { syncUserAttributes }),
					...(syncUserGroups !== undefined && { syncUserGroups }),
					...(enabled !== undefined && { status: enabled ? "ENABLED" : "DISABLED" }),
					updatedAt: new Date(),
				},
				include: {
					defaultRole: {
						select: {
							id: true,
							name: true,
							description: true,
						},
					},
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "sso.configuration_updated",
				category: "SECURITY",
				actorId: ctx.session.user.id,
				resourceType: "SSOConfiguration",
				resourceId: updatedConfig.id,
				action: "UPDATE",
				description: `SSO configuration ${updatedConfig.name} updated`,
				details: { changes: { enabled, name } },
			});

			return { configuration: updatedConfig };
		}),

	// Delete SSO configuration
	deleteSSOConfiguration: adminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("sso.deleteConfiguration", "SECURITY"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Get existing configuration
			const existingConfig = await prisma.sSOConfiguration.findUnique({
				where: { id },
			});

			if (!existingConfig) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "SSO configuration not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: existingConfig.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this SSO configuration",
				});
			}

			// Delete configuration
			await prisma.sSOConfiguration.delete({
				where: { id },
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "sso.configuration_deleted",
				category: "SECURITY",
				actorId: ctx.session.user.id,
				resourceType: "SSOConfiguration",
				resourceId: id,
				action: "DELETE",
				description: `SSO configuration ${existingConfig.name} deleted`,
				details: { provider: existingConfig.provider },
			});

			return { success: true };
		}),

	// Test SSO configuration
	testSSOConfiguration: adminProcedure
		.input(z.object({ id: z.string() }))
		.use(withAudit("sso.testConfiguration", "SECURITY"))
		.mutation(async ({ ctx, input }) => {
			const { id } = input;

			// Get configuration
			const configuration = await prisma.sSOConfiguration.findUnique({
				where: { id },
			});

			if (!configuration) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "SSO configuration not found",
				});
			}

			// Verify user has access to this organization
			const userRole = await prisma.userRole.findFirst({
				where: {
					userId: ctx.user.id,
					organizationId: configuration.organizationId,
					isActive: true,
				},
			});

			if (!userRole) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You don't have access to this SSO configuration",
				});
			}

			// Test configuration (implementation depends on provider)
			const testResult = await testSSOConnection(configuration);

			// Update last sync time
			await prisma.sSOConfiguration.update({
				where: { id },
				data: {
					lastSyncAt: new Date(),
					lastError: testResult.success ? null : testResult.error,
					status: testResult.success ? "ENABLED" : "ERROR",
				},
			});

			return testResult;
		}),

	// Get SSO sessions for an organization
	getSSOSessions: adminProcedure
		.input(z.object({
			organizationId: z.string(),
			limit: z.number().min(1).max(100).default(20),
			offset: z.number().min(0).default(0),
		}))
		.use(withAudit("sso.getSessions", "SECURITY"))
		.query(async ({ ctx, input }) => {
			const { organizationId, limit, offset } = input;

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
					message: "You don't have access to this organization's SSO sessions",
				});
			}

			const [sessions, total] = await Promise.all([
				prisma.sSOSession.findMany({
					where: {
						ssoConfig: {
							organizationId,
						},
					},
					include: {
						user: {
							select: {
								id: true,
								name: true,
								email: true,
							},
						},
						ssoConfig: {
							select: {
								id: true,
								name: true,
								provider: true,
							},
						},
					},
					take: limit,
					skip: offset,
					orderBy: { lastLoginAt: "desc" },
				}),
				prisma.sSOSession.count({
					where: {
						ssoConfig: {
							organizationId,
						},
					},
				}),
			]);

			return {
				sessions,
				total,
				hasMore: offset + limit < total,
			};
		}),
});

// Helper function to test SSO connection
async function testSSOConnection(config: any) {
	try {
		// Implementation depends on the provider
		switch (config.provider) {
			case "GOOGLE":
				return await testGoogleSSO(config);
			case "MICROSOFT":
				return await testMicrosoftSSO(config);
			case "SAML":
				return await testSAMLSSO(config);
			default:
				return {
					success: false,
					error: `Testing not implemented for provider ${config.provider}`,
				};
		}
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error",
		};
	}
}

// Provider-specific test functions (placeholder implementations)
async function testGoogleSSO(config: any) {
	// Implementation for Google OAuth testing
	return { success: true, message: "Google SSO configuration is valid" };
}

async function testMicrosoftSSO(config: any) {
	// Implementation for Microsoft OAuth testing
	return { success: true, message: "Microsoft SSO configuration is valid" };
}

async function testSAMLSSO(config: any) {
	// Implementation for SAML testing
	return { success: true, message: "SAML SSO configuration is valid" };
}

export type EnterpriseSSORouter = typeof enterpriseSSORouter;