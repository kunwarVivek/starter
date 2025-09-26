import { EventEmitter } from 'events';
import { ThemeEngine, ThemeConfig, GeneratedCSS } from './theme-engine';
import { TRPCError } from '@trpc/server';

export interface PreviewSession {
  id: string;
  organizationId: string;
  themeId: string;
  userId: string;
  config: ThemeConfig;
  options: PreviewOptions;
  createdAt: Date;
  lastActivity: Date;
  isActive: boolean;
}

export interface PreviewOptions {
  includeComponents?: boolean;
  includeLayout?: boolean;
  includeTypography?: boolean;
  variationId?: string;
  width?: number;
  height?: number;
  deviceType?: 'desktop' | 'tablet' | 'mobile';
  colorBlindMode?: boolean;
  highContrast?: boolean;
}

export interface PreviewUpdate {
  type: 'theme' | 'variation' | 'settings' | 'css';
  data: any;
  timestamp: Date;
}

export class ThemePreviewService extends EventEmitter {
  private static instance: ThemePreviewService;
  private sessions = new Map<string, PreviewSession>();
  private themeEngine = ThemeEngine.getInstance();
  private readonly SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes
  private readonly CLEANUP_INTERVAL = 5 * 60 * 1000; // 5 minutes

  constructor() {
    super();
    this.startCleanupTimer();
  }

  static getInstance(): ThemePreviewService {
    if (!ThemePreviewService.instance) {
      ThemePreviewService.instance = new ThemePreviewService();
    }
    return ThemePreviewService.instance;
  }

  /**
   * Create a new preview session
   */
  async createPreviewSession(
    organizationId: string,
    themeId: string,
    userId: string,
    initialConfig: Partial<ThemeConfig>,
    options: PreviewOptions = {}
  ): Promise<PreviewSession> {
    const sessionId = this.generateSessionId();
    const session: PreviewSession = {
      id: sessionId,
      organizationId,
      themeId,
      userId,
      config: {
        id: themeId,
        name: initialConfig.name || 'Preview Theme',
        version: initialConfig.version || '1.0.0',
        config: initialConfig.config || {},
        cssVariables: initialConfig.cssVariables || {},
        componentOverrides: initialConfig.componentOverrides || {},
        layoutSettings: initialConfig.layoutSettings || {},
        typographySettings: initialConfig.typographySettings || {},
        colorPalette: initialConfig.colorPalette || {},
        parentThemeId: initialConfig.parentThemeId,
        variations: initialConfig.variations || [],
        assets: initialConfig.assets || [],
      },
      options: {
        includeComponents: true,
        includeLayout: true,
        includeTypography: true,
        deviceType: 'desktop',
        ...options,
      },
      createdAt: new Date(),
      lastActivity: new Date(),
      isActive: true,
    };

    this.sessions.set(sessionId, session);
    this.emit('sessionCreated', session);

    return session;
  }

  /**
   * Get preview session
   */
  getPreviewSession(sessionId: string): PreviewSession | null {
    const session = this.sessions.get(sessionId);
    if (session && session.isActive) {
      session.lastActivity = new Date();
      return session;
    }
    return null;
  }

