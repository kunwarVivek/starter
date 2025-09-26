# Development Guide

## Overview

This guide provides comprehensive instructions for setting up and contributing to the B2B Enterprise SaaS platform. The platform is designed to support 10,000+ concurrent tenants with sub-100ms response times while maintaining SOC2 Type II compliance and zero cross-tenant data leakage.

## Technology Stack

- **Frontend**: React with TanStack Router for file-based routing
- **Backend**: Node.js with tRPC for type-safe, real-time APIs
- **Database**: PostgreSQL with Prisma ORM and PgBouncer for connection pooling
- **Authentication**: Better Auth with Polar.sh integration for payments
- **Development Tools**: Biome for linting and formatting, Turbo for build orchestration
- **Deployment**: Railway with Docker containerization
- **Monitoring**: Prometheus and Grafana for observability

## Prerequisites

Before starting development, ensure you have the following installed:

- **Node.js**: Version 18 or higher
- **pnpm**: Version 10.14.0 or higher (package manager)
- **Docker**: For containerized development environment
- **Git**: For version control

### Optional but Recommended

- **Railway CLI**: For deployment management
- **PostgreSQL**: For local database development
- **Redis**: For local caching development

## Development Environment Setup

### 1. Clone the Repository

```bash
git clone <repository-url>
cd boilerplate
```

### 2. Install Dependencies

```bash
# Install all workspace dependencies
pnpm install

# Verify installation
pnpm check
```

### 3. Environment Configuration

Copy the environment template and configure your local environment:

```bash
cp .env.example .env
```

Configure the following essential environment variables in `.env`:

```env
# Application Configuration
ENVIRONMENT=development
NODE_ENV=development
CORS_ORIGIN=http://localhost:3001
BETTER_AUTH_URL=http://localhost:3000

# Database Configuration
DATABASE_URL=postgresql://postgres:password@localhost:5432/boilerplate?schema=public

# Redis Configuration
REDIS_URL=redis://localhost:6379

# Authentication
BETTER_AUTH_SECRET=your-super-secret-key-here-change-in-production

# AI Services (if using)
GOOGLE_GENERATIVE_AI_API_KEY=your-google-ai-api-key-here

# Payment Processing
POLAR_ACCESS_TOKEN=your-polar-access-token-here
```

### 4. Database Setup

#### Option A: Docker Compose (Recommended)

```bash
# Start all services including database and Redis
docker-compose -f docker-compose.development.yml up -d

# Run database migrations
pnpm db:migrate

# Generate Prisma client
pnpm db:generate
```

#### Option B: Local Installation

```bash
# Install PostgreSQL and Redis locally
# Then run migrations
pnpm db:migrate
pnpm db:generate
```

### 5. Start Development Servers

```bash
# Start all services in development mode
pnpm dev

# Or start individual services
pnpm dev:server    # Backend API server
pnpm dev:web       # Frontend web application
pnpm dev:native    # Mobile application
```

The development environment will be available at:
- **Frontend**: http://localhost:3001
- **Backend API**: http://localhost:3000
- **Database Studio**: http://localhost:5555 (if enabled)

## Development Workflow

### Git Workflow and Branching Strategy

The project follows a structured Git workflow to ensure code quality and efficient collaboration:

#### Branch Naming Convention

```
feature/scope-description          # New features
fix/scope-description             # Bug fixes
refactor/scope-description        # Code refactoring
docs/scope-description            # Documentation updates
test/scope-description            # Test additions/modifications
chore/scope-description           # Maintenance tasks
```

#### Workflow Process

1. **Create Feature Branch**
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/your-feature-name
   ```

2. **Development Cycle**
   - Make changes following coding standards
   - Run tests frequently: `pnpm test`
   - Check code quality: `pnpm check`
   - Commit with descriptive messages

3. **Pull Request Process**
   - Push branch to remote: `git push origin feature/your-feature-name`
   - Create pull request to `develop` branch
   - Ensure CI/CD pipeline passes
   - Request code review from team members

4. **Code Review Requirements**
   - At least one approval required
   - All CI checks must pass
   - 90%+ test coverage maintained
   - SOC2 compliance flags verified

5. **Merge Process**
   - Merge to `develop` branch after approval
   - Delete feature branch after merge
   - Monitor deployment to staging environment

### Code Review Standards

#### Review Checklist

- [ ] **Functionality**: Does the code work as expected?
- [ ] **Performance**: Meets sub-100ms response time requirements?
- [ ] **Security**: No cross-tenant data leakage risks?
- [ ] **Testing**: 90%+ coverage with appropriate test cases?
- [ ] **Documentation**: Code is well-documented and follows standards?
- [ ] **Compliance**: SOC2 audit logging implemented?
- [ ] **Multi-tenancy**: Proper tenant isolation implemented?
- [ ] **Error Handling**: Comprehensive error handling included?

#### Code Review Guidelines

1. **Be Constructive**: Focus on code improvement, not personal criticism
2. **Be Specific**: Point to specific lines and suggest concrete improvements
3. **Consider Performance**: Review for multi-tenant scalability
4. **Security First**: Always consider security implications
5. **Test Coverage**: Ensure adequate test coverage for new code

## CI/CD Pipeline Integration

### Automated Pipeline

The project uses GitHub Actions for continuous integration and deployment:

#### Pipeline Stages

1. **Test Stage**
   - Linting with Biome
   - Type checking with TypeScript
   - Unit and integration tests
   - Test coverage reporting

2. **Build Stage**
   - Build all services
   - Create Docker images
   - Upload build artifacts

3. **Deploy Stage**
   - Deploy to Railway
   - Run database migrations
   - Execute health checks
   - Rollback on failure

#### Environment Promotion

- **Development**: Automatic deployment from feature branches
- **Staging**: Automatic deployment from `develop` branch
- **Production**: Manual deployment from `main` branch

### Deployment Commands

```bash
# Deploy to specific environment
./scripts/deploy-railway.sh deploy --environment staging

