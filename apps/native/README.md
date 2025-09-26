# 📱 Mobile Application

React Native mobile application built with Expo, designed for enterprise B2B SaaS with offline-first architecture and multi-tenant support.

## 🎯 Overview

This mobile application provides a complete mobile experience for the B2B SaaS platform, featuring:
- **Offline-first architecture** with data synchronization
- **Multi-tenant support** with tenant-specific configurations
- **Real-time updates** with tRPC integration
- **Native performance** with React Native optimizations
- **Enterprise security** with SOC2 compliance

## 🏗️ Architecture

### Technology Stack
- **Framework**: React Native with Expo SDK 54
- **Navigation**: Expo Router (file-based routing)
- **Styling**: NativeWind (TailwindCSS for React Native)
- **State Management**: TanStack Query + AsyncStorage
- **Authentication**: Better Auth with Expo integration
- **Build System**: EAS Build for production deployments
- **Testing**: Vitest with React Native Testing Library

### Key Features
- **File-based routing** with automatic code generation
- **Offline data persistence** with WatermelonDB/SQLite
- **Background sync** for real-time data updates
- **Push notifications** with Expo Notifications
- **Biometric authentication** support
- **Deep linking** for seamless navigation

## 🚀 Quick Start

### Prerequisites
- **Node.js 18+** and **pnpm**
- **Expo CLI**: `npm install -g @expo/cli`
- **Expo Go app** on your mobile device (for development)
- **Backend API** running on port 3000

### Development Setup
```bash
# Install dependencies
pnpm install

# Start development server
pnpm dev

# Open Expo Go app and scan QR code
# Or run on specific platforms:
pnpm android  # Android emulator/device
pnpm ios      # iOS simulator/device
pnpm web      # Web browser
```

### Production Build
```bash
# Prebuild native code
pnpm prebuild

# Build for production
eas build --platform all

# Submit to stores
eas submit --platform ios
eas submit --platform android
```

## 📁 Project Structure

```
apps/native/
├── app/                 # Expo Router app directory
│   ├── (drawer)/        # Drawer navigation layout
│   ├── (tabs)/          # Tab navigation layout
│   ├── _layout.tsx      # Root layout
│   └── modal.tsx        # Modal screens
├── components/          # Reusable UI components
├── lib/                 # Utility functions and configurations
├── utils/               # Helper functions
├── assets/              # Images and static assets
├── constants/           # App constants
└── app.json             # Expo configuration
```

### App Structure
```
app/
├── _layout.tsx          # Root layout with providers
├── (drawer)/
│   └── _layout.tsx      # Drawer navigation layout
│       └── (tabs)/
│           ├── index.tsx    # Home tab
│           ├── two.tsx      # Second tab
│           └── _layout.tsx  # Tab navigation
├── modal.tsx            # Modal screens
└── +not-found.tsx       # 404 screen
```

## 🛠️ Development Scripts

### Core Scripts
```bash
pnpm dev              # Start development server
pnpm android          # Run on Android
pnpm ios              # Run on iOS
pnpm web              # Run on web
pnpm prebuild         # Prebuild native code
```

### Testing Scripts
```bash
pnpm test             # Run all tests
pnpm test:watch       # Run tests in watch mode
pnpm test:coverage    # Generate coverage report
pnpm test:unit        # Run unit tests only
pnpm test:integration # Run integration tests
```

### Build Scripts
```bash
# EAS Build commands
eas build --platform ios
eas build --platform android
eas build --platform all

# Development builds
eas build --profile development --platform ios
eas build --profile development --platform android
```

## 🎨 Styling & Theming

### NativeWind Setup
```typescript
// tailwind.config.js
module.exports = {
  content: ["./App.{js,jsx,ts,tsx}", "./app/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {},
  },
  plugins: [],
}
```

### Theme Configuration
```typescript
// Theme provider for consistent theming
import { ThemeProvider } from 'react-native-elements'

<ThemeProvider theme={theme}>
  <App />
</ThemeProvider>
```

