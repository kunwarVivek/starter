# 🌐 Frontend Application

Modern React-based frontend application built with TanStack Router, designed for enterprise B2B SaaS with multi-tenant support and production-grade performance.

## 🎯 Overview

This frontend application provides a complete user interface for the B2B SaaS platform, featuring:
- **Multi-tenant architecture** with tenant-specific theming
- **Real-time data** with tRPC integration
- **Responsive design** with mobile-first approach
- **Enterprise security** with SOC2 compliance
- **Performance optimized** for 10,000+ concurrent users

## 🏗️ Architecture

### Technology Stack
- **Framework**: React 19 with TypeScript
- **Routing**: TanStack Router (file-based routing)
- **Styling**: TailwindCSS 4.0 + shadcn/ui components
- **State Management**: TanStack Query + Zustand
- **Forms**: TanStack Form with Zod validation
- **Build Tool**: Vite with optimizations
- **Testing**: Vitest with React Testing Library

### Key Features
- **Type-safe routing** with automatic code generation
- **Server state management** with React Query
- **Form handling** with validation and error handling
- **Theme system** with dark/light mode support
- **Internationalization** ready architecture
- **Accessibility** compliant components

## 🚀 Quick Start

### Prerequisites
- **Node.js 18+** and **pnpm**
- **Backend API** running on port 3000

### Development Setup
```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Open browser to http://localhost:3001
```

### Production Build
```bash
# Build for production
pnpm build

# Preview production build
pnpm serve
```

## 📁 Project Structure

```
apps/web/
├── src/
│   ├── components/       # Reusable UI components
│   ├── lib/             # Utility functions and configurations
│   ├── routes/          # TanStack Router file-based routes
│   ├── styles/          # Global styles and CSS variables
│   ├── utils/           # Helper functions
│   └── main.tsx         # Application entry point
├── public/              # Static assets
├── index.html           # HTML template
└── vite.config.ts       # Vite configuration
```

### Routes Structure
```
src/routes/
├── __root.tsx           # Root route with providers
├── index.tsx            # Home/dashboard route
├── auth/                # Authentication routes
├── dashboard/           # Main dashboard routes
├── settings/            # User settings routes
├── admin/               # Admin-only routes
└── $tenantId/           # Tenant-specific routes
```

## 🛠️ Development Scripts

### Core Scripts
```bash
pnpm dev              # Start development server
pnpm build            # Build for production
pnpm serve            # Preview production build
pnpm check-types      # TypeScript type checking
```

### Testing Scripts
```bash
pnpm test             # Run all tests
pnpm test:watch       # Run tests in watch mode
pnpm test:coverage    # Generate coverage report
pnpm test:unit        # Run unit tests only
pnpm test:integration # Run integration tests
```

### Code Quality
```bash
pnpm lint             # Run ESLint and Prettier
pnpm format           # Format code with Prettier
pnpm type-check       # TypeScript type checking
```

## 🎨 Styling & Theming

### Design System
- **Component Library**: shadcn/ui with Radix UI primitives
- **Styling**: TailwindCSS 4.0 with custom design tokens
- **Icons**: Lucide React icons
- **Charts**: Recharts for data visualization
- **Animations**: CSS transitions and Framer Motion

### Theme Configuration
```typescript
// Theme provider setup
import { ThemeProvider } from "next-themes"

<ThemeProvider
  attribute="class"
  defaultTheme="system"
  enableSystem
  disableTransitionOnChange
>
  <App />
</ThemeProvider>
```

### Custom CSS Variables
```css
:root {
  --primary: 222.2 84% 4.9%;
  --secondary: 210 40% 96%;
  --accent: 210 40% 96%;
  --muted: 210 40% 96%;
  --border: 214.3 31.8% 91.4%;
}
```

## 🔄 State Management

### Server State (TanStack Query)
```typescript
// Query client configuration
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000,   // 10 minutes
      retry: 3,
      refetchOnWindowFocus: false,
    },
  },
})

// Usage in components
const { data, isLoading, error } = useQuery({
  queryKey: ['tenants', tenantId],
  queryFn: () => api.tenants.getById(tenantId),
})
```

### Client State (Zustand)
```typescript
// Store definition
const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  login: (user) => set({ user, isAuthenticated: true }),
  logout: () => set({ user: null, isAuthenticated: false }),
}))
```

## 🔐 Authentication & Authorization

### Better Auth Integration
```typescript
// Auth client configuration
import { createAuthClient } from "better-auth/react"

export const authClient = createAuthClient({
  baseURL: process.env.BETTER_AUTH_URL,
})

// Usage in components
const signIn = async (email: string, password: string) => {
  const { data, error } = await authClient.signIn.email({
    email,
    password,
  })
}
```