# Run health checks
./scripts/deploy-railway.sh health

# Run database migrations
./scripts/deploy-railway.sh migrate

# Rollback deployment
./scripts/deploy-railway.sh rollback
```

## Development Best Practices

### Multi-Tenant Development

#### Tenant Context Management

Always include tenant context in database operations:

```typescript
// ✅ Correct: Include organizationId filter
const users = await prisma.user.findMany({
  where: { organizationId: tenantId }
});

// ❌ Incorrect: Missing tenant isolation
const users = await prisma.user.findMany();
```

#### Performance Optimization

1. **Query Optimization**
   - Use database indexes for tenant-specific queries
   - Implement connection pooling with PgBouncer
   - Cache frequently accessed tenant data

2. **Response Time Requirements**
   - All tenant-specific queries must respond in <100ms
   - API endpoints must respond in <200ms
   - Monitor and optimize slow queries

### SOC2 Compliance Development

#### Audit Logging Requirements

All data modifications must include audit logging:

```typescript
// ✅ Correct: Include audit logging
await auditService.log({
  action: 'USER_CREATED',
  entityType: 'USER',
  entityId: user.id,
  organizationId: tenantId,
  userId: currentUser.id,
  metadata: { email: user.email },
  complianceFlags: ['SOC2', 'GDPR']
});
```

#### Security Practices

1. **Input Validation**: Validate all user inputs
2. **Authentication**: Use Better Auth for all authentication
3. **Authorization**: Implement proper role-based access control
4. **Encryption**: Encrypt sensitive data at rest and in transit

### Error Handling and Monitoring

#### Structured Error Handling

```typescript
try {
  // Business logic
} catch (error) {
  // Log structured error
  logger.error('Operation failed', {
    error: error.message,
    stack: error.stack,
    tenantId,
    userId,
    operation: 'user_creation'
  });

  // Return user-friendly error
  throw new Error('Failed to create user. Please try again.');
}
```

#### Performance Monitoring

Monitor key metrics:
- Response times (<100ms for tenant queries)
- Resource utilization (<70% at peak load)
- Error rates (<1% threshold)
- Authentication success rate (99.9% requirement)

## Development Tools and Commands

### Essential Commands

```bash
# Development
pnpm dev                    # Start all services
pnpm dev:server            # Start backend only
pnpm dev:web               # Start frontend only

# Code Quality
pnpm check                 # Run linting and formatting
pnpm check-types           # Type checking only

# Database
pnpm db:studio             # Open Prisma Studio
pnpm db:migrate            # Run migrations
pnpm db:generate           # Generate Prisma client
pnpm db:push               # Push schema changes

# Testing
pnpm test                  # Run all tests
pnpm test:watch            # Run tests in watch mode
pnpm test:coverage         # Run tests with coverage
pnpm test:unit             # Unit tests only
pnpm test:integration      # Integration tests only

# Build
pnpm build                 # Build all services
pnpm build:server          # Build backend only
pnpm build:web             # Build frontend only
```

### Development Utilities

#### Database Management

```bash
# Reset database (development only)
pnpm db:reset

# Seed database with test data
pnpm db:seed

# View database schema
pnpm db:studio
```

#### Monitoring and Debugging

```bash
# View application logs
docker-compose logs -f server

# Access database directly
docker-compose exec postgres psql -U postgres -d boilerplate

# Monitor Redis
docker-compose exec redis redis-cli
```

## Troubleshooting

### Common Issues

#### Port Conflicts

If you encounter port conflicts:

```bash
# Check what's using the ports
lsof -i :3000
lsof -i :3001
lsof -i :5432

# Kill processes or change ports in .env
```

#### Database Connection Issues

```bash
# Check database status
docker-compose ps

# Restart database service
docker-compose restart postgres

# Reset database (development only)
pnpm db:reset
```

#### Build Failures

```bash
# Clear build cache
rm -rf .turbo
rm -rf node_modules/.cache

# Reinstall dependencies
pnpm install

# Try building again
pnpm build
```

### Getting Help

1. **Check Documentation**: Review this guide and other docs
2. **Search Issues**: Look for similar issues in the repository
3. **Team Chat**: Ask in the development team channel
4. **Code Review**: Request help during code review process

## Performance Benchmarks

### Development Environment Targets

- **Application Startup**: <5 seconds
- **Hot Reload**: <2 seconds
- **Database Queries**: <50ms average
- **API Response**: <100ms average
- **Test Suite**: <30 seconds execution time

### Monitoring Commands

```bash
# Monitor system resources
htop

# Monitor Docker containers
docker stats

# Monitor application performance
curl http://localhost:3000/api/health
```

## Security Considerations

### Development Security

1. **Never commit secrets** to version control
2. **Use environment variables** for all configuration
3. **Enable audit logging** for all data operations
4. **Test tenant isolation** thoroughly
5. **Monitor for security vulnerabilities** regularly

### SOC2 Compliance in Development

- All code changes must maintain SOC2 compliance
- Audit logging must be tested and verified
- Security reviews required for sensitive changes
- Compliance flags must be properly implemented

---

For questions or issues not covered in this guide, please reach out to the development team or create an issue in the repository.