### Custom Components
```typescript
// Custom button component
import { TouchableOpacity, Text } from 'react-native'
import { styled } from 'nativewind'

const StyledButton = styled(TouchableOpacity)
const StyledText = styled(Text)

export const Button = ({ title, onPress, variant = 'primary' }) => (
  <StyledButton
    className={`p-4 rounded-lg ${
      variant === 'primary' ? 'bg-blue-500' : 'bg-gray-300'
    }`}
    onPress={onPress}
  >
    <StyledText className="text-white text-center font-semibold">
      {title}
    </StyledText>
  </StyledButton>
)
```

## 🔄 State Management

### Server State (TanStack Query)
```typescript
// Query client configuration for React Native
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000,   // 10 minutes
      retry: (failureCount, error) => {
        // Retry logic for mobile networks
        if (failureCount < 3) return true
        return false
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
  },
})

// Usage in components
const { data, isLoading, error } = useQuery({
  queryKey: ['tenants', tenantId],
  queryFn: () => api.tenants.getById(tenantId),
  networkMode: 'offlineFirst', // Enable offline-first
})
```

### Local State (AsyncStorage)
```typescript
// Persistent storage utilities
import AsyncStorage from '@react-native-async-storage/async-storage'

export const storage = {
  getItem: async (key: string) => {
    try {
      return await AsyncStorage.getItem(key)
    } catch (error) {
      console.error('Storage get error:', error)
      return null
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      await AsyncStorage.setItem(key, value)
    } catch (error) {
      console.error('Storage set error:', error)
    }
  },
  removeItem: async (key: string) => {
    try {
      await AsyncStorage.removeItem(key)
    } catch (error) {
      console.error('Storage remove error:', error)
    }
  },
}
```

## 🔐 Authentication & Security

### Better Auth Integration
```typescript
// Auth client configuration for Expo
import { createAuthClient } from "better-auth/expo"

export const authClient = createAuthClient({
  baseURL: process.env.EXPO_PUBLIC_AUTH_URL,
  fetchOptions: {
    onRequest: (context) => {
      // Add custom headers for mobile
      return {
        ...context,
        headers: {
          ...context.headers,
          'User-Agent': 'Expo-Mobile-App',
        },
      }
    },
  },
})

// Usage in components
const signIn = async (email: string, password: string) => {
  const { data, error } = await authClient.signIn.email({
    email,
    password,
  })

  if (data?.user) {
    // Store session in secure storage
    await SecureStore.setItemAsync('session', JSON.stringify(data.session))
  }
}
```

### Secure Storage
```typescript
// Secure storage for sensitive data
import * as SecureStore from 'expo-secure-store'

export const secureStorage = {
  getItem: async (key: string) => {
    try {
      return await SecureStore.getItemAsync(key)
    } catch (error) {
      console.error('Secure storage get error:', error)
      return null
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      await SecureStore.setItemAsync(key, value)
    } catch (error) {
      console.error('Secure storage set error:', error)
    }
  },
  deleteItem: async (key: string) => {
    try {
      await SecureStore.deleteItemAsync(key)
    } catch (error) {
      console.error('Secure storage delete error:', error)
    }
  },
}
```

## 📱 Navigation

### Expo Router Configuration
```typescript
// app/_layout.tsx
import { Stack } from 'expo-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const queryClient = new QueryClient()

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: '#f8f9fa',
          },
          headerTintColor: '#333',
          headerTitleStyle: {
            fontWeight: 'bold',
          },
        }}
      >
        <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>
    </QueryClientProvider>
  )
}
```

