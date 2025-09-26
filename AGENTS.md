# B2B Enterprise SaaS Boilerplate - Non-Obvious Insights

## Multi-Tenancy Architecture
- Multi-tenancy with shared resources optimized for startup economics
- Support for 10,000+ concurrent tenants with sub-100ms response times
- Complete logical data segregation with tenant context in all operations
- All database queries MUST include organizationId filters for tenant isolation

## Technology Stack Choices
- tRPC for type-safe, real-time APIs (not REST/GraphQL)
- TanStack Router instead of React Router for file-based routing
- Biome instead of ESLint/Prettier for linting and formatting
- Better Auth with Polar.sh integration for authentication and payments

## Compliance & Security Requirements
- SOC2 Type II readiness from day one with comprehensive audit logging
- 90%+ test coverage requirement with TDD mandatory
- Sub-200ms API response times requirement across all endpoints
- 99.9% uptime SLA requirement with zero-downtime deployment strategy

## Performance Constraints
- Sub-100ms response times for tenant-specific database queries
- Resource utilization under 70% at peak load for 10,000+ tenants
- 99.9% authentication success rate requirement
- Zero cross-tenant data leakage in any scenario

## Development Practices
- TypeScript strict mode with 100% type coverage for public APIs
- Audit logging middleware required for all data modifications
- Compliance flags and risk scoring in all audit events
- Multi-level caching (memory, Redis, CDN) for performance optimization