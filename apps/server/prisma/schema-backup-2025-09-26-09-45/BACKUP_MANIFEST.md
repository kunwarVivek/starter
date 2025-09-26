# Prisma Schema Backup Manifest

## Backup Information
- **Backup Timestamp**: 2025-09-26T09:45:57.496Z
- **Backup Location**: `apps/server/prisma/schema-backup-2025-09-26-09-45/`
- **Backup Reason**: Pre-refactoring backup to preserve current state before removing duplication and implementing proper multi-schema setup
- **Total Files**: 16
- **Total Size**: 172,526 bytes

## Git Status
- **Current Commit**: e3f7c5a initial commit
- **Working Directory Status**: Modified files present (see git status output below)
- **Repository State**: Active development with uncommitted changes

## Files Backed Up

| File | Size (bytes) | Description |
|------|-------------|-------------|
| `analytics.prisma` | 1,437 | Analytics domain schema |
| `audit.prisma` | 2,888 | Audit logging and compliance schema |
| `auth.prisma` | 7,516 | Authentication and authorization schema |
| `base.prisma` | 7,222 | Base/core schema definitions |
| `billing.prisma` | 2,732 | Billing and subscription schema |
| `communication-analytics.prisma` | 8,704 | Communication analytics schema |
| `communication-core.prisma` | 7,924 | Core communication schema |
| `communication-integrations.prisma` | 11,222 | Communication integrations schema |
| `communication-personalization.prisma` | 11,985 | Communication personalization schema |
| `communication-realtime.prisma` | 7,814 | Real-time communication schema |
| `enterprise.prisma` | 3,730 | Enterprise-specific schema |
| `extended-schema.prisma` | 9,628 | Extended schema definitions |
| `organization.prisma` | 6,663 | Organization and tenant schema |
| `schema.prisma` | 56,746 | Main schema file (2,727 lines) |
| `todo.prisma` | 137 | Todo/task management schema |
| `whitelabeling.prisma` | 4,778 | White-labeling and branding schema |

## Issue Being Addressed

### Major Duplication Issue
- **Primary Issue**: Complete duplication between `schema.prisma` (2,727 lines) and all domain-specific files
- **Impact**: Maintenance overhead, inconsistency risks, and schema management complexity
- **Current State**: All domain schemas are duplicated in the main schema file
- **Goal**: Remove duplication and implement proper multi-schema setup with modular imports

### Existing Backup Files
The following backup files were already present in the schema directory:
- `schema.prisma.backup.2025-09-26-07-29.prisma`
- `enterprise.prisma.backup`
- `auth.prisma.backup`
- `schema.prisma.backup`

## Backup Integrity
- ✅ All 16 schema files successfully copied
- ✅ Original files remain unchanged
- ✅ Directory structure preserved
- ✅ File permissions maintained
- ✅ Timestamps preserved

## Restoration Instructions
To restore from this backup:
1. Copy all files from `apps/server/prisma/schema-backup-2025-09-26-09-45/` to `apps/server/prisma/schema/`
2. Overwrite any existing files as needed
3. Verify schema integrity with `npx prisma validate`

