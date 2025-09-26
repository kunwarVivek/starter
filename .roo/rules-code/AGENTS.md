# Code Mode - B2B Enterprise SaaS Patterns

## tRPC Procedure Patterns
- Always use TRPC procedures with proper middleware (organizationProcedure, adminProcedure, etc.)
- Database queries MUST use Prisma with proper tenant context
- Component architecture follows shadcn/ui patterns with specific variant naming
- State management uses TanStack React Query with TRPC integration
- Authentication uses Better Auth with Polar.sh integration

## Database Query Requirements
- All Prisma queries must include organizationId filter for tenant isolation
- Use organizationProcedure for tenant-scoped operations
- Use adminProcedure for organization-level administrative actions
- Use superAdminProcedure for global administrative actions
- Include audit logging middleware for all data modifications

## Component Architecture
- Use shadcn/ui component patterns with class-variance-authority
- Implement proper variant naming (default, destructive, outline, secondary, ghost)
- Use cn() utility for conditional class merging
- Follow established file structure in apps/web/src/components/ui/

## State Management
- Use TanStack React Query for server state management
- Integrate with tRPC for type-safe data fetching
- Implement proper error boundaries and loading states
- Use React Query DevTools for debugging in development

## Authentication Integration
- Use Better Auth client with Polar.sh integration
- Implement proper session management and token refresh
- Handle authentication state across web and mobile apps
- Use auth client from apps/web/src/lib/auth-client.ts