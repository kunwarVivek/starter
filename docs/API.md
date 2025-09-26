# tRPC API Documentation

## Overview

This document provides comprehensive documentation for the tRPC-based backend API of the B2B Enterprise SaaS Boilerplate. The API is designed to support multi-tenancy with 10,000+ concurrent tenants, sub-100ms response times, and SOC2 Type II compliance.

### Key Features

- **Type-safe APIs** with full TypeScript support
- **Multi-tenant architecture** with complete data isolation
- **Real-time capabilities** with tRPC subscriptions
- **Comprehensive audit logging** for compliance
- **Performance monitoring** and SLA compliance tracking
- **Role-based access control** with granular permissions

### Technology Stack

- **tRPC** - Type-safe, real-time APIs
- **Better Auth** - Authentication and authorization
- **Prisma** - Database ORM with multi-tenant support
- **Zod** - Runtime type validation
- **PostgreSQL** - Primary database with advanced partitioning

## Architecture

### Multi-Tenancy Design

The API implements a shared-database, shared-schema multi-tenancy model optimized for startup economics while maintaining complete tenant isolation.

#### Tenant Isolation Mechanisms

- **Organization-based filtering**: All database queries include `organizationId` filters
- **Context-aware procedures**: Different procedure types enforce tenant boundaries
- **Audit logging**: All operations are logged with tenant context
- **Resource quotas**: Per-tenant limits on users, teams, and resources

#### Performance Requirements

- **Sub-100ms response times** for tenant-specific database queries
- **Sub-200ms response times** for all API endpoints
- **99.9% uptime SLA** with zero-downtime deployments
- **Resource utilization under 70%** at peak load for 10,000+ tenants

## Authentication & Authorization

### Authentication Flow

The API uses Better Auth for session management with the following flow:

1. **Client Request**: Include session token in headers
2. **Server Validation**: Validate session via Better Auth
3. **Context Creation**: Create tRPC context with user session
4. **Procedure Execution**: Execute with appropriate permissions

### Authorization Levels

#### 1. Public Procedures
- **Access**: No authentication required
- **Use Cases**: Health checks, public data
- **Example**: `healthCheck`, public analytics

#### 2. Protected Procedures
- **Access**: Valid session required
- **Use Cases**: User-specific operations
- **Example**: User profile, personal settings

#### 3. Organization Procedures
- **Access**: User must be part of an organization
- **Use Cases**: Team-based operations
- **Example**: Team management, shared resources

#### 4. Organization-Specific Procedures
- **Access**: User must have access to specific organization
- **Use Cases**: Organization-specific data operations
- **Example**: Organization settings, member management

#### 5. Admin Procedures
- **Access**: Admin role within organization required
- **Use Cases**: Administrative operations
- **Example**: User management, billing configuration

#### 6. Super Admin Procedures
- **Access**: Global super admin role required
- **Use Cases**: Platform-wide operations
- **Example**: Organization management, system configuration

### Session Context

All protected procedures receive a context object with:

```typescript
interface Context {
  session: {
    user: {
      id: string;
      email: string;
      name: string;
      organizationId?: string;
      role?: string;
    };
  };
  prisma: PrismaClient;
  req: Request;
}
```

## API Reference

### Core Router

#### Health Check
```typescript
healthCheck: publicProcedure.query(() => {
  return "OK";
});
```

**Response**: `"OK"`

#### Private Data (Protected)
```typescript
privateData: protectedProcedure.query(({ ctx }) => {
  return {
    message: "This is private",
    user: ctx.session.user,
  };
});
```

**Response**:
```typescript
{
  message: string;
  user: {
    id: string;
    email: string;
    name: string;
    organizationId?: string;
  };
}
```

### Organizations Router

#### Get All Organizations (Super Admin)
```typescript
getAll: superAdminProcedure
  .input(organizationFiltersSchema)
  .query(async ({ ctx, input }) => { ... });
```