### Route Protection
```typescript
// Protected route wrapper
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/dashboard')({
  component: Dashboard,
  beforeLoad: async ({ context }) => {
    if (!context.auth.isAuthenticated) {
      throw redirect({
        to: '/auth/login',
        search: { redirect: location.pathname },
      })
    }
  },
})
```

## 🌐 Internationalization

### i18n Setup
```typescript
// i18n configuration
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

i18n
  .use(initReactI18next)
  .init({
    lng: 'en',
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
    resources: {
      en: { translation: enTranslations },
      es: { translation: esTranslations },
    },
  })
```

## 🧪 Testing Strategy

### Unit Tests
```typescript
// Component testing with Vitest
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { Button } from './Button'

test('renders button with text', () => {
  render(<Button>Click me</Button>)
  expect(screen.getByRole('button')).toHaveTextContent('Click me')
})
```

### Integration Tests
```typescript
// Integration testing with React Query
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { useTenant } from './useTenant'

const createWrapper = () => {
  const queryClient = new QueryClient()
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  )
}

test('fetches tenant data', async () => {
  const { result } = renderHook(() => useTenant('tenant-1'), {
    wrapper: createWrapper(),
  })

  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(result.current.data).toBeDefined()
})
```

## 🚀 Performance Optimization

### Code Splitting
```typescript
// Dynamic imports for route-based splitting
const Dashboard = lazy(() => import('./routes/dashboard'))
const Settings = lazy(() => import('./routes/settings'))
```

### Image Optimization
```typescript
// Next.js style image optimization
import { Image } from './components/Image'

<Image
  src="/tenant-logos/tenant-1.png"
  alt="Tenant Logo"
  width={200}
  height={100}
  priority
/>
```

### Bundle Analysis
```bash
# Analyze bundle size
pnpm build --analyze

# View bundle analyzer report
pnpm serve
```

## 🔧 Configuration

### Vite Configuration
```typescript
// vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          router: ['@tanstack/react-router'],
          ui: ['@radix-ui/react-dialog', '@radix-ui/react-dropdown-menu'],
        },
      },
    },
  },
})
```

### TypeScript Configuration
```typescript
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

## 🐳 Docker Deployment

### Development
```bash
# Build development image
docker build -f Dockerfile.dev -t web:dev .

# Run development container
docker run -p 3001:3001 web:dev
```

### Production
```bash
# Build production image
docker build -f Dockerfile -t web:prod .

# Run production container
docker run -p 3001:80 web:prod
```

## 🚂 Railway Deployment

### Configuration
```toml
# railway.toml
[build]
builder = "nixpacks"

[deploy]
startCommand = "pnpm start"
healthcheckPath = "/"
restartPolicyType = "ON_FAILURE"
```

### Environment Variables
```bash
# Railway environment variables
VITE_API_URL=https://api.yourdomain.com
VITE_AUTH_URL=https://auth.yourdomain.com
VITE_ENVIRONMENT=production
```

## 📊 Monitoring & Analytics

### Performance Monitoring
```typescript
// Performance monitoring setup
import { onLCP, onFID, onCLS } from 'web-vitals'

onLCP(console.log)
onFID(console.log)
onCLS(console.log)
```

### Error Tracking
```typescript
// Error boundary for React components
import { ErrorBoundary } from 'react-error-boundary'

<ErrorBoundary
  FallbackComponent={ErrorFallback}
  onError={(error, errorInfo) => {
    // Log to error tracking service
    console.error('Error caught by boundary:', error, errorInfo)
  }}
>
  <App />
</ErrorBoundary>
```

## 🔒 Security Features

### Content Security Policy
```html
<!-- index.html -->
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';"
/>
```

### XSS Protection
```typescript
// Input sanitization
import DOMPurify from 'isomorphic-dompurify'

const sanitizedHTML = DOMPurify.sanitize(userInput)
```

## 🤝 Contributing

### Development Guidelines
1. **Follow TypeScript strict mode** requirements
2. **Write tests** for all new features
3. **Use conventional commits** for commit messages
4. **Update documentation** for API changes
5. **Follow accessibility** best practices

### Code Style
- **ESLint**: Configured with React and TypeScript rules
- **Prettier**: Code formatting with consistent style
- **Husky**: Pre-commit hooks for code quality
- **Lint-staged**: Run linters on staged files

## 📞 Support & Documentation

### Getting Help
- **Component Documentation**: See shadcn/ui docs
- **TanStack Router**: [Documentation](https://tanstack.com/router)
- **React Query**: [Documentation](https://tanstack.com/query)
- **TailwindCSS**: [Documentation](https://tailwindcss.com)

### Resources
- [shadcn/ui Components](https://ui.shadcn.com)
- [Radix UI Primitives](https://radix-ui.com)
- [Lucide Icons](https://lucide.dev)
- [React Testing Library](https://testing-library.com/docs/react-testing-library/intro)

---

**Built for enterprise-scale React applications**

*Last updated: $(date)*
*Version: 1.0.0*
*Environment: Production-ready*