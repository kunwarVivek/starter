import { Theme, ThemeVariation, ThemeAsset } from "../db";
import { TRPCError } from "@trpc/server";

export interface ThemeConfig {
  id: string;
  name: string;
  version: string;
  config: Record<string, any>;
  cssVariables?: Record<string, any>;
  componentOverrides?: Record<string, any>;
  layoutSettings?: Record<string, any>;
  typographySettings?: Record<string, any>;
  colorPalette?: Record<string, any>;
  parentThemeId?: string;
  variations?: ThemeVariation[];
  assets?: ThemeAsset[];
}

export interface GeneratedCSS {
  css: string;
  variables: Record<string, string>;
  components: Record<string, string>;
  metadata: {
    themeId: string;
    version: string;
    generatedAt: Date;
    cacheKey: string;
  };
}

export class ThemeEngine {
  private static instance: ThemeEngine;
  private cache = new Map<string, GeneratedCSS>();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  static getInstance(): ThemeEngine {
    if (!ThemeEngine.instance) {
      ThemeEngine.instance = new ThemeEngine();
    }
    return ThemeEngine.instance;
  }

  /**
   * Generate CSS for a theme with real-time preview support
   */
  async generateThemeCSS(
    themeConfig: ThemeConfig,
    options: {
      includeComponents?: boolean;
      includeLayout?: boolean;
      includeTypography?: boolean;
      previewMode?: boolean;
      variationId?: string;
    } = {}
  ): Promise<GeneratedCSS> {
    const {
      includeComponents = true,
      includeLayout = true,
      includeTypography = true,
      previewMode = false,
      variationId
    } = options;

    // Check cache first
    const cacheKey = this.generateCacheKey(themeConfig, options);
    const cached = this.cache.get(cacheKey);
    if (cached && !previewMode) {
      return cached;
    }

    try {
      const css = await this.buildThemeCSS(themeConfig, options);
      const generatedCSS: GeneratedCSS = {
        css,
        variables: themeConfig.cssVariables || {},
        components: themeConfig.componentOverrides || {},
        metadata: {
          themeId: themeConfig.id,
          version: themeConfig.version,
          generatedAt: new Date(),
          cacheKey,
        },
      };

      // Cache the result
      this.cache.set(cacheKey, generatedCSS);

      return generatedCSS;
    } catch (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Failed to generate theme CSS: ${error instanceof Error ? error.message : 'Unknown error'}`,
      });
    }
  }

  /**
   * Build the actual CSS content
   */
  private async buildThemeCSS(
    themeConfig: ThemeConfig,
    options: {
      includeComponents?: boolean;
      includeLayout?: boolean;
      includeTypography?: boolean;
      previewMode?: boolean;
      variationId?: string;
    }
  ): Promise<string> {
    const cssParts: string[] = [];

    // Base CSS variables
    if (themeConfig.cssVariables) {
      cssParts.push(this.generateCSSVariables(themeConfig.cssVariables));
    }

    // Color palette
    if (themeConfig.colorPalette) {
      cssParts.push(this.generateColorPalette(themeConfig.colorPalette));
    }

    // Typography
    if (options.includeTypography && themeConfig.typographySettings) {
      cssParts.push(this.generateTypographyCSS(themeConfig.typographySettings));
    }

    // Layout
    if (options.includeLayout && themeConfig.layoutSettings) {
      cssParts.push(this.generateLayoutCSS(themeConfig.layoutSettings));
    }

    // Components
    if (options.includeComponents && themeConfig.componentOverrides) {
      cssParts.push(this.generateComponentOverrides(themeConfig.componentOverrides));
    }

    // Theme variations
    if (options.variationId && themeConfig.variations) {
      const variation = themeConfig.variations.find(v => v.id === options.variationId);
      if (variation) {
        cssParts.push(this.generateVariationCSS(variation));
      }
    }

    return cssParts.join('\n\n');
  }

  /**
   * Generate CSS variables from theme configuration
   */
  private generateCSSVariables(variables: Record<string, any>): string {
    const cssVars: string[] = [];

    cssVars.push('/* Theme CSS Variables */');
    cssVars.push(':root {');

    this.flattenObject(variables, (key, value) => {
      if (typeof value === 'string' || typeof value === 'number') {
        cssVars.push(`  --${this.kebabCase(key)}: ${value};`);
      }
    });

    cssVars.push('}');

    return cssVars.join('\n');
  }

  /**
   * Generate color palette CSS
   */
  private generateColorPalette(palette: Record<string, any>): string {
    const cssVars: string[] = [];

    cssVars.push('/* Color Palette */');
    cssVars.push(':root {');

    this.flattenObject(palette, (key, value) => {
      if (this.isValidColor(value)) {
        cssVars.push(`  --color-${this.kebabCase(key)}: ${value};`);
      }
    });

    cssVars.push('}');

    return cssVars.join('\n');
  }

  /**
   * Generate typography CSS
   */
  private generateTypographyCSS(typography: Record<string, any>): string {
    const cssRules: string[] = [];

    cssRules.push('/* Typography */');

    this.flattenObject(typography, (key, value) => {
      const selector = this.getTypographySelector(key);
      if (selector) {
        cssRules.push(`${selector} {`);
        cssRules.push(`  font-family: var(--font-${this.kebabCase(key.split('.').pop() || '')});`);
        cssRules.push(`  font-size: ${value};`);
        cssRules.push('}');
      }
    });

    return cssRules.join('\n');
  }

  /**
   * Generate layout CSS
   */
  private generateLayoutCSS(layout: Record<string, any>): string {
    const cssRules: string[] = [];

    cssRules.push('/* Layout */');

    this.flattenObject(layout, (key, value) => {
      const selector = this.getLayoutSelector(key);
      if (selector) {
        cssRules.push(`${selector} {`);
        if (typeof value === 'string' && value.includes('px|em|rem|%')) {
          cssRules.push(`  ${this.kebabCase(key.split('.').pop() || '')}: ${value};`);
        }
        cssRules.push('}');
      }
    });

    return cssRules.join('\n');
  }

  /**
   * Generate component overrides CSS
   */
  private generateComponentOverrides(components: Record<string, any>): string {
    const cssRules: string[] = [];

    cssRules.push('/* Component Overrides */');

    this.flattenObject(components, (key, value) => {
      const selector = this.getComponentSelector(key);
      if (selector) {
        cssRules.push(`${selector} {`);
        this.flattenObject(value, (propKey, propValue) => {
          cssRules.push(`  ${this.kebabCase(propKey)}: ${propValue};`);
        });
        cssRules.push('}');
      }
    });

    return cssRules.join('\n');
  }

  /**
   * Generate variation-specific CSS
   */
  private generateVariationCSS(variation: ThemeVariation): string {
    const cssRules: string[] = [];

    cssRules.push(`/* Theme Variation: ${variation.name} */`);

    if (variation.config) {
      this.flattenObject(variation.config, (key, value) => {
        cssRules.push(`/* Variation override: ${key} */`);
        cssRules.push(`:root { --${this.kebabCase(key)}: ${value}; }`);
      });
    }

    return cssRules.join('\n');
  }

  /**
   * Generate cache key for theme CSS
   */
  private generateCacheKey(
    themeConfig: ThemeConfig,
    options: {
      includeComponents?: boolean;
      includeLayout?: boolean;
      includeTypography?: boolean;
      previewMode?: boolean;
      variationId?: string;
    }
  ): string {
    const keyData = {
      themeId: themeConfig.id,
      version: themeConfig.version,
      configHash: this.hashObject(themeConfig.config),
      options,
      timestamp: Date.now(),
    };

    return btoa(JSON.stringify(keyData)).replace(/[^a-zA-Z0-9]/g, '').substring(0, 32);
  }

  /**
   * Flatten nested object for CSS generation
   */
  private flattenObject(
    obj: Record<string, any>,
    callback: (key: string, value: any) => void,
    prefix = ''
  ): void {
    for (const [key, value] of Object.entries(obj)) {
      const fullKey = prefix ? `${prefix}.${key}` : key;

      if (value && typeof value === 'object' && !Array.isArray(value)) {
        this.flattenObject(value, callback, fullKey);
      } else {
        callback(fullKey, value);
      }
    }
  }

  /**
   * Convert camelCase/PascalCase to kebab-case
   */
  private kebabCase(str: string): string {
    return str
      .replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2')
      .toLowerCase();
  }

  /**
   * Get CSS selector for typography settings
   */
  private getTypographySelector(key: string): string | null {
    const parts = key.split('.');
    const element = parts[parts.length - 1];

    switch (element) {
      case 'body':
        return 'body';
      case 'heading1':
      case 'h1':
        return 'h1';
      case 'heading2':
      case 'h2':
        return 'h2';
      case 'heading3':
      case 'h3':
        return 'h3';
      case 'heading4':
      case 'h4':
        return 'h4';
      case 'heading5':
      case 'h5':
        return 'h5';
      case 'heading6':
      case 'h6':
        return 'h6';
      case 'paragraph':
      case 'p':
        return 'p';
      case 'link':
      case 'a':
        return 'a';
      case 'button':
        return 'button';
      case 'input':
        return 'input';
      case 'textarea':
        return 'textarea';
      case 'label':
        return 'label';
      default:
        return null;
    }
  }

  /**
   * Get CSS selector for layout settings
   */
  private getLayoutSelector(key: string): string | null {
    const parts = key.split('.');
    const element = parts[parts.length - 1];

    switch (element) {
      case 'container':
        return '.container';
      case 'header':
        return 'header';
      case 'main':
        return 'main';
      case 'footer':
        return 'footer';
      case 'sidebar':
        return '.sidebar';
      case 'content':
        return '.content';
      case 'wrapper':
        return '.wrapper';
      case 'section':
        return 'section';
      case 'article':
        return 'article';
      case 'aside':
        return 'aside';
      default:
        return null;
    }
  }

  /**
   * Get CSS selector for component overrides
   */
  private getComponentSelector(key: string): string | null {
    const parts = key.split('.');
    const component = parts[0];

    switch (component) {
      case 'button':
        return 'button';
      case 'card':
        return '.card';
      case 'modal':
        return '.modal';
      case 'dropdown':
        return '.dropdown';
      case 'form':
        return 'form';
      case 'input':
        return 'input';
      case 'select':
        return 'select';
      case 'textarea':
        return 'textarea';
      case 'checkbox':
        return 'input[type="checkbox"]';
      case 'radio':
        return 'input[type="radio"]';
      case 'table':
        return 'table';
      case 'badge':
        return '.badge';
      case 'alert':
        return '.alert';
      case 'tooltip':
        return '.tooltip';
      case 'popover':
        return '.popover';
      case 'progress':
        return '.progress';
      case 'skeleton':
        return '.skeleton';
      default:
        return null;
    }
  }

  /**
   * Validate color value
   */
  private isValidColor(value: any): boolean {
    if (typeof value !== 'string') return false;

    // Check for hex colors
    if (/^#[0-9A-F]{6}$/i.test(value)) return true;
    if (/^#[0-9A-F]{3}$/i.test(value)) return true;

    // Check for rgb/rgba
    if (/^rgb\(/.test(value)) return true;
    if (/^rgba\(/.test(value)) return true;

    // Check for hsl/hsla
    if (/^hsl\(/.test(value)) return true;
    if (/^hsla\(/.test(value)) return true;

    // Check for named colors
    const namedColors = [
      'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige',
      'bisque', 'black', 'blanchedalmond', 'blue', 'blueviolet', 'brown',
      'burlywood', 'cadetblue', 'chartreuse', 'chocolate', 'coral',
      'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue',
      'darkcyan', 'darkgoldenrod', 'darkgray', 'darkgreen', 'darkkhaki',
      'darkmagenta', 'darkolivegreen', 'darkorange', 'darkorchid',
      'darkred', 'darksalmon', 'darkseagreen', 'darkslateblue',
      'darkslategray', 'darkturquoise', 'darkviolet', 'deeppink',
      'deepskyblue', 'dimgray', 'dodgerblue', 'firebrick', 'floralwhite',
      'forestgreen', 'fuchsia', 'gainsboro', 'ghostwhite', 'gold',
      'goldenrod', 'gray', 'green', 'greenyellow', 'honeydew', 'hotpink',
      'indianred', 'indigo', 'ivory', 'khaki', 'lavender', 'lavenderblush',
      'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral', 'lightcyan',
      'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightpink',
      'lightsalmon', 'lightseagreen', 'lightskyblue', 'lightslategray',
      'lightsteelblue', 'lightyellow', 'lime', 'limegreen', 'linen',
      'magenta', 'maroon', 'mediumaquamarine', 'mediumblue', 'mediumorchid',
      'mediumpurple', 'mediumseagreen', 'mediumslateblue', 'mediumspringgreen',
      'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream',
      'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive',
      'olivedrab', 'orange', 'orangered', 'orchid', 'palegoldenrod',
      'palegreen', 'paleturquoise', 'palevioletred', 'papayawhip',
      'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple',
      'rebeccapurple', 'red', 'rosybrown', 'royalblue', 'saddlebrown',
      'salmon', 'sandybrown', 'seagreen', 'seashell', 'sienna', 'silver',
      'skyblue', 'slateblue', 'slategray', 'snow', 'springgreen', 'steelblue',
      'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet', 'wheat',
      'white', 'whitesmoke', 'yellow', 'yellowgreen'
    ];

    return namedColors.includes(value.toLowerCase());
  }

  /**
   * Simple object hash for cache keys
   */
  private hashObject(obj: Record<string, any>): string {
    const str = JSON.stringify(obj);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(36);
  }

  /**
   * Clear cache for a specific theme
   */
  clearThemeCache(themeId: string): void {
    const keysToDelete: string[] = [];
    for (const [key, cached] of this.cache.entries()) {
      if (cached.metadata.themeId === themeId) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => this.cache.delete(key));
  }

  /**
   * Clear all cached themes
   */
  clearAllCache(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; hitRate: number; keys: string[] } {
    return {
      size: this.cache.size,
      hitRate: 0, // Would need to track hits/misses for this
      keys: Array.from(this.cache.keys()),
    };
  }
}

export default ThemeEngine;