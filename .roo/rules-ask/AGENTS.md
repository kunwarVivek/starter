# Ask Mode - Architecture & Technology Guidance

## Architecture Decision Drivers
- Architecture decisions are driven by SOC2 compliance requirements
- Technology choices prioritize type safety and performance over simplicity
- Multi-tenancy patterns are non-standard and optimized for scale
- Security considerations are primary architectural drivers
- Performance requirements (sub-200ms) influence all technical decisions

## SOC2 Compliance Architecture
- All architectural decisions must support SOC2 Type II compliance
- Audit logging is foundational, not optional - affects all system design
- Data segregation patterns must prevent any cross-tenant leakage
- Authentication and authorization must support 99.9% success rates
- Compliance monitoring must be built into every system component

## Multi-Tenancy Architecture Patterns
- Shared resources optimized for startup economics, not just technical purity
- Tenant context must flow through entire request lifecycle
- Database queries must include organizationId filters by architectural design
- Resource utilization under 70% at peak load is an architectural constraint
- Support for 10,000+ concurrent tenants requires specific scaling patterns

## Technology Stack Rationale
- tRPC chosen for type-safe real-time APIs, not REST/GraphQL simplicity
- TanStack Router selected for file-based routing capabilities
- Biome chosen for superior performance over ESLint/Prettier
- Better Auth with Polar.sh for integrated authentication and payments
- TanStack React Query for server state management with tRPC integration

## Performance Architecture
- Sub-100ms database queries are architectural requirements, not optimizations
- Multi-level caching (memory, Redis, CDN) is architecturally required
- 99.9% uptime SLA requires zero-downtime deployment architecture
- Sub-200ms API responses require specific architectural patterns
- Resource efficiency under 70% at peak load drives infrastructure design