### Drawer Navigation
```typescript
// app/(drawer)/_layout.tsx
import { Drawer } from 'expo-router/drawer'
import { Ionicons } from '@expo/vector-icons'

export default function DrawerLayout() {
  return (
    <Drawer
      screenOptions={{
        drawerActiveTintColor: '#007AFF',
        drawerInactiveTintColor: '#666',
        drawerLabelStyle: {
          fontSize: 16,
        },
      }}
    >
      <Drawer.Screen
        name="(tabs)"
        options={{
          title: 'Home',
          drawerIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
        }}
      />
      <Drawer.Screen
        name="settings"
        options={{
          title: 'Settings',
          drawerIcon: ({ color, size }) => (
            <Ionicons name="settings" size={size} color={color} />
          ),
        }}
      />
    </Drawer>
  )
}
```

## 🔄 Offline Support

### Data Synchronization
```typescript
// Sync configuration
import { synchronize } from '@nozbe/watermelondb/sync'

const syncWithServer = async () => {
  await synchronize({
    database: database,
    pullChanges: async ({ lastPulledAt }) => {
      const response = await api.pullChanges(lastPulledAt)
      return response.changes
    },
    pushChanges: async ({ changes, lastPulledAt }) => {
      await api.pushChanges(changes)
    },
    migrationsEnabledAtVersion: 1,
  })
}

// Auto-sync on app start
useEffect(() => {
  syncWithServer()
}, [])
```

### Network State Handling
```typescript
// Network state management
import NetInfo from '@react-native-community/netinfo'

const useNetworkState = () => {
  const [isConnected, setIsConnected] = useState(true)

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      setIsConnected(state.isConnected ?? false)
    })

    return unsubscribe
  }, [])

  return { isConnected }
}

// Usage in components
const { isConnected } = useNetworkState()

if (!isConnected) {
  return <OfflineIndicator />
}
```

## 🧪 Testing Strategy

### Unit Tests
```typescript
// Component testing with React Native Testing Library
import { render, fireEvent, waitFor } from '@testing-library/react-native'
import { Button } from './Button'

test('renders button and handles press', async () => {
  const mockOnPress = jest.fn()
  const { getByText } = render(
    <Button title="Press me" onPress={mockOnPress} />
  )

  fireEvent.press(getByText('Press me'))

  await waitFor(() => {
    expect(mockOnPress).toHaveBeenCalledTimes(1)
  })
})
```

### Integration Tests
```typescript
// Integration testing with React Query
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'
import { useTenant } from './useTenant'

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })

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

## 📱 Platform-Specific Features

### iOS Features
```typescript
// iOS-specific configurations
import { Platform } from 'react-native'

if (Platform.OS === 'ios') {
  // iOS-specific code
  import('react-native-ios-specific-module')
}
```

### Android Features
```typescript
// Android-specific configurations
import { Platform } from 'react-native'

if (Platform.OS === 'android') {
  // Android-specific code
  import('react-native-android-specific-module')
}
```

### Deep Linking
```typescript
// Deep linking configuration
import * as Linking from 'expo-linking'

const url = Linking.useURL()

if (url) {
  const { hostname, path, queryParams } = Linking.parse(url)

  // Handle deep link
  if (hostname === 'tenant' && path) {
    const tenantId = path.replace('/', '')
    // Navigate to tenant-specific screen
  }
}
```

## 🚀 Performance Optimization

### Native Performance
```typescript
// Hermes engine optimization
// Enable in app.json
{
  "expo": {
    "jsEngine": "hermes"
  }
}

// Metro bundler optimizations
// Enable in metro.config.js
module.exports = {
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
}
```

### Memory Management
```typescript
// Memory leak prevention
import { useEffect, useRef } from 'react'

