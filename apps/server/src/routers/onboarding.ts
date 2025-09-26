import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, publicProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const createOrganizationSchema = z.object({
	name: z.string().min(1, "Name is required"),
	slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens"),
	description: z.string().optional(),
	domain: z.string().url().optional(),
	industry: z.string().optional(),
	companySize: z.enum(["1-10", "11-50", "51-200", "201-1000", "1000+"]).optional(),
	userRole: z.string().optional(),
});

const sendInvitationSchema = z.object({
	organizationId: z.string(),
	inviteeEmail: z.string().email("Invalid email format"),
	inviteeName: z.string().optional(),
	roleId: z.string(),
	teamId: z.string().optional(),
	message: z.string().optional(),
});

const acceptInvitationSchema = z.object({
	token: z.string(),
	name: z.string().min(1, "Name is required"),
	email: z.string().email("Invalid email format"),
	password: z.string().min(8, "Password must be at least 8 characters"),
});

export const onboardingRouter = router({
	// Create organization with initial setup
	createOrganization: protectedProcedure
		.input(createOrganizationSchema)
		.use(withAudit("onboarding.createOrganization", "ORGANIZATION_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const {
				name,
				slug,
				description,
				domain,
				industry,
				companySize,
				userRole,
			} = input;

			// Check if user already has an organization
			const existingUserOrgs = await prisma.userRole.findMany({
				where: {
					userId: ctx.session.user.id,
				},
				include: {
					organization: true,
				},
			});

			if (existingUserOrgs.length > 0) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "User already belongs to an organization",
				});
			}

			// Check if slug/domain already exists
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
					settings: {
						industry,
						companySize,
						onboardingCompleted: false,
					},
					subscriptionTier: "free",
					maxUsers: 5,
					maxTeams: 1,
					status: "ACTIVE",
					isActive: true,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Create default roles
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

			const createdRoles = [];
			for (const roleData of defaultRoles) {
				const role = await prisma.role.create({
					data: {
						...roleData,
						organizationId: organization.id,
						isSystem: true,
						isActive: true,
						createdAt: new Date(),
						updatedAt: new Date(),
					},
				});
				createdRoles.push(role);
			}

			// Assign owner role to current user
			const ownerRole = createdRoles.find(r => r.name === "Owner");
			if (ownerRole) {
				await prisma.userRole.create({
					data: {
						userId: ctx.session.user.id,
						roleId: ownerRole.id,
						organizationId: organization.id,
						isActive: true,
						assignedAt: new Date(),
						createdAt: new Date(),
						updatedAt: new Date(),
					},
				});
			}

			// Create default team
			const defaultTeam = await prisma.team.create({
				data: {
					name: "General",
					description: "Default team for all users",
					organizationId: organization.id,
					isActive: true,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "organization.self_created",
				category: "ORGANIZATION_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Organization",
				resourceId: organization.id,
				action: "CREATE",
				description: `Self-service organization ${organization.name} created`,
				details: { slug, industry, companySize },
			});

			return {
				organization,
				roles: createdRoles,
				team: defaultTeam,
			};
		}),

	// Send invitation to join organization
	sendInvitation: protectedProcedure
		.input(sendInvitationSchema)
		.use(withAudit("onboarding.sendInvitation", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const {
				organizationId,
				inviteeEmail,
				inviteeName,
				roleId,
				teamId,
				message,
			} = input;

			// Verify user has permission to send invitations
			const userOrgs = await prisma.userRole.findMany({
				where: {
					userId: ctx.session.user.id,
					organizationId,
					isActive: true,
				},
				include: {
					role: true,
				},
			});

			const isAdmin = userOrgs.some(
				org => org.role.name.toLowerCase().includes('admin') ||
					   org.role.name.toLowerCase().includes('owner')
			);

			if (!isAdmin) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Insufficient permissions to send invitations",
				});
			}

			// Check if organization exists
			const organization = await prisma.organization.findUnique({
				where: { id: organizationId },
			});

			if (!organization) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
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

			// Check if team exists (if specified)
			if (teamId) {
				const team = await prisma.team.findUnique({
					where: { id: teamId },
				});

				if (!team) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Team not found",
					});
				}
			}

			// Check if invitation already exists
			const existingInvitation = await prisma.invitation.findFirst({
				where: {
					organizationId,
					inviteeEmail,
					status: "PENDING",
				},
			});

			if (existingInvitation) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "Invitation already exists for this email",
				});
			}

			// Generate secure token
			const token = Math.random().toString(36).substring(2, 15) +
						 Math.random().toString(36).substring(2, 15);

			// Set expiration (7 days)
			const expiresAt = new Date();
			expiresAt.setDate(expiresAt.getDate() + 7);

			// Create invitation
			const invitation = await prisma.invitation.create({
				data: {
					organizationId,
					inviterId: ctx.session.user.id,
					inviteeEmail,
					inviteeName,
					roleId,
					teamId,
					message,
					token,
					expiresAt,
					maxUses: 1,
					useCount: 0,
					status: "PENDING",
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "invitation.sent",
				category: "USER_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Invitation",
				resourceId: invitation.id,
				action: "CREATE",
				description: `Invitation sent to ${inviteeEmail}`,
				details: { organizationId, roleId, teamId },
			});

			return {
				success: true,
				invitation: {
					id: invitation.id,
					inviteeEmail: invitation.inviteeEmail,
					expiresAt: invitation.expiresAt,
					status: invitation.status,
				},
			};
		}),

	// Get pending invitations for organization
	getPendingInvitations: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
		.use(withAudit("onboarding.getPendingInvitations", "USER_MANAGEMENT"))
		.query(async ({ ctx, input }) => {
			const { organizationId } = input;

			// Verify user belongs to organization
			const userOrg = await prisma.userRole.findFirst({
				where: {
					userId: ctx.session.user.id,
					organizationId,
					isActive: true,
				},
			});

			if (!userOrg) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Access denied to this organization",
				});
			}

			const invitations = await prisma.invitation.findMany({
				where: {
					organizationId,
					status: "PENDING",
					expiresAt: {
						gt: new Date(),
					},
				},
				include: {
					role: true,
					team: true,
				},
				orderBy: { createdAt: "desc" },
			});

			return invitations;
		}),

	// Resend invitation
	resendInvitation: protectedProcedure
		.input(z.object({ invitationId: z.string() }))
		.use(withAudit("onboarding.resendInvitation", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { invitationId } = input;

			// Get invitation
			const invitation = await prisma.invitation.findUnique({
				where: { id: invitationId },
				include: {
					organization: true,
			},
			});

			if (!invitation) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Invitation not found",
				});
			}

			// Verify user has permission
			const userOrg = await prisma.userRole.findFirst({
				where: {
					userId: ctx.session.user.id,
					organizationId: invitation.organizationId,
					isActive: true,
				},
			});

			if (!userOrg) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Access denied to this organization",
				});
			}

			// Update invitation timestamp
			const updatedInvitation = await prisma.invitation.update({
				where: { id: invitationId },
				data: {
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "invitation.resent",
				category: "USER_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Invitation",
				resourceId: invitationId,
				action: "UPDATE",
				description: `Invitation resent to ${invitation.inviteeEmail}`,
			});

			return {
				success: true,
				invitation: updatedInvitation,
			};
		}),

	// Cancel invitation
	cancelInvitation: protectedProcedure
		.input(z.object({ invitationId: z.string() }))
		.use(withAudit("onboarding.cancelInvitation", "USER_MANAGEMENT"))
		.mutation(async ({ ctx, input }) => {
			const { invitationId } = input;

			// Get invitation
			const invitation = await prisma.invitation.findUnique({
				where: { id: invitationId },
			});

			if (!invitation) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Invitation not found",
				});
			}

			// Verify user has permission
			const userOrg = await prisma.userRole.findFirst({
				where: {
					userId: ctx.session.user.id,
					organizationId: invitation.organizationId,
					isActive: true,
				},
			});

			if (!userOrg) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Access denied to this organization",
				});
			}

			// Cancel invitation
			const cancelledInvitation = await prisma.invitation.update({
				where: { id: invitationId },
				data: {
					status: "REVOKED",
					revokedAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: ctx.prisma,
				eventName: "invitation.cancelled",
				category: "USER_MANAGEMENT",
				actorId: ctx.session.user.id,
				resourceType: "Invitation",
				resourceId: invitationId,
				action: "CANCEL",
				description: `Invitation to ${invitation.inviteeEmail} cancelled`,
			});

			return {
				success: true,
				invitation: cancelledInvitation,
			};
		}),

	// Get invitation details (public endpoint for invitation links)
	getInvitation: publicProcedure
		.input(z.object({ token: z.string() }))
		.query(async ({ input }) => {
			const { token } = input;

			const invitation = await prisma.invitation.findUnique({
				where: { token },
				include: {
					organization: true,
					role: true,
					team: true,
					inviter: {
						select: {
							name: true,
							email: true,
						},
					},
				},
			});

			if (!invitation) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Invitation not found",
				});
			}

			// Check if invitation is still valid
			if (invitation.status !== "PENDING") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Invitation is no longer valid",
				});
			}

			if (invitation.expiresAt < new Date()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Invitation has expired",
				});
			}

			return invitation;
		}),

	// Accept invitation (creates new user account)
	acceptInvitation: publicProcedure
		.input(acceptInvitationSchema)
		.use(withAudit("onboarding.acceptInvitation", "USER_MANAGEMENT"))
		.mutation(async ({ input }) => {
			const { token, name, email, password } = input;

			// Get invitation
			const invitation = await prisma.invitation.findUnique({
				where: { token },
				include: {
					organization: true,
					role: true,
				},
			});

			if (!invitation) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Invitation not found",
				});
			}

			// Check if invitation is still valid
			if (invitation.status !== "PENDING") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Invitation is no longer valid",
				});
			}

			if (invitation.expiresAt < new Date()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Invitation has expired",
				});
			}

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

			// Create user account
			const user = await prisma.user.create({
				data: {
					name,
					email,
					emailVerified: false,
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Add user to organization
			await prisma.userRole.create({
				data: {
					userId: user.id,
					roleId: invitation.roleId,
					organizationId: invitation.organizationId,
					teamId: invitation.teamId,
					isActive: true,
					assignedAt: new Date(),
					createdAt: new Date(),
					updatedAt: new Date(),
				},
			});

			// Update invitation
			await prisma.invitation.update({
				where: { id: invitation.id },
				data: {
					status: "ACCEPTED",
					acceptedAt: new Date(),
					useCount: invitation.useCount + 1,
					acceptedBy: {
						connect: { id: user.id },
					},
					updatedAt: new Date(),
				},
			});

			// Audit log
			await auditLog({
				prisma: await import("../db").then(m => m.default),
				eventName: "invitation.accepted",
				category: "USER_MANAGEMENT",
				actorId: user.id,
				resourceType: "Invitation",
				resourceId: invitation.id,
				action: "ACCEPT",
				description: `Invitation accepted by ${user.name}`,
				details: { organizationId: invitation.organizationId },
			});

			return {
				success: true,
				user: {
					id: user.id,
					name: user.name,
					email: user.email,
				},
				organization: invitation.organization,
			};
		}),
});

export type OnboardingRouter = typeof onboardingRouter;