# Architect Mode - Enterprise B2B SaaS Constraints

## Multi-Tenant Architecture Requirements
- All architectural decisions must support 10,000+ concurrent tenants
- Security and compliance (SOC2, GDPR) are primary architectural constraints
- Performance requirements (sub-100ms, 99.9% uptime) drive system design
- Multi-tenancy architecture requires specific data segregation patterns
- Technology stack choices are constrained by enterprise B2B SaaS requirements

## SOC2 Compliance Architecture
- SOC2 Type II compliance must be architecturally inherent, not bolted on
- Audit logging must be designed into every system component
- Data segregation must be architecturally enforced, not optionally applied
- Authentication and authorization must support enterprise-grade security
- Compliance monitoring must be built into the architectural foundation

## Performance Architecture Constraints
- Sub-100ms database queries are architectural requirements for tenant isolation
- 99.9% uptime SLA requires architectural patterns for zero-downtime deployments
- Sub-200ms API responses require specific architectural patterns
- Resource utilization under 70% at peak load drives infrastructure architecture
- Multi-level caching must be architecturally designed, not added later

## Security-First Architecture
- Security considerations override other architectural concerns
- Authentication success rates of 99.9% require architectural patterns
- Zero cross-tenant data leakage must be architecturally guaranteed
- Audit trails must be architecturally comprehensive and tamper-proof
- Security monitoring must be built into the architectural foundation

## Technology Architecture Decisions
- tRPC chosen for architectural type safety and real-time capabilities
- TanStack Router selected for architectural file-based routing benefits
- Biome chosen for architectural performance advantages over alternatives
- Better Auth with Polar.sh for architectural integration of auth and payments
- TanStack React Query for architectural server state management patterns

## Scalability Architecture Patterns
- Horizontal scaling must be architecturally inherent
- Stateless architecture required for enterprise-grade scalability
- Database optimization must be architecturally designed
- Load testing must be architecturally integrated
- Auto-scaling capabilities must be architecturally built-in