**Input Schema**:
```typescript
organizationFiltersSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED", "DELETED"]).optional(),
  subscriptionTier: z.enum(["free", "pro", "enterprise"]).optional(),
  search: z.string().optional(),
  limit: z.number().min(1).max(100).default(20),
  offset: z.number().min(0).default(0),
});
```

**Response**:
```typescript
{
  organizations: Organization[];
  total: number;
  hasMore: boolean;
}
```

#### Get Organization by ID
```typescript
getById: protectedProcedure
  .input(z.object({ id: z.string() }))
  .query(async ({ ctx, input }) => { ... });
```

**Input**: `{ id: string }`

**Response**: `Organization` (with counts and relations)

#### Create Organization (Super Admin)
```typescript
create: superAdminProcedure
  .input(createOrganizationSchema)
  .mutation(async ({ ctx, input }) => { ... });
```

**Input Schema**:
```typescript
createOrganizationSchema = z.object({
  name: z.string().min(1, "Name is required"),
  slug: z.string().min(1, "Slug is required").regex(/^[a-z0-9-]+$/),
  description: z.string().optional(),
  domain: z.string().url().optional(),
  settings: z.record(z.any()).optional(),
  subscriptionTier: z.enum(["free", "pro", "enterprise"]).default("free"),
  maxUsers: z.number().min(1).default(5),
  maxTeams: z.number().min(1).default(1),
});
```

**Response**: `Organization`

#### Update Organization (Admin)
```typescript
update: adminProcedure
  .input(updateOrganizationSchema)
  .mutation(async ({ ctx, input }) => { ... });
```

**Input Schema**:
```typescript
updateOrganizationSchema = z.object({
  id: z.string(),
  name: z.string().min(1).optional(),
  slug: z.string().min(1).regex(/^[a-z0-9-]+$/).optional(),
  description: z.string().optional(),
  domain: z.string().url().optional(),
  settings: z.any().optional(),
  subscriptionTier: z.enum(["free", "pro", "enterprise"]).optional(),
  maxUsers: z.number().min(1).optional(),
  maxTeams: z.number().min(1).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "DELETED"]).optional(),
  isActive: z.boolean().optional(),
});
```

**Response**: `Organization`

#### Delete Organization (Super Admin)
```typescript
delete: superAdminProcedure
  .input(z.object({ id: z.string() }))
  .mutation(async ({ ctx, input }) => { ... });
```

**Input**: `{ id: string }`

**Response**: `Organization` (soft deleted)

#### Get Organization Statistics (Super Admin)
```typescript
getStats: superAdminProcedure
  .query(async ({ ctx }) => { ... });
```

**Response**:
```typescript
{
  totalOrgs: number;
  activeOrgs: number;
  suspendedOrgs: number;
  deletedOrgs: number;
  freeOrgs: number;
  proOrgs: number;
  enterpriseOrgs: number;
  activePercentage: number;
}
```

### Audit Router

#### Get Audit Logs
```typescript
getAuditLogs: protectedProcedure
  .input(auditLogFiltersSchema)
  .query(async ({ ctx, input }) => { ... });
```

**Input Schema**:
```typescript
auditLogFiltersSchema = z.object({
  organizationId: z.string().optional(),
  actorId: z.string().optional(),
  resourceType: z.string().optional(),
  resourceId: z.string().optional(),
  eventId: z.string().optional(),
  category: z.nativeEnum(AuditCategory).optional(),
  severity: z.nativeEnum(AuditSeverity).optional(),
  status: z.nativeEnum(AuditStatus).optional(),
  startDate: z.date().optional(),
  endDate: z.date().optional(),
  limit: z.number().min(1).max(1000).default(50),
  offset: z.number().min(0).default(0),
  search: z.string().optional(),
});
```

**Response**:
```typescript
{
  logs: AuditLog[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}
```

#### Get Audit Statistics
```typescript
getAuditStats: protectedProcedure
  .input(z.object({
    organizationId: z.string().optional(),
    startDate: z.date().optional(),
    endDate: z.date().optional(),
  }))
  .query(async ({ ctx, input }) => { ... });
```

