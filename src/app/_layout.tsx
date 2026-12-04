import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import AppTabs from '@/components/app-tabs';
import { DesignSystemProvider, useDesignSystem } from '@/components/design-system-provider';
import { OnboardingGate } from '@/components/onboarding-gate';
import { ToastProvider } from '@/components/toast-provider';
import { initializeDatabase } from '@/db';

export default function TabLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SQLiteProvider databaseName="sinop.db" onInit={initializeDatabase}>
        <DesignSystemProvider>
          <ToastProvider>
            <ThemedNavigation />
          </ToastProvider>
        </DesignSystemProvider>
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}

function ThemedNavigation() {
  const { resolvedTheme } = useDesignSystem();
  return (
    <ThemeProvider value={resolvedTheme === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style={resolvedTheme === 'dark' ? 'light' : 'dark'} />
      <OnboardingGate>
        <AppTabs />
      </OnboardingGate>
    </ThemeProvider>
  );
}
