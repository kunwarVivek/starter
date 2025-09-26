import { PrismaClient } from "./prisma/generated/client";

const prisma = new PrismaClient();

interface TestResult {
  test: string;
  passed: boolean;
  error?: string;
  details?: any;
}

class RelationshipValidator {
  private results: TestResult[] = [];

  async runAllTests(): Promise<void> {
    console.log("🚀 Starting Cross-Domain Relationship Validation Tests...\n");

    try {
      // Test 1: Core Multi-tenancy Relationships
      await this.testCoreMultiTenancyRelationships();

      // Test 2: One-to-many Relationships
      await this.testOneToManyRelationships();

      // Test 3: Many-to-many Relationships
      await this.testManyToManyRelationships();

      // Test 4: Bidirectional Relationships
      await this.testBidirectionalRelationships();

      // Test 5: Cascading Relationships
      await this.testCascadingRelationships();

      // Test 6: Tenant Isolation
      await this.testTenantIsolation();

      // Test 7: Complex Cross-domain Queries
      await this.testComplexCrossDomainQueries();

      // Test 8: Enum Relationships
      await this.testEnumRelationships();

      // Test 9: Relationship Conflicts and Constraints
      await this.testRelationshipConflicts();

      this.printSummary();
    } catch (error) {
      console.error("❌ Test suite failed:", error);
    } finally {
      await prisma.$disconnect();
    }
  }

