import { TRPCError } from "@trpc/server";
import z from "zod";
import prisma from "../db";
import { router, adminProcedure, protectedProcedure, withAudit } from "../lib/trpc";
import { auditLog } from "../lib/audit";

// Input validation schemas
const createThemeSchema = z.object({
  name: z.string().min(1, "Theme name is required"),
  description: z.string().optional(),
  config: z.record(z.any()),
  cssVariables: z.record(z.any()).optional(),
  componentOverrides: z.record(z.any()).optional(),
  layoutSettings: z.record(z.any()).optional(),
  typographySettings: z.record(z.any()).optional(),
  colorPalette: z.record(z.any()).optional(),
  parentThemeId: z.string().optional(),
  tags: z.array(z.string()).optional(),
  isDefault: z.boolean().default(false),
  isPublic: z.boolean().default(false),
});

const updateThemeSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  description: z.string().optional(),
  config: z.record(z.any()).optional(),
  cssVariables: z.record(z.any()).optional(),
  componentOverrides: z.record(z.any()).optional(),
  layoutSettings: z.record(z.any()).optional(),
  typographySettings: z.record(z.any()).optional(),
  colorPalette: z.record(z.any()).optional(),
  version: z.string().optional(),
  tags: z.array(z.string()).optional(),
  isDefault: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED", "DEPRECATED"]).optional(),
});

const createThemeVariationSchema = z.object({
  themeId: z.string(),
  name: z.string().min(1, "Variation name is required"),
  description: z.string().optional(),
  variantType: z.enum(["COLOR", "LAYOUT", "TYPOGRAPHY", "COMPONENT", "FULL_THEME"]).default("COLOR"),
  config: z.record(z.any()),
  previewImageUrl: z.string().optional(),
  isControl: z.boolean().default(false),
  trafficSplit: z.number().min(0).max(100).default(50),
});

const createCustomDomainSchema = z.object({
  domain: z.string().min(1, "Domain is required"),
  subdomain: z.string().optional(),
  environment: z.enum(["PRODUCTION", "STAGING", "DEVELOPMENT", "SANDBOX"]).default("PRODUCTION"),
  isPrimary: z.boolean().default(false),
  notes: z.string().optional(),
});

const updateCustomDomainSchema = z.object({
  id: z.string(),
  domain: z.string().optional(),
  subdomain: z.string().optional(),
  environment: z.enum(["PRODUCTION", "STAGING", "DEVELOPMENT", "SANDBOX"]).optional(),
  isPrimary: z.boolean().optional(),
  status: z.enum(["PENDING_VERIFICATION", "VERIFIED", "ACTIVE", "SUSPENDED", "DELETED"]).optional(),
  notes: z.string().optional(),
});

const createBrandingAssetSchema = z.object({
  name: z.string().min(1, "Asset name is required"),
  type: z.enum([
    "LOGO", "FAVICON", "ICON", "BRAND_GUIDELINES",
    "COLOR_PALETTE", "TYPOGRAPHY", "TEMPLATE",
    "MASCOT", "PATTERN", "PHOTOGRAPHY"
  ]),
  category: z.string().optional(),
  url: z.string().min(1, "Asset URL is required"),
  fileName: z.string().min(1, "File name is required"),
  fileSize: z.number().min(1, "File size must be greater than 0"),
  mimeType: z.string().min(1, "MIME type is required"),
  width: z.number().optional(),
  height: z.number().optional(),
  format: z.string().optional(),
  quality: z.number().optional(),
  brandGuidelines: z.record(z.any()).optional(),
  usageRestrictions: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
});

const updateBrandingAssetSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  category: z.string().optional(),
  brandGuidelines: z.record(z.any()).optional(),
  usageRestrictions: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  approvalStatus: z.enum(["PENDING", "APPROVED", "REJECTED", "REQUIRES_CHANGES"]).optional(),
  rejectionReason: z.string().optional(),
});