const useInterval = (callback: () => void, delay: number) => {
  const savedCallback = useRef(callback)

  useEffect(() => {
    savedCallback.current = callback
  }, [callback])

  useEffect(() => {
    const tick = () => savedCallback.current()
    const id = setInterval(tick, delay)

    return () => clearInterval(id)
  }, [delay])
}
```

## 🔧 Configuration

### App Configuration
```json
// app.json
{
  "expo": {
    "name": "B2B SaaS Mobile",
    "slug": "b2b-saas-mobile",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "light",
    "splash": {
      "image": "./assets/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#ffffff"
    },
    "assetBundlePatterns": [
      "**/*"
    ],
    "ios": {
      "supportsTablet": true,
      "bundleIdentifier": "com.yourcompany.saas"
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#ffffff"
      },
      "package": "com.yourcompany.saas"
    },
    "web": {
      "favicon": "./assets/favicon.png"
    },
    "plugins": [
      "expo-router",
      "expo-secure-store"
    ]
  }
}
```

### Environment Variables
```bash
# .env file
EXPO_PUBLIC_API_URL=https://api.yourdomain.com
EXPO_PUBLIC_AUTH_URL=https://auth.yourdomain.com
EXPO_PUBLIC_ENVIRONMENT=production
```

## 🐳 EAS Build & Deploy

### Build Profiles
```json
// eas.json
{
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal"
    },
    "production": {
      "distribution": "store"
    }
  },
  "submit": {
    "production": {}
  }
}
```

### Build Commands
```bash
# Development build
eas build --profile development --platform ios

# Production build
eas build --profile production --platform all

# Submit to stores
eas submit --platform ios
eas submit --platform android
```

## 📊 Monitoring & Analytics

### Error Tracking
```typescript
// Error boundary for React Native
import { ErrorBoundary } from 'react-native-error-boundary'

<ErrorBoundary
  onError={(error, errorInfo) => {
    // Log to error tracking service
    console.error('Error caught by boundary:', error, errorInfo)
  }}
  FallbackComponent={ErrorFallback}
>
  <App />
</ErrorBoundary>
```

### Performance Monitoring
```typescript
// Performance monitoring setup
import { PerformanceMonitor } from 'react-native/Libraries/Performance/PerformanceMonitor'

PerformanceMonitor.register({
  onPerfEntry: (entry) => {
    // Log performance entries
    console.log('Performance entry:', entry)
  },
})
```

## 🔒 Security Features

### Biometric Authentication
```typescript
// Biometric authentication
import * as LocalAuthentication from 'expo-local-authentication'

const authenticateWithBiometrics = async () => {
  const hasHardware = await LocalAuthentication.hasHardwareAsync()
  const isEnrolled = await LocalAuthentication.isEnrolledAsync()

  if (!hasHardware || !isEnrolled) {
    return false
  }

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Authenticate to access your account',
    fallbackLabel: 'Use passcode',
  })

  return result.success
}
```

### App Transport Security
```typescript
// Network security configuration
import { setNetworkSecurityConfig } from 'react-native-network-security'

setNetworkSecurityConfig({
  trustUserCertificates: false,
  allowDebugBuilds: false,
})
```

## 🤝 Contributing

### Development Guidelines
1. **Follow React Native best practices** for performance
2. **Write tests** for all new features
3. **Use TypeScript** for type safety
4. **Handle platform differences** appropriately
5. **Test on real devices** before submitting

### Code Style
- **ESLint**: Configured with React Native rules
- **Prettier**: Code formatting with consistent style
- **Husky**: Pre-commit hooks for code quality
- **Lint-staged**: Run linters on staged files

## 📞 Support & Documentation

### Getting Help
- **Expo Documentation**: [docs.expo.dev](https://docs.expo.dev)
- **React Native**: [reactnative.dev](https://reactnative.dev)
- **TanStack Query**: [tanstack.com/query](https://tanstack.com/query)
- **NativeWind**: [nativewind.dev](https://nativewind.dev)

### Resources
- [Expo Router](https://docs.expo.dev/router/introduction/)
- [EAS Build](https://docs.expo.dev/build/introduction/)
- [React Native Testing Library](https://callstack.github.io/react-native-testing-library/)
- [React Native Performance](https://reactnative.dev/docs/performance)

---

**Built for enterprise mobile applications**

*Last updated: $(date)*
*Version: 1.0.0*
*Environment: Production-ready*