  private async testCoreMultiTenancyRelationships(): Promise<void> {
    console.log("📋 Testing Core Multi-tenancy Relationships...");

    try {
      // Test User ↔ Organization relationship through UserRole
      const testOrg = await prisma.organization.create({
        data: {
          name: "Test Organization",
          slug: "test-org-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      const testUser = await prisma.user.create({
        data: {
          name: "Test User",
          email: `test${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const testRole = await prisma.role.create({
        data: {
          name: "Test Role",
          description: "Test role for validation",
          scope: "ORGANIZATION",
          organizationId: testOrg.id,
        },
      });

      // Create UserRole relationship
      const userRole = await prisma.userRole.create({
        data: {
          userId: testUser.id,
          roleId: testRole.id,
          organizationId: testOrg.id,
        },
        include: {
          user: true,
          role: true,
          organization: true,
        },
      });

      // Validate the relationship works correctly
      if (userRole.user.id === testUser.id &&
          userRole.role.id === testRole.id &&
          userRole.organization.id === testOrg.id) {
        this.addResult("Core Multi-tenancy Relationships", true, "User ↔ Organization relationship works correctly");
      } else {
        this.addResult("Core Multi-tenancy Relationships", false, "User ↔ Organization relationship failed");
      }

      // Cleanup
      await prisma.userRole.delete({ where: { id: userRole.id } });
      await prisma.role.delete({ where: { id: testRole.id } });
      await prisma.user.delete({ where: { id: testUser.id } });
      await prisma.organization.delete({ where: { id: testOrg.id } });

    } catch (error) {
      this.addResult("Core Multi-tenancy Relationships", false, `Error: ${error}`);
    }
  }

  private async testOneToManyRelationships(): Promise<void> {
    console.log("📋 Testing One-to-many Relationships...");

    try {
      // Test User has many AuditLogs
      const testUser = await prisma.user.create({
        data: {
          name: "Test User Audit",
          email: `audit${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const testOrg = await prisma.organization.create({
        data: {
          name: "Test Org Audit",
          slug: "test-org-audit-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      const testEvent = await prisma.auditEvent.create({
        data: {
          name: "Test Event",
          description: "Test audit event",
          category: "AUTHENTICATION",
          severity: "INFO",
        },
      });

      // Create multiple audit logs for the user
      const auditLog1 = await prisma.auditLog.create({
        data: {
          eventId: testEvent.id,
          actorId: testUser.id,
          actorType: "USER",
          resourceType: "User",
          resourceId: testUser.id,
          action: "CREATE",
          description: "Test audit log 1",
          organizationId: testOrg.id,
        },
      });

      const auditLog2 = await prisma.auditLog.create({
        data: {
          eventId: testEvent.id,
          actorId: testUser.id,
          actorType: "USER",
          resourceType: "User",
          resourceId: testUser.id,
          action: "UPDATE",
          description: "Test audit log 2",
          organizationId: testOrg.id,
        },
      });

      // Test the one-to-many relationship
      const userWithAuditLogs = await prisma.user.findUnique({
        where: { id: testUser.id },
        include: {
          auditLogs: true,
        },
      });

      if (userWithAuditLogs && userWithAuditLogs.auditLogs.length >= 2) {
        this.addResult("One-to-many Relationships", true, "User has many AuditLogs relationship works correctly");
      } else {
        this.addResult("One-to-many Relationships", false, "User has many AuditLogs relationship failed");
      }

      // Cleanup
      await prisma.auditLog.delete({ where: { id: auditLog1.id } });
      await prisma.auditLog.delete({ where: { id: auditLog2.id } });
      await prisma.auditEvent.delete({ where: { id: testEvent.id } });
      await prisma.user.delete({ where: { id: testUser.id } });
      await prisma.organization.delete({ where: { id: testOrg.id } });

    } catch (error) {
      this.addResult("One-to-many Relationships", false, `Error: ${error}`);
    }
  }

  private async testManyToManyRelationships(): Promise<void> {
    console.log("📋 Testing Many-to-many Relationships...");

    try {
      // Test User has many Roles, Role has many Users
      const testOrg = await prisma.organization.create({
        data: {
          name: "Test Org ManyToMany",
          slug: "test-org-many-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      const testUser1 = await prisma.user.create({
        data: {
          name: "Test User 1",
          email: `many1${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const testUser2 = await prisma.user.create({
        data: {
          name: "Test User 2",
          email: `many2${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const testRole1 = await prisma.role.create({
        data: {
          name: "Test Role 1",
          description: "Test role 1",
          scope: "ORGANIZATION",
          organizationId: testOrg.id,
        },
      });

      const testRole2 = await prisma.role.create({
        data: {
          name: "Test Role 2",
          description: "Test role 2",
          scope: "ORGANIZATION",
          organizationId: testOrg.id,
        },
      });

      // Create many-to-many relationships
      const userRole1 = await prisma.userRole.create({
        data: {
          userId: testUser1.id,
          roleId: testRole1.id,
          organizationId: testOrg.id,
        },
      });

      const userRole2 = await prisma.userRole.create({
        data: {
          userId: testUser1.id,
          roleId: testRole2.id,
          organizationId: testOrg.id,
        },
      });

      const userRole3 = await prisma.userRole.create({
        data: {
          userId: testUser2.id,
          roleId: testRole1.id,
          organizationId: testOrg.id,
        },
      });

      // Test the many-to-many relationship from User side
      const user1WithRoles = await prisma.user.findUnique({
        where: { id: testUser1.id },
        include: {
          userRoles: {
            include: {
              role: true,
            },
          },
        },
      });

      // Test the many-to-many relationship from Role side
      const role1WithUsers = await prisma.role.findUnique({
        where: { id: testRole1.id },
        include: {
          userRoles: {
            include: {
              user: true,
            },
          },
        },
      });

      const user1HasCorrectRoles = user1WithRoles && user1WithRoles.userRoles.length === 2;
      const role1HasCorrectUsers = role1WithUsers && role1WithUsers.userRoles.length === 2;

      if (user1HasCorrectRoles && role1HasCorrectUsers) {
        this.addResult("Many-to-many Relationships", true, "User ↔ Role many-to-many relationship works correctly");
      } else {
        this.addResult("Many-to-many Relationships", false, "User ↔ Role many-to-many relationship failed");
      }

      // Cleanup
      await prisma.userRole.delete({ where: { id: userRole1.id } });
      await prisma.userRole.delete({ where: { id: userRole2.id } });
      await prisma.userRole.delete({ where: { id: userRole3.id } });
      await prisma.role.delete({ where: { id: testRole1.id } });
      await prisma.role.delete({ where: { id: testRole2.id } });
      await prisma.user.delete({ where: { id: testUser1.id } });
      await prisma.user.delete({ where: { id: testUser2.id } });
      await prisma.organization.delete({ where: { id: testOrg.id } });

    } catch (error) {
      this.addResult("Many-to-many Relationships", false, `Error: ${error}`);
    }
  }

  private async testBidirectionalRelationships(): Promise<void> {
    console.log("📋 Testing Bidirectional Relationships...");

    try {
      // Test Organization ↔ User bidirectional relationship
      const testOrg = await prisma.organization.create({
        data: {
          name: "Test Org Bidirectional",
          slug: "test-org-bi-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      const testUser = await prisma.user.create({
        data: {
          name: "Test User Bidirectional",
          email: `bi${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const testRole = await prisma.role.create({
        data: {
          name: "Test Role Bidirectional",
          description: "Test role for bidirectional test",
          scope: "ORGANIZATION",
          organizationId: testOrg.id,
        },
      });

      // Create UserRole to establish bidirectional relationship
      const userRole = await prisma.userRole.create({
        data: {
          userId: testUser.id,
          roleId: testRole.id,
          organizationId: testOrg.id,
        },
      });

      // Test bidirectional access from Organization side
      const orgWithUsers = await prisma.organization.findUnique({
        where: { id: testOrg.id },
        include: {
          userRoles: {
            include: {
              user: true,
              role: true,
            },
          },
        },
      });

      // Test bidirectional access from User side
      const userWithOrgs = await prisma.user.findUnique({
        where: { id: testUser.id },
        include: {
          userRoles: {
            include: {
              organization: true,
              role: true,
            },
          },
        },
      });

      const orgHasUser = orgWithUsers && orgWithUsers.userRoles.some(ur => ur.user.id === testUser.id);
      const userHasOrg = userWithOrgs && userWithOrgs.userRoles.some(ur => ur.organization.id === testOrg.id);

      if (orgHasUser && userHasOrg) {
        this.addResult("Bidirectional Relationships", true, "Organization ↔ User bidirectional relationship works correctly");
      } else {
        this.addResult("Bidirectional Relationships", false, "Organization ↔ User bidirectional relationship failed");
      }

      // Cleanup
      await prisma.userRole.delete({ where: { id: userRole.id } });
      await prisma.role.delete({ where: { id: testRole.id } });
      await prisma.user.delete({ where: { id: testUser.id } });
      await prisma.organization.delete({ where: { id: testOrg.id } });

    } catch (error) {
      this.addResult("Bidirectional Relationships", false, `Error: ${error}`);
    }
  }

  private async testCascadingRelationships(): Promise<void> {
    console.log("📋 Testing Cascading Relationships...");

    try {
      // Test Organization deletion cascades properly
      const testOrg = await prisma.organization.create({
        data: {
          name: "Test Org Cascade",
          slug: "test-org-cascade-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      const testUser = await prisma.user.create({
        data: {
          name: "Test User Cascade",
          email: `cascade${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const testRole = await prisma.role.create({
        data: {
          name: "Test Role Cascade",
          description: "Test role for cascade test",
          scope: "ORGANIZATION",
          organizationId: testOrg.id,
        },
      });

      const testTeam = await prisma.team.create({
        data: {
          name: "Test Team Cascade",
          description: "Test team for cascade test",
          organizationId: testOrg.id,
        },
      });

      // Create relationships that should cascade
      const userRole = await prisma.userRole.create({
        data: {
          userId: testUser.id,
          roleId: testRole.id,
          organizationId: testOrg.id,
        },
      });

      const invitation = await prisma.invitation.create({
        data: {
          organizationId: testOrg.id,
          teamId: testTeam.id,
          roleId: testRole.id,
          email: `invite${Date.now()}@example.com`,
          name: "Test Invite",
          invitedBy: testUser.id,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
        },
      });

      // Delete organization and check if related records are deleted
      await prisma.organization.delete({
        where: { id: testOrg.id },
      });

      // Check if cascading deletion worked
      const deletedUserRole = await prisma.userRole.findUnique({
        where: { id: userRole.id },
      });

      const deletedInvitation = await prisma.invitation.findUnique({
        where: { id: invitation.id },
      });

      const deletedRole = await prisma.role.findUnique({
        where: { id: testRole.id },
      });

      const deletedTeam = await prisma.team.findUnique({
        where: { id: testTeam.id },
      });

      // Note: User should still exist as it's not directly related to Organization
      const existingUser = await prisma.user.findUnique({
        where: { id: testUser.id },
      });

      const cascadeWorked = !deletedUserRole && !deletedInvitation && !deletedRole && !deletedTeam && !!existingUser;

      if (cascadeWorked) {
        this.addResult("Cascading Relationships", true, "Organization deletion cascades properly");
      } else {
        this.addResult("Cascading Relationships", false, "Organization deletion cascade failed");
      }

      // Cleanup remaining user
      if (existingUser) {
        await prisma.user.delete({ where: { id: testUser.id } });
      }

    } catch (error) {
      this.addResult("Cascading Relationships", false, `Error: ${error}`);
    }
  }

  private async testTenantIsolation(): Promise<void> {
    console.log("📋 Testing Tenant Isolation...");

    try {
      // Create two organizations
      const org1 = await prisma.organization.create({
        data: {
          name: "Test Org 1",
          slug: "test-org-1-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      const org2 = await prisma.organization.create({
        data: {
          name: "Test Org 2",
          slug: "test-org-2-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      // Create users for each organization
      const user1 = await prisma.user.create({
        data: {
          name: "Test User 1",
          email: `tenant1${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const user2 = await prisma.user.create({
        data: {
          name: "Test User 2",
          email: `tenant2${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      // Create roles for each organization
      const role1 = await prisma.role.create({
        data: {
          name: "Test Role 1",
          description: "Test role for org 1",
          scope: "ORGANIZATION",
          organizationId: org1.id,
        },
      });

      const role2 = await prisma.role.create({
        data: {
          name: "Test Role 2",
          description: "Test role for org 2",
          scope: "ORGANIZATION",
          organizationId: org2.id,
        },
      });

      // Create UserRole relationships
      const userRole1 = await prisma.userRole.create({
        data: {
          userId: user1.id,
          roleId: role1.id,
          organizationId: org1.id,
        },
      });

      const userRole2 = await prisma.userRole.create({
        data: {
          userId: user2.id,
          roleId: role2.id,
          organizationId: org2.id,
        },
      });

      // Test tenant isolation - user1 should only see org1 data
      const user1Orgs = await prisma.userRole.findMany({
        where: { userId: user1.id },
        include: {
          organization: true,
        },
      });

      const user2Orgs = await prisma.userRole.findMany({
        where: { userId: user2.id },
        include: {
          organization: true,
        },
      });

      // Test organization-specific queries
      const org1Roles = await prisma.role.findMany({
        where: { organizationId: org1.id },
      });

      const org2Roles = await prisma.role.findMany({
        where: { organizationId: org2.id },
      });

      const isolationCorrect =
        user1Orgs.length === 1 && user1Orgs[0].organization.id === org1.id &&
        user2Orgs.length === 1 && user2Orgs[0].organization.id === org2.id &&
        org1Roles.length === 1 && org1Roles[0].id === role1.id &&
        org2Roles.length === 1 && org2Roles[0].id === role2.id;

      if (isolationCorrect) {
        this.addResult("Tenant Isolation", true, "organizationId filters work correctly for tenant isolation");
      } else {
        this.addResult("Tenant Isolation", false, "Tenant isolation failed - cross-tenant data leakage detected");
      }

      // Cleanup
      await prisma.userRole.delete({ where: { id: userRole1.id } });
      await prisma.userRole.delete({ where: { id: userRole2.id } });
      await prisma.role.delete({ where: { id: role1.id } });
      await prisma.role.delete({ where: { id: role2.id } });
      await prisma.user.delete({ where: { id: user1.id } });
      await prisma.user.delete({ where: { id: user2.id } });
      await prisma.organization.delete({ where: { id: org1.id } });
      await prisma.organization.delete({ where: { id: org2.id } });

    } catch (error) {
      this.addResult("Tenant Isolation", false, `Error: ${error}`);
    }
  }

  private async testComplexCrossDomainQueries(): Promise<void> {
    console.log("📋 Testing Complex Cross-domain Queries...");

    try {
      // Create test data across multiple domains
      const testOrg = await prisma.organization.create({
        data: {
          name: "Test Org Complex",
          slug: "test-org-complex-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      const testUser = await prisma.user.create({
        data: {
          name: "Test User Complex",
          email: `complex${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const testRole = await prisma.role.create({
        data: {
          name: "Test Role Complex",
          description: "Test role for complex queries",
          scope: "ORGANIZATION",
          organizationId: testOrg.id,
        },
      });

      const testEvent = await prisma.auditEvent.create({
        data: {
          name: "Test Event Complex",
          description: "Test audit event for complex queries",
          category: "AUTHENTICATION",
          severity: "INFO",
        },
      });

      // Create relationships
      const userRole = await prisma.userRole.create({
        data: {
          userId: testUser.id,
          roleId: testRole.id,
          organizationId: testOrg.id,
        },
      });

      const auditLog = await prisma.auditLog.create({
        data: {
          eventId: testEvent.id,
          actorId: testUser.id,
          actorType: "USER",
          resourceType: "User",
          resourceId: testUser.id,
          action: "CREATE",
          description: "Test audit log for complex query",
          organizationId: testOrg.id,
        },
      });

      // Test complex query spanning multiple domains
      const complexQueryResult = await prisma.user.findMany({
        where: {
          userRoles: {
            some: {
              organization: {
                id: testOrg.id,
              },
            },
          },
        },
        include: {
          userRoles: {
            include: {
              organization: true,
              role: true,
            },
          },
          auditLogs: {
            include: {
              event: true,
              organization: true,
            },
          },
        },
      });

      // Test organization-centric complex query
      const orgComplexQuery = await prisma.organization.findUnique({
        where: { id: testOrg.id },
        include: {
          userRoles: {
            include: {
              user: true,
              role: true,
            },
          },
          auditLogs: {
            include: {
              event: true,
            },
          },
          roles: true,
        },
      });

      const complexQueryWorks = complexQueryResult.length > 0 &&
                               complexQueryResult[0].userRoles.length > 0 &&
                               complexQueryResult[0].auditLogs.length > 0;

      const orgComplexQueryWorks = orgComplexQuery &&
                                  orgComplexQuery.userRoles.length > 0 &&
                                  orgComplexQuery.auditLogs.length > 0;

      if (complexQueryWorks && orgComplexQueryWorks) {
        this.addResult("Complex Cross-domain Queries", true, "Complex queries spanning multiple domains work correctly");
      } else {
        this.addResult("Complex Cross-domain Queries", false, "Complex cross-domain queries failed");
      }

      // Cleanup
      await prisma.auditLog.delete({ where: { id: auditLog.id } });
      await prisma.userRole.delete({ where: { id: userRole.id } });
      await prisma.auditEvent.delete({ where: { id: testEvent.id } });
      await prisma.role.delete({ where: { id: testRole.id } });
      await prisma.user.delete({ where: { id: testUser.id } });
      await prisma.organization.delete({ where: { id: testOrg.id } });

    } catch (error) {
      this.addResult("Complex Cross-domain Queries", false, `Error: ${error}`);
    }
  }

  private async testEnumRelationships(): Promise<void> {
    console.log("📋 Testing Enum Relationships...");

    try {
      // Test enum usage across domains
      const testOrg = await prisma.organization.create({
        data: {
          name: "Test Org Enum",
          slug: "test-org-enum-" + Date.now(),
          subscriptionTier: "free",
          status: "ACTIVE",
        },
      });

      const testUser = await prisma.user.create({
        data: {
          name: "Test User Enum",
          email: `enum${Date.now()}@example.com`,
          emailVerified: true,
          status: "ACTIVE",
        },
      });

      const testRole = await prisma.role.create({
        data: {
          name: "Test Role Enum",
          description: "Test role for enum validation",
          scope: "ORGANIZATION",
          organizationId: testOrg.id,
        },
      });

      const testEvent = await prisma.auditEvent.create({
        data: {
          name: "Test Event Enum",
          description: "Test audit event for enum validation",
          category: "AUTHENTICATION",
          severity: "INFO",
        },
      });

      // Test enum constraints work correctly
      const userWithStatus = await prisma.user.findUnique({
        where: { id: testUser.id },
      });

      const orgWithStatus = await prisma.organization.findUnique({
        where: { id: testOrg.id },
      });

      const roleWithScope = await prisma.role.findUnique({
        where: { id: testRole.id },
      });

      const eventWithCategory = await prisma.auditEvent.findUnique({
        where: { id: testEvent.id },
      });

      const enumsWorkCorrectly =
        userWithStatus && userWithStatus.status === "ACTIVE" &&
        orgWithStatus && orgWithStatus.status === "ACTIVE" &&
        roleWithScope && roleWithScope.scope === "ORGANIZATION" &&
        eventWithCategory && eventWithCategory.category === "AUTHENTICATION";

      if (enumsWorkCorrectly) {
        this.addResult("Enum Relationships", true, "Enum relationships and constraints work correctly across domains");
      } else {
        this.addResult("Enum Relationships", false, "Enum relationships failed");
      }

      // Cleanup
      await prisma.auditEvent.delete({ where: { id: testEvent.id } });
      await prisma.role.delete({ where: { id: testRole.id } });
      await prisma.user.delete({ where: { id: testUser.id } });
      await prisma.organization.delete({ where: { id: testOrg.id } });

    } catch (error) {
      this.addResult("Enum Relationships", false, `Error: ${error}`);
    }
  }

  private async testRelationshipConflicts(): Promise<void> {
    console.log("📋 Testing Relationship Conflicts and Constraints...");

    try {
      const testOrg = await prisma.organization.create({
        data: {
          name: "Test Org Conflicts",
          slug: "test-org-conflicts-" + Date.now(),
          subscriptionTier: "free",
        },
      });

      const testUser = await prisma.user.create({
        data: {
          name: "Test User Conflicts",
          email: `conflicts${Date.now()}@example.com`,
          emailVerified: true,
        },
      });

      const testRole = await prisma.role.create({
        data: {
          name: "Test Role Conflicts",
          description: "Test role for conflicts test",
          scope: "ORGANIZATION",
          organizationId: testOrg.id,
        },
      });

      // Test unique constraints
      try {
        // Try to create duplicate UserRole (should fail)
        await prisma.userRole.create({
          data: {
            userId: testUser.id,
            roleId: testRole.id,
            organizationId: testOrg.id,
          },
        });

        // If we get here, try to create another duplicate to test constraint
        await prisma.userRole.create({
          data: {
            userId: testUser.id,
            roleId: testRole.id,
            organizationId: testOrg.id,
          },
        });

        this.addResult("Relationship Conflicts", false, "Unique constraint on UserRole failed - duplicates allowed");
      } catch (error: any) {
        if (error.code === "P2002") {
          this.addResult("Relationship Conflicts", true, "Unique constraints work correctly - prevented duplicate UserRole");
        } else {
          this.addResult("Relationship Conflicts", false, `Unexpected error: ${error}`);
        }
      }

      // Test foreign key constraints
      try {
        // Try to create UserRole with non-existent user (should fail)
        await prisma.userRole.create({
          data: {
            userId: "non-existent-user-id",
            roleId: testRole.id,
            organizationId: testOrg.id,
          },
        });

        this.addResult("Relationship Conflicts", false, "Foreign key constraint failed - allowed non-existent user");
      } catch (error: any) {
        if (error.code === "P2003") {
          this.addResult("Relationship Conflicts", true, "Foreign key constraints work correctly - prevented invalid user reference");
        } else {
          this.addResult("Relationship Conflicts", false, `Unexpected error: ${error}`);
        }
      }

      // Cleanup
      await prisma.role.delete({ where: { id: testRole.id } });
      await prisma.user.delete({ where: { id: testUser.id } });
      await prisma.organization.delete({ where: { id: testOrg.id } });

    } catch (error) {
      this.addResult("Relationship Conflicts", false, `Error: ${error}`);
    }
  }

  private addResult(test: string, passed: boolean, details: string, error?: string): void {
    this.results.push({
      test,
      passed,
      details,
      error,
    });

    const status = passed ? "✅" : "❌";
    console.log(`${status} ${test}: ${details}`);
    if (error) {
      console.log(`   Error: ${error}`);
    }
  }

  private printSummary(): void {
    console.log("\n" + "=".repeat(60));
    console.log("📊 RELATIONSHIP VALIDATION SUMMARY");
    console.log("=".repeat(60));

    const passed = this.results.filter(r => r.passed).length;
    const total = this.results.length;
    const failed = total - passed;

    console.log(`Total Tests: ${total}`);
    console.log(`Passed: ${passed} ✅`);
    console.log(`Failed: ${failed} ❌`);

    if (failed > 0) {
      console.log("\n❌ FAILED TESTS:");
      this.results.filter(r => !r.passed).forEach(result => {
        console.log(`- ${result.test}: ${result.details}`);
        if (result.error) {
          console.log(`  Error: ${result.error}`);
        }
      });
    }

    console.log("\n" + "=".repeat(60));

    if (failed === 0) {
      console.log("🎉 All relationship tests passed! Cross-domain relationships are working correctly.");
    } else {
      console.log("⚠️  Some relationship tests failed. Please review the issues above.");
    }
  }
}

// Run the tests
async function main() {
  const validator = new RelationshipValidator();
  await validator.runAllTests();
}

main().catch(console.error);