const updateMobileAppBrandingSchema = z.object({
  id: z.string(),
  appStoreName: z.string().optional(),
  appStoreDescription: z.string().optional(),
  appStoreKeywords: z.array(z.string()).optional(),
  appStoreCategory: z.string().optional(),
  appStoreSubcategory: z.string().optional(),
  iosAppIconUrl: z.string().optional(),
  androidAppIconUrl: z.string().optional(),
  iosIconSet: z.record(z.any()).optional(),
  androidIconSet: z.record(z.any()).optional(),
  iosSplashScreenUrl: z.string().optional(),
  androidSplashScreenUrl: z.string().optional(),
  splashScreenConfig: z.record(z.any()).optional(),
  primaryColor: z.string().optional(),
  secondaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  statusBarStyle: z.string().optional(),
  navigationBarStyle: z.string().optional(),
  pushNotificationIconUrl: z.string().optional(),
  pushNotificationConfig: z.record(z.any()).optional(),
  customUrlScheme: z.string().optional(),
  associatedDomains: z.array(z.string()).optional(),
  appStoreScreenshots: z.record(z.any()).optional(),
  appStorePreviewVideo: z.string().optional(),
  approvalStatus: z.enum(["PENDING", "APPROVED", "REJECTED", "REQUIRES_CHANGES"]).optional(),
  rejectionReason: z.string().optional(),
});

const updateWhitelabelSettingsSchema = z.object({
  id: z.string(),
  enableCustomDomain: z.boolean().optional(),
  enableMobileBranding: z.boolean().optional(),
  enableThemeInheritance: z.boolean().optional(),
  enableABTesting: z.boolean().optional(),
  features: z.record(z.any()).optional(),
  maxThemes: z.number().optional(),
  maxDomains: z.number().optional(),
  maxAssets: z.number().optional(),
  maxStorage: z.number().optional(),
  cdnConfig: z.record(z.any()).optional(),
  sslConfig: z.record(z.any()).optional(),
  assetOptimization: z.record(z.any()).optional(),
});