**Response**:
```typescript
{
  totalLogs: number;
  errorLogs: number;
  securityEvents: number;
  userActions: number;
  successRate: number;
  categoryBreakdown: CategoryBreakdown[];
  severityBreakdown: SeverityBreakdown[];
  recentActivity: AuditLog[];
}
```

#### Generate Compliance Report
```typescript
generateComplianceReport: protectedProcedure
  .input(complianceReportSchema)
  .mutation(async ({ ctx, input }) => { ... });
```

**Input Schema**:
```typescript
complianceReportSchema = z.object({
  organizationId: z.string(),
  reportType: z.enum(["COMPLIANCE", "SECURITY", "OPERATIONAL", "CUSTOM"]),
  startDate: z.date(),
  endDate: z.date(),
  includeDetails: z.boolean().default(true),
});
```

**Response**:
```typescript
{
  report: AuditLog;
  metrics: ComplianceMetrics;
  summary: {
    period: string;
    reportType: string;
    generatedAt: string;
  };
}
```

### Monitoring Router

#### Get System Health (Super Admin)
```typescript
getSystemHealth: superAdminProcedure
  .query(async ({ ctx }) => { ... });
```

**Response**: `SystemHealth`

#### Get Performance Dashboard (Admin)
```typescript
getPerformanceDashboard: adminProcedure
  .input(z.object({ organizationId: z.string().optional() }))
  .query(async ({ ctx, input }) => { ... });
```

**Response**: `PerformanceDashboard`

#### Record API Metrics
```typescript
recordAPIMetrics: protectedProcedure
  .input(z.object({
    endpoint: z.string(),
    method: z.string(),
    responseTime: z.number(),
    statusCode: z.number(),
    organizationId: z.string().optional(),
    userId: z.string().optional()
  }))
  .mutation(async ({ ctx, input }) => { ... });
```

**Response**: `{ success: boolean }`

#### Get SLA Compliance (Super Admin)
```typescript
getSLACompliance: superAdminProcedure
  .input(z.object({
    startDate: z.date().optional(),
    endDate: z.date().optional(),
    organizationId: z.string().optional()
  }))
  .query(async ({ ctx, input }) => { ... });
```

**Response**:
```typescript
{
  slaCompliance: {
    period: { startDate: Date; endDate: Date };
    availability: {
      uptime: number;
      downtime: number;
      target: number;
      compliant: boolean;
    };
    performance: {
      averageResponseTime: number;
      p95ResponseTime: number;
      p99ResponseTime: number;
      target: number;
      compliant: boolean;
    };
    reliability: {
      totalRequests: number;
      successfulRequests: number;
      errorRate: number;
      target: number;
      compliant: boolean;
    };
    tenantIsolation: {
      crossTenantIncidents: number;
      isolationScore: number;
      target: number;
      compliant: boolean;
    };
    overall: {
      compliant: boolean;
      score: number;
    };
  };
}
```

## Multi-Tenancy Implementation

### Tenant Context Management

All API operations maintain tenant context through:

1. **Organization ID Filtering**: Every database query includes `organizationId`
2. **Context Propagation**: Tenant context flows through all procedure calls
3. **Resource Isolation**: Complete separation of tenant data
4. **Audit Correlation**: All operations linked to specific tenants

### Tenant Provisioning

#### Automatic Tenant Setup
When a new organization is created, the system automatically:

1. **Creates default roles**: Owner, Admin, Manager, User
2. **Sets up audit events**: Pre-configured audit event types
3. **Configures monitoring**: Default monitoring rules and alerts
4. **Initializes quotas**: Resource limits based on subscription tier

#### Subscription Tiers

- **Free Tier**: 5 users, 1 team, basic features
- **Pro Tier**: 50 users, 10 teams, advanced features
- **Enterprise Tier**: Unlimited users/teams, full feature set