## Git Status at Backup Time
```
 M apps/native/package.json
 M apps/server/package.json
 M apps/server/prisma.config.ts
 M apps/server/prisma/schema/auth.prisma
 M apps/server/prisma/schema/schema.prisma
 M apps/server/src/index.ts
 M apps/server/src/lib/context.ts
 M apps/server/src/lib/payments.ts
 M apps/server/src/lib/trpc.ts
 M apps/server/src/routers/index.ts
 M apps/web/package.json
 M apps/web/src/components/header.tsx
 M apps/web/src/routes/dashboard.tsx
 M package.json
 M turbo.json
?? .roo/
?? .specify/
?? AGENTS.md
?? CONSTITUTION.md
?? apps/native/vitest.config.ts
?? apps/server/prisma/schema-backup-2025-09-26-09-45/
?? apps/server/prisma/schema/analytics.prisma
?? apps/server/prisma/schema/audit.prisma
?? apps/server/prisma/schema/auth.prisma.backup
?? apps/server/prisma/schema/base.prisma
?? apps/server/prisma/schema/billing.prisma
?? apps/server/prisma/schema/communication-analytics.prisma
?? apps/server/prisma/schema/communication-core.prisma
?? apps/server/prisma/schema/communication-integrations.prisma
?? apps/server/prisma/schema/communication-personalization.prisma
?? apps/server/prisma/schema/communication-realtime.prisma
?? apps/server/prisma/schema/enterprise.prisma
?? apps/server/prisma/schema/enterprise.prisma.backup
?? apps/server/prisma/schema/extended-schema.prisma
?? apps/server/prisma/schema/organization.prisma
?? apps/server/prisma/schema/schema.prisma.backup
?? apps/server/prisma/schema/whitelabeling.prisma
?? apps/server/schema.prisma
?? apps/server/schema.prisma.backup.2025-09-26-07-29.prisma
?? apps/server/src/lib/audit-middleware.ts
?? apps/server/src/lib/audit-service.ts
?? apps/server/src/lib/audit.ts
?? apps/server/src/lib/monitoring/
?? apps/server/src/lib/tenant-lifecycle.ts
?? apps/server/src/lib/tenant-provisioning.ts
?? apps/server/src/lib/theme-engine.ts
?? apps/server/src/lib/theme-preview.ts
?? apps/server/src/lib/workflow-engine.ts
?? apps/server/src/lib/workflow-integration.ts
?? apps/server/src/lib/workflow-monitoring.ts
?? apps/server/src/lib/workflow-templates.ts
?? apps/server/src/lib/workflow-testing.ts
?? apps/server/src/routers/analytics.ts
?? apps/server/src/routers/audit.ts
?? apps/server/src/routers/billing.ts
?? apps/server/src/routers/communication.ts
?? apps/server/src/routers/enterprise-analytics.ts
?? apps/server/src/routers/enterprise-self-service.ts
?? apps/server/src/routers/enterprise-sso.ts
?? apps/server/src/routers/index.ts.backup
?? apps/server/src/routers/monitoring.ts
?? apps/server/src/routers/onboarding.ts
?? apps/server/src/routers/organization-settings.ts
?? apps/server/src/routers/organizations-enhanced.ts
?? apps/server/src/routers/organizations.ts
?? apps/server/src/routers/subscriptions.ts
?? apps/server/src/routers/team-templates.ts
?? apps/server/src/routers/teams.ts
?? apps/server/src/routers/tenant-lifecycle.ts
?? apps/server/src/routers/tenant-provisioning.ts
?? apps/server/src/routers/users-enhanced.ts
?? apps/server/src/routers/users.ts
?? apps/server/src/routers/whitelabeling.ts
?? apps/server/src/routers/workflow-integration.ts
?? apps/server/src/routers/workflow-monitoring.ts
?? apps/server/src/routers/workflow-templates.ts
?? apps/server/src/routers/workflow-testing.ts
?? apps/server/src/routers/workflows.ts
?? apps/server/test-relationships.ts
?? apps/server/vitest.config.ts
?? apps/web/src/components/admin/
?? apps/web/src/components/analytics/
?? apps/web/src/components/audit/
?? apps/web/src/components/billing/
?? apps/web/src/components/enterprise/
?? apps/web/src/components/teams/
?? apps/web/src/components/ui/badge.tsx
?? apps/web/src/components/ui/dialog.tsx
?? apps/web/src/components/ui/progress.tsx
?? apps/web/src/components/ui/select.tsx
?? apps/web/src/components/ui/table.tsx
?? apps/web/src/components/ui/tabs.tsx
?? apps/web/src/components/ui/textarea.tsx
?? apps/web/src/lib/types.ts
?? apps/web/src/routeTree.gen.ts
?? apps/web/src/routes/admin-analytics-advanced.tsx
?? apps/web/src/routes/admin-analytics-executive.tsx
?? apps/web/src/routes/admin-organizations.tsx
?? apps/web/src/routes/admin-subscriptions.tsx
?? apps/web/src/routes/admin-team-members.tsx
?? apps/web/src/routes/admin-teams.tsx
?? apps/web/src/routes/admin-tenant-analytics.tsx
?? apps/web/src/routes/admin-users-enhanced.tsx
?? apps/web/src/routes/admin-users.tsx
?? apps/web/src/routes/admin.tsx
?? apps/web/src/routes/billing.tsx
?? apps/web/src/routes/enterprise-dashboard.tsx
?? apps/web/src/routes/onboarding.tsx
?? apps/web/vitest.config.ts
?? package-lock.json
?? packages/
?? vitest.config.ts