export const whitelabelingRouter = router({
  // Theme Management
  themes: router({
    // Get all themes for organization
    getAll: protectedProcedure
      .input(z.object({
        organizationId: z.string(),
        includeVariations: z.boolean().default(false),
        includeAnalytics: z.boolean().default(false),
        status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED", "DEPRECATED"]).optional(),
      }))
      .use(withAudit("whitelabeling.themes.getAll", "ORGANIZATION_MANAGEMENT"))
      .query(async ({ ctx, input }) => {
        const { organizationId, includeVariations, includeAnalytics, status } = input;

        const themes = await prisma.theme.findMany({
          where: {
            organizationId,
            ...(status && { status }),
          },
          include: {
            variations: includeVariations,
            analytics: includeAnalytics,
            assets: true,
            parentTheme: true,
            childThemes: true,
          },
          orderBy: [
            { isDefault: "desc" },
            { createdAt: "desc" },
          ],
        });

        return themes;
      }),

    // Get theme by ID
    getById: protectedProcedure
      .input(z.object({ id: z.string() }))
      .use(withAudit("whitelabeling.themes.getById", "ORGANIZATION_MANAGEMENT"))
      .query(async ({ ctx, input }) => {
        const theme = await prisma.theme.findUnique({
          where: { id: input.id },
          include: {
            variations: true,
            analytics: true,
            assets: true,
            parentTheme: true,
            childThemes: true,
          },
        });

        if (!theme) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Theme not found",
          });
        }

        return theme;
      }),

    // Create theme
    create: adminProcedure
      .input(createThemeSchema)
      .use(withAudit("whitelabeling.themes.create", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const {
          name,
          description,
          config,
          cssVariables,
          componentOverrides,
          layoutSettings,
          typographySettings,
          colorPalette,
          parentThemeId,
          tags,
          isDefault,
          isPublic,
        } = input;

        // If setting as default, unset other default themes
        if (isDefault) {
          await prisma.theme.updateMany({
            where: { organizationId: ctx.session.organizationId, isDefault: true },
            data: { isDefault: false },
          });
        }

        const theme = await prisma.theme.create({
          data: {
            organizationId: ctx.session.organizationId,
            name,
            description,
            config,
            cssVariables,
            componentOverrides,
            layoutSettings,
            typographySettings,
            colorPalette,
            parentThemeId,
            tags,
            isDefault,
            isPublic,
            status: "DRAFT",
            isActive: true,
            isSystem: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          include: {
            variations: true,
            analytics: true,
            assets: true,
            parentTheme: true,
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "theme.created",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Theme",
          resourceId: theme.id,
          action: "CREATE",
          description: `Theme ${theme.name} created`,
          details: { organizationId: ctx.session.organizationId },
        });

        return theme;
      }),

    // Update theme
    update: adminProcedure
      .input(updateThemeSchema)
      .use(withAudit("whitelabeling.themes.update", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const {
          id,
          name,
          description,
          config,
          cssVariables,
          componentOverrides,
          layoutSettings,
          typographySettings,
          colorPalette,
          version,
          tags,
          isDefault,
          isPublic,
          status,
        } = input;

        // Check if theme exists
        const existingTheme = await prisma.theme.findUnique({
          where: { id },
        });

        if (!existingTheme) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Theme not found",
          });
        }

        // If setting as default, unset other default themes
        if (isDefault) {
          await prisma.theme.updateMany({
            where: {
              organizationId: ctx.session.organizationId,
              isDefault: true,
              id: { not: id }
            },
            data: { isDefault: false },
          });
        }

        const updatedTheme = await prisma.theme.update({
          where: { id },
          data: {
            ...(name && { name }),
            ...(description && { description }),
            ...(config && { config }),
            ...(cssVariables && { cssVariables }),
            ...(componentOverrides && { componentOverrides }),
            ...(layoutSettings && { layoutSettings }),
            ...(typographySettings && { typographySettings }),
            ...(colorPalette && { colorPalette }),
            ...(version && { version }),
            ...(tags && { tags }),
            ...(isDefault !== undefined && { isDefault }),
            ...(isPublic !== undefined && { isPublic }),
            ...(status && { status }),
            updatedAt: new Date(),
          },
          include: {
            variations: true,
            analytics: true,
            assets: true,
            parentTheme: true,
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "theme.updated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Theme",
          resourceId: updatedTheme.id,
          action: "UPDATE",
          description: `Theme ${updatedTheme.name} updated`,
          details: { changes: { name, status } },
        });

        return updatedTheme;
      }),

    // Delete theme
    delete: adminProcedure
      .input(z.object({ id: z.string() }))
      .use(withAudit("whitelabeling.themes.delete", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id } = input;

        // Check if theme exists
        const theme = await prisma.theme.findUnique({
          where: { id },
        });

        if (!theme) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Theme not found",
          });
        }

        // Soft delete theme
        const deletedTheme = await prisma.theme.update({
          where: { id },
          data: {
            status: "ARCHIVED",
            isActive: false,
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "theme.deleted",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Theme",
          resourceId: deletedTheme.id,
          action: "DELETE",
          description: `Theme ${deletedTheme.name} archived`,
        });

        return deletedTheme;
      }),

    // Publish theme
    publish: adminProcedure
      .input(z.object({ id: z.string() }))
      .use(withAudit("whitelabeling.themes.publish", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id } = input;

        const theme = await prisma.theme.update({
          where: { id },
          data: {
            status: "PUBLISHED",
            publishedAt: new Date(),
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "theme.published",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "Theme",
          resourceId: theme.id,
          action: "UPDATE",
          description: `Theme ${theme.name} published`,
        });

        return theme;
      }),
  }),

  // Theme Variations
  themeVariations: router({
    // Create theme variation
    create: adminProcedure
      .input(createThemeVariationSchema)
      .use(withAudit("whitelabeling.themeVariations.create", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const {
          themeId,
          name,
          description,
          variantType,
          config,
          previewImageUrl,
          isControl,
          trafficSplit,
        } = input;

        const variation = await prisma.themeVariation.create({
          data: {
            themeId,
            name,
            description,
            variantType,
            config,
            previewImageUrl,
            isControl,
            trafficSplit,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "theme_variation.created",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "ThemeVariation",
          resourceId: variation.id,
          action: "CREATE",
          description: `Theme variation ${variation.name} created`,
        });

        return variation;
      }),

    // Update theme variation
    update: adminProcedure
      .input(z.object({
        id: z.string(),
        name: z.string().optional(),
        description: z.string().optional(),
        config: z.record(z.any()).optional(),
        previewImageUrl: z.string().optional(),
        isControl: z.boolean().optional(),
        trafficSplit: z.number().min(0).max(100).optional(),
        isActive: z.boolean().optional(),
      }))
      .use(withAudit("whitelabeling.themeVariations.update", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id, ...updateData } = input;

        const variation = await prisma.themeVariation.update({
          where: { id },
          data: {
            ...updateData,
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "theme_variation.updated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "ThemeVariation",
          resourceId: variation.id,
          action: "UPDATE",
          description: `Theme variation ${variation.name} updated`,
        });

        return variation;
      }),
  }),

  // Custom Domain Management
  customDomains: router({
    // Get all custom domains
    getAll: adminProcedure
      .input(z.object({
        organizationId: z.string(),
        environment: z.enum(["PRODUCTION", "STAGING", "DEVELOPMENT", "SANDBOX"]).optional(),
        status: z.enum(["PENDING_VERIFICATION", "VERIFIED", "ACTIVE", "SUSPENDED", "DELETED"]).optional(),
      }))
      .use(withAudit("whitelabeling.customDomains.getAll", "ORGANIZATION_MANAGEMENT"))
      .query(async ({ ctx, input }) => {
        const { organizationId, environment, status } = input;

        const domains = await prisma.customDomain.findMany({
          where: {
            organizationId,
            ...(environment && { environment }),
            ...(status && { status }),
          },
          include: {
            sslCertificates: true,
            domainAnalytics: true,
          },
          orderBy: { createdAt: "desc" },
        });

        return domains;
      }),

    // Create custom domain
    create: adminProcedure
      .input(createCustomDomainSchema)
      .use(withAudit("whitelabeling.customDomains.create", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { domain, subdomain, environment, isPrimary, notes } = input;

        // Check if domain already exists
        const existingDomain = await prisma.customDomain.findFirst({
          where: { domain },
        });

        if (existingDomain) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Domain already exists",
          });
        }

        // If setting as primary, unset other primary domains
        if (isPrimary) {
          await prisma.customDomain.updateMany({
            where: {
              organizationId: ctx.session.organizationId,
              isPrimary: true
            },
            data: { isPrimary: false },
          });
        }

        const customDomain = await prisma.customDomain.create({
          data: {
            organizationId: ctx.session.organizationId,
            domain,
            subdomain,
            environment,
            isPrimary,
            notes,
            status: "PENDING_VERIFICATION",
            isActive: false,
            isVerified: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          include: {
            sslCertificates: true,
            domainAnalytics: true,
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "custom_domain.created",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "CustomDomain",
          resourceId: customDomain.id,
          action: "CREATE",
          description: `Custom domain ${customDomain.domain} created`,
        });

        return customDomain;
      }),

    // Update custom domain
    update: adminProcedure
      .input(updateCustomDomainSchema)
      .use(withAudit("whitelabeling.customDomains.update", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id, domain, subdomain, environment, isPrimary, status, notes } = input;

        // Check if domain exists
        const existingDomain = await prisma.customDomain.findUnique({
          where: { id },
        });

        if (!existingDomain) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Custom domain not found",
          });
        }

        // If setting as primary, unset other primary domains
        if (isPrimary) {
          await prisma.customDomain.updateMany({
            where: {
              organizationId: ctx.session.organizationId,
              isPrimary: true,
              id: { not: id }
            },
            data: { isPrimary: false },
          });
        }

        const updatedDomain = await prisma.customDomain.update({
          where: { id },
          data: {
            ...(domain && { domain }),
            ...(subdomain && { subdomain }),
            ...(environment && { environment }),
            ...(isPrimary !== undefined && { isPrimary }),
            ...(status && { status }),
            ...(notes && { notes }),
            updatedAt: new Date(),
          },
          include: {
            sslCertificates: true,
            domainAnalytics: true,
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "custom_domain.updated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "CustomDomain",
          resourceId: updatedDomain.id,
          action: "UPDATE",
          description: `Custom domain ${updatedDomain.domain} updated`,
        });

        return updatedDomain;
      }),

    // Verify domain
    verify: adminProcedure
      .input(z.object({ id: z.string() }))
      .use(withAudit("whitelabeling.customDomains.verify", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id } = input;

        const domain = await prisma.customDomain.update({
          where: { id },
          data: {
            isVerified: true,
            verifiedAt: new Date(),
            status: "VERIFIED",
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "custom_domain.verified",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "CustomDomain",
          resourceId: domain.id,
          action: "UPDATE",
          description: `Custom domain ${domain.domain} verified`,
        });

        return domain;
      }),

    // Activate domain
    activate: adminProcedure
      .input(z.object({ id: z.string() }))
      .use(withAudit("whitelabeling.customDomains.activate", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id } = input;

        const domain = await prisma.customDomain.update({
          where: { id },
          data: {
            status: "ACTIVE",
            isActive: true,
            activatedAt: new Date(),
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "custom_domain.activated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "CustomDomain",
          resourceId: domain.id,
          action: "UPDATE",
          description: `Custom domain ${domain.domain} activated`,
        });

        return domain;
      }),
  }),

  // Branding Assets
  brandingAssets: router({
    // Get all branding assets
    getAll: adminProcedure
      .input(z.object({
        organizationId: z.string(),
        type: z.enum([
          "LOGO", "FAVICON", "ICON", "BRAND_GUIDELINES",
          "COLOR_PALETTE", "TYPOGRAPHY", "TEMPLATE",
          "MASCOT", "PATTERN", "PHOTOGRAPHY"
        ]).optional(),
        approvalStatus: z.enum(["PENDING", "APPROVED", "REJECTED", "REQUIRES_CHANGES"]).optional(),
      }))
      .use(withAudit("whitelabeling.brandingAssets.getAll", "ORGANIZATION_MANAGEMENT"))
      .query(async ({ ctx, input }) => {
        const { organizationId, type, approvalStatus } = input;

        const assets = await prisma.brandingAsset.findMany({
          where: {
            organizationId,
            ...(type && { type }),
            ...(approvalStatus && { approvalStatus }),
          },
          orderBy: { createdAt: "desc" },
        });

        return assets;
      }),

    // Create branding asset
    create: adminProcedure
      .input(createBrandingAssetSchema)
      .use(withAudit("whitelabeling.brandingAssets.create", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const {
          name,
          type,
          category,
          url,
          fileName,
          fileSize,
          mimeType,
          width,
          height,
          format,
          quality,
          brandGuidelines,
          usageRestrictions,
          tags,
        } = input;

        const asset = await prisma.brandingAsset.create({
          data: {
            organizationId: ctx.session.organizationId,
            name,
            type,
            category,
            url,
            fileName,
            fileSize,
            mimeType,
            width,
            height,
            format,
            quality,
            brandGuidelines,
            usageRestrictions,
            tags,
            isActive: true,
            isApproved: false,
            approvalStatus: "PENDING",
            createdAt: new Date(),
            updatedAt: new Date(),
            uploadedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "branding_asset.created",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "BrandingAsset",
          resourceId: asset.id,
          action: "CREATE",
          description: `Branding asset ${asset.name} uploaded`,
        });

        return asset;
      }),

    // Update branding asset
    update: adminProcedure
      .input(updateBrandingAssetSchema)
      .use(withAudit("whitelabeling.brandingAssets.update", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id, ...updateData } = input;

        const asset = await prisma.brandingAsset.update({
          where: { id },
          data: {
            ...updateData,
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "branding_asset.updated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "BrandingAsset",
          resourceId: asset.id,
          action: "UPDATE",
          description: `Branding asset ${asset.name} updated`,
        });

        return asset;
      }),

    // Approve branding asset
    approve: adminProcedure
      .input(z.object({
        id: z.string(),
        approvedBy: z.string(),
        rejectionReason: z.string().optional(),
      }))
      .use(withAudit("whitelabeling.brandingAssets.approve", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id, approvedBy, rejectionReason } = input;

        const asset = await prisma.brandingAsset.update({
          where: { id },
          data: {
            approvalStatus: rejectionReason ? "REJECTED" : "APPROVED",
            approvedBy,
            approvedAt: new Date(),
            rejectionReason: rejectionReason || null,
            isApproved: !rejectionReason,
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "branding_asset.approved",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "BrandingAsset",
          resourceId: asset.id,
          action: "UPDATE",
          description: `Branding asset ${asset.name} ${asset.approvalStatus.toLowerCase()}`,
        });

        return asset;
      }),
  }),

  // Mobile App Branding
  mobileAppBranding: router({
    // Get mobile app branding
    get: adminProcedure
      .input(z.object({ organizationId: z.string() }))
      .use(withAudit("whitelabeling.mobileAppBranding.get", "ORGANIZATION_MANAGEMENT"))
      .query(async ({ ctx, input }) => {
        const { organizationId } = input;

        const branding = await prisma.mobileAppBranding.findUnique({
          where: { organizationId },
        });

        return branding;
      }),

    // Update mobile app branding
    update: adminProcedure
      .input(updateMobileAppBrandingSchema)
      .use(withAudit("whitelabeling.mobileAppBranding.update", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id, ...updateData } = input;

        const branding = await prisma.mobileAppBranding.upsert({
          where: { organizationId: ctx.session.organizationId },
          update: {
            ...updateData,
            updatedAt: new Date(),
          },
          create: {
            organizationId: ctx.session.organizationId,
            ...updateData,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "mobile_app_branding.updated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "MobileAppBranding",
          resourceId: branding.id,
          action: "UPDATE",
          description: "Mobile app branding updated",
        });

        return branding;
      }),

    // Submit for approval
    submitForApproval: adminProcedure
      .input(z.object({ id: z.string() }))
      .use(withAudit("whitelabeling.mobileAppBranding.submit", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id } = input;

        const branding = await prisma.mobileAppBranding.update({
          where: { id },
          data: {
            approvalStatus: "PENDING",
            submittedAt: new Date(),
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "mobile_app_branding.submitted",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "MobileAppBranding",
          resourceId: branding.id,
          action: "UPDATE",
          description: "Mobile app branding submitted for approval",
        });

        return branding;
      }),
  }),

  // Whitelabel Settings
  settings: router({
    // Get whitelabel settings
    get: adminProcedure
      .input(z.object({ organizationId: z.string() }))
      .use(withAudit("whitelabeling.settings.get", "ORGANIZATION_MANAGEMENT"))
      .query(async ({ ctx, input }) => {
        const { organizationId } = input;

        const settings = await prisma.whitelabelSettings.findUnique({
          where: { organizationId },
        });

        return settings;
      }),

    // Update whitelabel settings
    update: adminProcedure
      .input(updateWhitelabelSettingsSchema)
      .use(withAudit("whitelabeling.settings.update", "ORGANIZATION_MANAGEMENT"))
      .mutation(async ({ ctx, input }) => {
        const { id, ...updateData } = input;

        const settings = await prisma.whitelabelSettings.upsert({
          where: { organizationId: ctx.session.organizationId },
          update: {
            ...updateData,
            updatedAt: new Date(),
          },
          create: {
            organizationId: ctx.session.organizationId,
            ...updateData,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

        // Audit log
        await auditLog({
          prisma: ctx.prisma,
          eventName: "whitelabel_settings.updated",
          category: "ORGANIZATION_MANAGEMENT",
          actorId: ctx.session.user.id,
          resourceType: "WhitelabelSettings",
          resourceId: settings.id,
          action: "UPDATE",
          description: "Whitelabel settings updated",
        });

        return settings;
      }),
  }),
});

export type WhitelabelingRouter = typeof whitelabelingRouter;