### Cross-Tenant Security

#### Isolation Guarantees
- **Zero data leakage**: No tenant can access another's data
- **Resource quotas**: Enforced limits prevent resource exhaustion
- **Audit separation**: Complete audit trail isolation
- **Performance isolation**: No tenant can impact another's performance

#### Security Measures
- **Row-level security**: Database-level tenant filtering
- **API-level validation**: Request validation with tenant context
- **Audit verification**: All access attempts logged and monitored
- **Compliance monitoring**: Automated checks for isolation breaches

## Audit Logging System

### Audit Categories

- **AUTHENTICATION**: Login, logout, session management
- **AUTHORIZATION**: Permission changes, role assignments
- **DATA_ACCESS**: Data retrieval operations
- **DATA_MODIFICATION**: Create, update, delete operations
- **SYSTEM**: System configuration, maintenance
- **SECURITY**: Security events, threat detection
- **COMPLIANCE**: Compliance-related activities

### Audit Severity Levels

- **INFO**: Normal operational events
- **WARNING**: Unusual but not critical events
- **ERROR**: Failed operations, exceptions
- **CRITICAL**: Security breaches, system failures

### Compliance Features

#### SOC2 Type II Compliance
- **Comprehensive logging**: All user and system actions logged
- **Retention policies**: Configurable log retention periods
- **Access controls**: Restricted access to audit data
- **Export capabilities**: Multiple format support for compliance reporting

#### Risk Scoring
Each audit event includes:
- **Risk score**: 0-100 scale indicating potential impact
- **Compliance flags**: GDPR, SOX, HIPAA, etc.
- **Review requirements**: Automatic flagging for manual review
- **Correlation tracking**: Linking related events

## Performance Monitoring

### Real-Time Metrics

The monitoring system tracks:

- **Response times**: API endpoint performance
- **Error rates**: Failure tracking and alerting
- **Throughput**: Request volume and capacity
- **Resource usage**: CPU, memory, database connections
- **Tenant metrics**: Per-tenant performance isolation

### SLA Monitoring

#### Availability Tracking
- **99.9% uptime** target with automated monitoring
- **Downtime detection** with immediate alerting
- **Historical analysis** for trend identification
- **Incident correlation** for root cause analysis

#### Performance Benchmarks
- **Sub-100ms** tenant-specific query response times
- **Sub-200ms** overall API response times
- **99.9%** authentication success rate
- **Zero** cross-tenant data leakage incidents

### Alert Management

#### Alert Rules
Configurable rules for:
- **Performance thresholds**: Response time, error rate limits
- **Resource utilization**: CPU, memory, disk usage
- **Security events**: Failed logins, suspicious activity
- **Compliance violations**: Audit policy breaches

#### Notification Channels
- **Email**: Direct email notifications
- **Slack**: Integration with Slack channels
- **Webhook**: Custom webhook endpoints
- **SMS**: SMS notifications for critical alerts
- **PagerDuty**: Integration with PagerDuty

## Error Handling

### Standard Error Responses

All API errors follow a consistent format:

```typescript
{
  error: {
    code: string;        // TRPC error code
    message: string;     // Human-readable message
    cause?: string;      // Technical cause
    details?: any;       // Additional error details
  };
}
```

### Common Error Codes

- **UNAUTHORIZED**: Authentication required or invalid
- **FORBIDDEN**: Insufficient permissions
- **NOT_FOUND**: Resource does not exist
- **BAD_REQUEST**: Invalid input parameters
- **CONFLICT**: Resource conflict (e.g., duplicate slug)
- **INTERNAL_SERVER_ERROR**: Server-side error

### Validation Errors

Input validation uses Zod schemas with detailed error messages:

```typescript
{
  error: {
    code: "BAD_REQUEST",
    message: "Validation failed",
    details: {
      field: "email",
      message: "Invalid email format"
    }
  };
}
```

## Rate Limiting

### Global Rate Limits

