import { PrismaClient } from "../../prisma/generated/client";
import { AuditCategory, AuditSeverity, AuditStatus, ActorType } from "../../prisma/generated/client";

export interface AuditLogData {
	prisma: PrismaClient;
	eventName: string;
	category: AuditCategory;
	actorId?: string;
	organizationId?: string;
	resourceType: string;
	resourceId: string;
	action: string;
	description: string;
	details?: any;
	metadata?: any;
	error?: string;
	severity?: AuditSeverity;
	complianceFlags?: string[];
	riskScore?: number;
	requiresReview?: boolean;
	ipAddress?: string;
	userAgent?: string;
	sessionId?: string;
	requestId?: string;
}

export async function auditLog(data: AuditLogData) {
	try {
		const {
			prisma,
			eventName,
			category,
			actorId,
			organizationId,
			resourceType,
			resourceId,
			action,
			description,
			details,
			metadata,
			error,
			severity = "INFO",
			complianceFlags = [],
			riskScore = 0,
			requiresReview = false,
			ipAddress,
			userAgent,
			sessionId,
			requestId,
		} = data;

		// Get or create audit event
		let event = await prisma.auditEvent.findFirst({
			where: { name: eventName, category, severity }
		});

		if (!event) {
			event = await prisma.auditEvent.create({
				data: {
					name: eventName,
					description: description,
					category,
					severity,
					metadata: metadata || {},
					isActive: true,
				},
			});
		}

		// Get actor information
		let actorName: string | undefined;
		let actorEmail: string | undefined;

		if (actorId) {
			const user = await prisma.user.findUnique({
				where: { id: actorId },
				select: { name: true, email: true },
			});
			if (user) {
				actorName = user.name;
				actorEmail = user.email;
			}
		}

		// Create audit log entry
		const auditLogEntry = await prisma.auditLog.create({
			data: {
				eventId: event.id,
				actorId,
				actorType: actorId ? "USER" : "SYSTEM",
				actorName,
				actorEmail,
				organizationId,
				resourceType,
				resourceId,
				resourceName: resourceId,
				action,
				description,
				details,
				metadata,
				status: error ? "ERROR" : "SUCCESS",
				error: error || undefined,
				complianceFlags,
				riskScore,
				requiresReview,
				ipAddress,
				userAgent,
				sessionId,
				requestId,
			},
			include: {
				event: true,
				organization: true,
			},
		});

		// Log to console for debugging (in production, this would go to a proper logging system)
		console.log(`[AUDIT] ${eventName}: ${description}`, {
			id: auditLogEntry.id,
			actorId,
			organizationId,
			resourceType,
			resourceId,
			action,
			status: auditLogEntry.status,
			riskScore,
		});

		return auditLogEntry;

	} catch (error) {
		console.error('Failed to create audit log:', error);
		// Don't throw - audit logging should not break main functionality
	}
}

export async function getAuditLogs(
	prisma: PrismaClient,
	filters: {
		organizationId?: string;
		actorId?: string;
		resourceType?: string;
		resourceId?: string;
		eventId?: string;
		category?: AuditCategory;
		severity?: AuditSeverity;
		status?: AuditStatus;
		startDate?: Date;
		endDate?: Date;
		limit?: number;
		offset?: number;
		search?: string;
	}
) {
	const {
		organizationId,
		actorId,
		resourceType,
		resourceId,
		eventId,
		category,
		severity,
		status,
		startDate,
		endDate,
		limit = 50,
		offset = 0,
		search,
	} = filters;

	const where: any = {
		organizationId,
		actorId,
		resourceType,
		resourceId,
		eventId,
		status,
		timestamp: {
			gte: startDate,
			lte: endDate,
		},
	};

	// Add nested filters for event properties
	if (category || severity) {
		where.event = {
			category,
			severity,
		};
	}

	// Add search functionality
	if (search) {
		where.OR = [
			{ description: { contains: search, mode: "insensitive" } },
			{ resourceName: { contains: search, mode: "insensitive" } },
			{ actorName: { contains: search, mode: "insensitive" } },
			{ event: { name: { contains: search, mode: "insensitive" } } },
		];
	}

	const [logs, total] = await Promise.all([
		prisma.auditLog.findMany({
			where,
			include: {
				event: true,
				organization: true,
			},
			orderBy: { timestamp: "desc" },
			take: limit,
			skip: offset,
		}),
		prisma.auditLog.count({ where }),
	]);

	return {
		logs,
		pagination: {
			total,
			limit,
			offset,
			hasMore: (offset + limit) < total,
		},
	};
}

export async function getAuditStats(
	prisma: PrismaClient,
	organizationId?: string,
	startDate?: Date,
	endDate?: Date
) {
	const where = {
		organizationId,
		timestamp: {
			gte: startDate,
			lte: endDate,
		},
	};

	const [
		totalLogs,
		errorLogs,
		securityEvents,
		userActions,
		categoryBreakdown,
		severityBreakdown,
		recentActivity,
	] = await Promise.all([
		prisma.auditLog.count({ where }),
		prisma.auditLog.count({
			where: { ...where, status: "ERROR" }
		}),
		prisma.auditLog.count({
			where: {
				...where,
				event: { category: "SECURITY" }
			}
		}),
		prisma.auditLog.count({
			where: {
				...where,
				actorType: "USER"
			}
		}),
		prisma.auditLog.groupBy({
			by: ["eventId"],
			where,
			_count: { id: true },
			orderBy: { _count: { id: "desc" } },
			take: 10,
		}),
		prisma.auditLog.groupBy({
			by: ["status"],
			where,
			_count: { id: true },
		}),
		prisma.auditLog.findMany({
			where,
			include: { event: true },
			orderBy: { timestamp: "desc" },
			take: 20,
		}),
	]);

	return {
		totalLogs,
		errorLogs,
		securityEvents,
		userActions,
		successRate: totalLogs > 0 ? ((totalLogs - errorLogs) / totalLogs) * 100 : 100,
		categoryBreakdown,
		severityBreakdown,
		recentActivity,
	};
}

export async function createAuditEvent(
	prisma: PrismaClient,
	data: {
		name: string;
		description?: string;
		category: AuditCategory;
		severity: AuditSeverity;
		metadata?: any;
	}
) {
	return await prisma.auditEvent.create({
		data: {
			...data,
			isActive: true,
		},
	});
}

export async function updateAuditEvent(
	prisma: PrismaClient,
	id: string,
	data: Partial<{
		name: string;
		description: string;
		category: AuditCategory;
		severity: AuditSeverity;
		metadata: any;
		isActive: boolean;
	}>
) {
	return await prisma.auditEvent.update({
		where: { id },
		data,
	});
}

export async function deleteAuditEvent(prisma: PrismaClient, id: string) {
	return await prisma.auditEvent.update({
		where: { id },
		data: { isActive: false },
	});
}

export async function getAuditEvents(
	prisma: PrismaClient,
	filters: {
		category?: AuditCategory;
		severity?: AuditSeverity;
		isActive?: boolean;
		limit?: number;
		offset?: number;
	}
) {
	const { category, severity, isActive = true, limit = 20, offset = 0 } = filters;

	return await prisma.auditEvent.findMany({
		where: {
			category,
			severity,
			isActive,
		},
		orderBy: { createdAt: "desc" },
		take: limit,
		skip: offset,
	});
}