  /**
   * Update preview session
   */
  async updatePreviewSession(
    sessionId: string,
    updates: Partial<ThemeConfig>,
    options?: Partial<PreviewOptions>
  ): Promise<PreviewSession> {
    const session = this.sessions.get(sessionId);
    if (!session || !session.isActive) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Preview session not found or expired',
      });
    }

    // Update config
    Object.assign(session.config, updates);

    // Update options
    if (options) {
      Object.assign(session.options, options);
    }

    session.lastActivity = new Date();
    this.sessions.set(sessionId, session);

    // Generate updated CSS
    const css = await this.themeEngine.generateThemeCSS(session.config, session.options);

    // Emit update event
    this.emit('sessionUpdated', {
      sessionId,
      session,
      css,
      timestamp: new Date(),
    });

    return session;
  }

  /**
   * Generate preview CSS for session
   */
  async generatePreviewCSS(sessionId: string): Promise<GeneratedCSS> {
    const session = this.getPreviewSession(sessionId);
    if (!session) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Preview session not found',
      });
    }

    return await this.themeEngine.generateThemeCSS(session.config, {
      ...session.options,
      previewMode: true,
    });
  }

  /**
   * Apply theme variation to preview
   */
  async applyVariation(
    sessionId: string,
    variationId: string
  ): Promise<GeneratedCSS> {
    const session = this.getPreviewSession(sessionId);
    if (!session) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Preview session not found',
      });
    }

    session.options.variationId = variationId;
    session.lastActivity = new Date();

    const css = await this.themeEngine.generateThemeCSS(session.config, {
      ...session.options,
      previewMode: true,
    });

    this.emit('variationApplied', {
      sessionId,
      session,
      variationId,
      css,
      timestamp: new Date(),
    });

    return css;
  }

  /**
   * Update preview settings
   */
  async updatePreviewSettings(
    sessionId: string,
    settings: Partial<PreviewOptions>
  ): Promise<PreviewSession> {
    const session = this.getPreviewSession(sessionId);
    if (!session) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'Preview session not found',
      });
    }

    Object.assign(session.options, settings);
    session.lastActivity = new Date();
    this.sessions.set(sessionId, session);

    this.emit('settingsUpdated', {
      sessionId,
      session,
      settings,
      timestamp: new Date(),
    });

    return session;
  }

  /**
   * Close preview session
   */
  closePreviewSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.isActive = false;
      this.sessions.set(sessionId, session);

      this.emit('sessionClosed', {
        sessionId,
        session,
        timestamp: new Date(),
      });

      return true;
    }
    return false;
  }

  /**
   * Get all active sessions for organization
   */
  getActiveSessions(organizationId: string): PreviewSession[] {
    return Array.from(this.sessions.values())
      .filter(session =>
        session.organizationId === organizationId &&
        session.isActive &&
        (Date.now() - session.lastActivity.getTime()) < this.SESSION_TIMEOUT
      );
  }

  /**
   * Get all active sessions for user
   */
  getUserSessions(userId: string): PreviewSession[] {
    return Array.from(this.sessions.values())
      .filter(session =>
        session.userId === userId &&
        session.isActive &&
        (Date.now() - session.lastActivity.getTime()) < this.SESSION_TIMEOUT
      );
  }

  /**
   * Clean up expired sessions
   */
  private cleanupExpiredSessions(): void {
    const now = Date.now();
    const toDelete: string[] = [];

    for (const [sessionId, session] of this.sessions.entries()) {
      if (
        !session.isActive ||
        (now - session.lastActivity.getTime()) > this.SESSION_TIMEOUT
      ) {
        toDelete.push(sessionId);
      }
    }

    toDelete.forEach(sessionId => {
      const session = this.sessions.get(sessionId);
      if (session) {
        this.emit('sessionExpired', {
          sessionId,
          session,
          timestamp: new Date(),
        });
      }
      this.sessions.delete(sessionId);
    });

    if (toDelete.length > 0) {
      console.log(`Cleaned up ${toDelete.length} expired preview sessions`);
    }
  }

  /**
   * Start cleanup timer
   */
  private startCleanupTimer(): void {
    setInterval(() => {
      this.cleanupExpiredSessions();
    }, this.CLEANUP_INTERVAL);
  }

  /**
   * Generate unique session ID
   */
  private generateSessionId(): string {
    return `preview_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get preview statistics
   */
  getPreviewStats(): {
    totalSessions: number;
    activeSessions: number;
    expiredSessions: number;
    sessionsByOrganization: Record<string, number>;
  } {
    const now = Date.now();
    let activeSessions = 0;
    let expiredSessions = 0;
    const sessionsByOrganization: Record<string, number> = {};

    for (const session of this.sessions.values()) {
      sessionsByOrganization[session.organizationId] =
        (sessionsByOrganization[session.organizationId] || 0) + 1;

      if (session.isActive && (now - session.lastActivity.getTime()) < this.SESSION_TIMEOUT) {
        activeSessions++;
      } else {
        expiredSessions++;
      }
    }

    return {
      totalSessions: this.sessions.size,
      activeSessions,
      expiredSessions,
      sessionsByOrganization,
    };
  }
}

// WebSocket event types for real-time preview
export const PREVIEW_EVENTS = {
  SESSION_CREATED: 'preview:session_created',
  SESSION_UPDATED: 'preview:session_updated',
  SESSION_CLOSED: 'preview:session_closed',
  SESSION_EXPIRED: 'preview:session_expired',
  VARIATION_APPLIED: 'preview:variation_applied',
  SETTINGS_UPDATED: 'preview:settings_updated',
  CSS_GENERATED: 'preview:css_generated',
  ERROR: 'preview:error',
} as const;

export type PreviewEventType = typeof PREVIEW_EVENTS[keyof typeof PREVIEW_EVENTS];

export default ThemePreviewService;