- **Per-user limits**: 1000 requests per minute
- **Per-organization limits**: 5000 requests per minute
- **Per-endpoint limits**: Configurable per endpoint
- **Burst limits**: Allow temporary spikes above base limits

### Rate Limit Headers

All responses include rate limit information:

```typescript
{
  "x-ratelimit-limit": "1000",
  "x-ratelimit-remaining": "999",
  "x-ratelimit-reset": "1640995200"
}
```

### Rate Limit Exceeded Response

```typescript
{
  error: {
    code: "TOO_MANY_REQUESTS",
    message: "Rate limit exceeded",
    details: {
      limit: 1000,
      remaining: 0,
      reset: 1640995200
    }
  };
}
```

## API Usage Examples

### Frontend Integration

#### Basic tRPC Client Setup

```typescript
import { createTRPCReact } from '@trpc/react-query';
import type { AppRouter } from '../server/src/routers';

export const trpc = createTRPCReact<AppRouter>();
```

#### React Query Integration

```typescript
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { httpBatchLink } from '@trpc/client';

const queryClient = new QueryClient();
const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: '/api/trpc',
    }),
  ],
});

function App() {
  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <YourApp />
      </QueryClientProvider>
    </trpc.Provider>
  );
}
```

### Authentication Flow

#### Login Example

```typescript
const loginMutation = trpc.auth.login.useMutation();

const handleLogin = async (email: string, password: string) => {
  try {
    const result = await loginMutation.mutateAsync({
      email,
      password,
    });

    // Handle successful login
    console.log('Logged in as:', result.user);
  } catch (error) {
    // Handle login error
    console.error('Login failed:', error);
  }
};
```

#### Protected Data Access

```typescript
const { data: privateData, isLoading } = trpc.privateData.useQuery();

if (isLoading) return <div>Loading...</div>;

return (
  <div>
    <h1>Private Data</h1>
    <p>Welcome, {privateData?.user.name}!</p>
    <p>Organization: {privateData?.user.organizationId}</p>
  </div>
);
```

### Organization Management

#### Create Organization

```typescript
const createOrgMutation = trpc.organizations.create.useMutation();

const handleCreateOrg = async (orgData: CreateOrganizationInput) => {
  try {
    const newOrg = await createOrgMutation.mutateAsync(orgData);
    console.log('Created organization:', newOrg);
  } catch (error) {
    console.error('Failed to create organization:', error);
  }
};
```

#### List Organizations

```typescript
const { data: orgsData, isLoading } = trpc.organizations.getAll.useQuery({
  limit: 20,
  offset: 0,
});

if (isLoading) return <div>Loading organizations...</div>;

return (
  <div>
    <h2>Organizations ({orgsData?.total})</h2>
    {orgsData?.organizations.map(org => (
      <div key={org.id}>
        <h3>{org.name}</h3>
        <p>{org.description}</p>
        <p>Users: {org._count.users}</p>
        <p>Teams: {org._count.teams}</p>
      </div>
    ))}
  </div>
);
```

### Audit Log Access

#### Get Recent Audit Logs

```typescript
const { data: auditData } = trpc.audit.getAuditLogs.useQuery({
  limit: 50,
  organizationId: currentOrgId,
});

return (
  <div>
    <h2>Audit Logs</h2>
    {auditData?.logs.map(log => (
      <div key={log.id}>
        <span>{log.timestamp.toLocaleString()}</span>
        <span>{log.event.name}</span>
        <span>{log.description}</span>
        <span>{log.status}</span>
      </div>
    ))}
  </div>
);
```

#### Generate Compliance Report

```typescript
const generateReportMutation = trpc.audit.generateComplianceReport.useMutation();

const handleGenerateReport = async () => {
  try {
    const report = await generateReportMutation.mutateAsync({
      organizationId: currentOrgId,
      reportType: 'COMPLIANCE',
      startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: new Date(),
    });

    console.log('Compliance report generated:', report);
  } catch (error) {
    console.error('Failed to generate report:', error);
  }
};
```

