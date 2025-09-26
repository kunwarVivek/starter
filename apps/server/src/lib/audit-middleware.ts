import { NextApiRequest, NextApiResponse } from "next";
import { PrismaClient } from "../../prisma/generated/client";
import { auditLog } from "./audit";
import { AuditCategory, AuditSeverity } from "../../prisma/generated/client";

export interface AuditContext {
  userId?: string;
  organizationId?: string;
  sessionId?: string;
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
}

export class AuditMiddleware {
  constructor(private prisma: PrismaClient) {}

  async logApiRequest(
    context: AuditContext,
    method: string,
    path: string,
    statusCode: number,
    responseTime: number,
    details?: any,
    error?: string
  ) {
    const severity: AuditSeverity = error ? "ERROR" : statusCode >= 400 ? "WARNING" : "INFO";

    await auditLog({
      prisma: this.prisma,
      eventName: "API_REQUEST",
      category: "DATA_ACCESS",
      actorId: context.userId,
      organizationId: context.organizationId,
      resourceType: "API_ENDPOINT",
      resourceId: `${method}:${path}`,
      action: method,
      description: `${method} ${path} - ${statusCode} (${responseTime}ms)`,
      details: {
        method,
        path,
        statusCode,
        responseTime,
        userAgent: context.userAgent,
        ...details,
      },
      error,
      severity,
      complianceFlags: ["API_ACCESS"],
      riskScore: statusCode >= 500 ? 10 : statusCode >= 400 ? 5 : 0,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      sessionId: context.sessionId,
      requestId: context.requestId,
    });
  }

  async logUserAction(
    context: AuditContext,
    action: string,
    resourceType: string,
    resourceId: string,
    description: string,
    details?: any,
    complianceFlags: string[] = []
  ) {
    await auditLog({
      prisma: this.prisma,
      eventName: "USER_ACTION",
      category: "USER_MANAGEMENT",
      actorId: context.userId,
      organizationId: context.organizationId,
      resourceType,
      resourceId,
      action,
      description,
      details,
      severity: "INFO",
      complianceFlags,
      riskScore: 1,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      sessionId: context.sessionId,
      requestId: context.requestId,
    });
  }

  async logSecurityEvent(
    context: AuditContext,
    eventType: string,
    description: string,
    severity: AuditSeverity = "WARNING",
    details?: any
  ) {
    await auditLog({
      prisma: this.prisma,
      eventName: "SECURITY_EVENT",
      category: "SECURITY",
      actorId: context.userId,
      organizationId: context.organizationId,
      resourceType: "SECURITY",
      resourceId: eventType,
      action: eventType,
      description,
      details,
      severity,
      complianceFlags: ["SECURITY"],
      riskScore: severity === "CRITICAL" ? 20 : severity === "ERROR" ? 15 : 10,
      requiresReview: severity !== "INFO",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      sessionId: context.sessionId,
      requestId: context.requestId,
    });
  }

  async logDataAccess(
    context: AuditContext,
    resourceType: string,
    resourceId: string,
    action: string,
    description: string,
    details?: any
  ) {
    await auditLog({
      prisma: this.prisma,
      eventName: "DATA_ACCESS",
      category: "DATA_ACCESS",
      actorId: context.userId,
      organizationId: context.organizationId,
      resourceType,
      resourceId,
      action,
      description,
      details,
      severity: "INFO",
      complianceFlags: ["DATA_ACCESS"],
      riskScore: 2,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      sessionId: context.sessionId,
      requestId: context.requestId,
    });
  }

  async logSystemEvent(
    context: AuditContext,
    eventType: string,
    description: string,
    severity: AuditSeverity = "INFO",
    details?: any
  ) {
    await auditLog({
      prisma: this.prisma,
      eventName: "SYSTEM_EVENT",
      category: "SYSTEM",
      actorId: context.userId,
      organizationId: context.organizationId,
      resourceType: "SYSTEM",
      resourceId: eventType,
      action: eventType,
      description,
      details,
      severity,
      complianceFlags: ["SYSTEM"],
      riskScore: severity === "CRITICAL" ? 20 : severity === "ERROR" ? 15 : 5,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      sessionId: context.sessionId,
      requestId: context.requestId,
    });
  }
}

export function createAuditContext(req: NextApiRequest, session?: any): AuditContext {
  return {
    userId: session?.user?.id,
    organizationId: session?.user?.organizationId,
    sessionId: session?.id,
    requestId: req.headers["x-request-id"] as string,
    ipAddress: getClientIP(req),
    userAgent: req.headers["user-agent"] as string,
  };
}

function getClientIP(req: NextApiRequest): string {
  const forwarded = req.headers["x-forwarded-for"];
  const realIP = req.headers["x-real-ip"];

  if (forwarded) {
    return Array.isArray(forwarded) ? forwarded[0] : forwarded.split(",")[0];
  }

  if (realIP) {
    return Array.isArray(realIP) ? realIP[0] : realIP;
  }

  return req.socket?.remoteAddress || "unknown";
}

// Middleware function for tRPC
export function withAuditLogging(prisma: PrismaClient) {
  return async (opts: any) => {
    const startTime = Date.now();
    const context = opts.ctx;

    try {
      const result = await opts.next();

      // Log successful operations
      if (opts.type === "mutation" || opts.path.includes("create") || opts.path.includes("update") || opts.path.includes("delete")) {
        const auditMiddleware = new AuditMiddleware(prisma);

        await auditMiddleware.logApiRequest(
          {
            userId: context.session?.user?.id,
            organizationId: context.session?.user?.organizationId,
            sessionId: context.session?.id,
            ipAddress: context.req?.socket?.remoteAddress,
            userAgent: context.req?.headers?.["user-agent"],
          },
          opts.type.toUpperCase(),
          opts.path,
          200,
          Date.now() - startTime,
          { input: opts.input }
        );
      }

      return result;
    } catch (error: any) {
      // Log failed operations
      const auditMiddleware = new AuditMiddleware(prisma);

      await auditMiddleware.logApiRequest(
        {
          userId: context.session?.user?.id,
          organizationId: context.session?.user?.organizationId,
          sessionId: context.session?.id,
          ipAddress: context.req?.socket?.remoteAddress,
          userAgent: context.req?.headers?.["user-agent"],
        },
        opts.type.toUpperCase(),
        opts.path,
        500,
        Date.now() - startTime,
        { input: opts.input },
        error.message
      );

      throw error;
    }
  };
}