### Performance Monitoring

#### Get System Health

```typescript
const { data: health } = trpc.monitoring.getSystemHealth.useQuery();

return (
  <div>
    <h2>System Health</h2>
    <div>Status: {health?.status}</div>
    <div>Uptime: {health?.uptime}</div>
    <div>Response Time: {health?.averageResponseTime}ms</div>
  </div>
);
```

#### SLA Compliance Dashboard

```typescript
const { data: slaData } = trpc.monitoring.getSLACompliance.useQuery({
  startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
  endDate: new Date(),
});

return (
  <div>
    <h2>SLA Compliance</h2>
    <div>
      <h3>Availability</h3>
      <p>Uptime: {slaData?.slaCompliance.availability.uptime.toFixed(2)}%</p>
      <p>Target: {slaData?.slaCompliance.availability.target}%</p>
      <p>Status: {slaData?.slaCompliance.availability.compliant ? 'Compliant' : 'Non-Compliant'}</p>
    </div>
    <div>
      <h3>Performance</h3>
      <p>Average Response Time: {slaData?.slaCompliance.performance.averageResponseTime}ms</p>
      <p>Target: {slaData?.slaCompliance.performance.target}ms</p>
    </div>
  </div>
);
```

## Best Practices

### API Design Principles

1. **Consistent Error Handling**: Use standard error codes and messages
2. **Input Validation**: Always validate inputs with Zod schemas
3. **Audit Logging**: Log all significant operations
4. **Performance Monitoring**: Track response times and error rates
5. **Rate Limiting**: Implement appropriate rate limits
6. **Tenant Isolation**: Always filter by organizationId

### Security Considerations

1. **Authentication**: Always use protected procedures for sensitive data
2. **Authorization**: Implement proper role-based access control
3. **Data Validation**: Sanitize and validate all inputs
4. **Audit Trails**: Maintain comprehensive audit logs
5. **Rate Limiting**: Prevent abuse with appropriate limits

### Performance Optimization

1. **Database Queries**: Use efficient queries with proper indexing
2. **Caching**: Implement multi-level caching strategies
3. **Batch Operations**: Use batch operations for multiple records
4. **Connection Pooling**: Optimize database connections
5. **Monitoring**: Track performance metrics continuously

### Compliance Requirements

1. **Audit Logging**: Log all data modifications and access
2. **Data Retention**: Implement configurable retention policies
3. **Access Controls**: Restrict access to sensitive data
4. **Compliance Reporting**: Generate compliance reports as needed
5. **Risk Assessment**: Include risk scoring in audit events

## Troubleshooting

### Common Issues

#### Authentication Errors
- **Cause**: Invalid or expired session
- **Solution**: Re-authenticate and retry

#### Rate Limit Errors
- **Cause**: Too many requests in a short time
- **Solution**: Implement exponential backoff

#### Tenant Isolation Errors
- **Cause**: Missing organizationId in context
- **Solution**: Ensure proper tenant context propagation

#### Performance Issues
- **Cause**: Inefficient queries or high load
- **Solution**: Check monitoring dashboard and optimize queries

### Debug Information

Enable debug logging to get detailed information:

```typescript
// Enable debug logging in development
console.log('TRPC Debug:', {
  endpoint: 'organizations.getById',
  input: { id: 'org123' },
  context: { userId: 'user123', organizationId: 'org123' }
});
```

### Support Resources

- **API Documentation**: This document
- **Code Examples**: Available in `/examples` directory
- **Community Support**: GitHub issues and discussions
- **Enterprise Support**: Contact support for SLA customers

## Changelog

### Version 1.0.0
- Initial release with comprehensive tRPC API
- Multi-tenant architecture with complete isolation
- SOC2 Type II compliance features
- Performance monitoring and SLA tracking
- Comprehensive audit logging system

---

*This API documentation is automatically generated and maintained. For the latest updates, refer to the source code in `apps/server/src/routers/`.*