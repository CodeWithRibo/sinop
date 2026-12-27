import { useState } from 'react';
import { Stack, router, usePathname, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { BottomNav, type BottomNavItem } from '@/components/bottom-nav';
import { BudgetAlertMonitor } from '@/components/budget-alert-monitor';
import { useDesignSystem } from '@/components/design-system-provider';
import { QuickTransactionModal } from '@/components/quick-transaction-modal';

const navigationItems: (BottomNavItem & { href: Href })[] = [
  {
    key: 'home',
    label: 'Home',
    icon: { ios: 'house.fill', android: 'home', web: 'home' },
    href: '/',
  },
  {
    key: 'wallet',
    label: 'Wallet',
    icon: { ios: 'wallet.bifold.fill', android: 'account_balance_wallet', web: 'account_balance_wallet' },
    href: '/wallet',
  },
  {
    key: 'plan',
    label: 'Plan',
    icon: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
    href: '/plan',
  },
  {
    key: 'history',
    label: 'History',
    icon: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
    href: '/history',
  },
];

export default function AppTabsContent() {
  const { tokens } = useDesignSystem();
  const pathname = usePathname();
  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const currentKey = pathname === '/' ? 'home' : pathname.split('/').filter(Boolean)[0] ?? 'home';
  const isSettingsRoute = pathname === '/settings';

  return (
    <View style={[styles.root, { backgroundColor: tokens.bgApp }]}>
      <View style={styles.route}>
        <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
      </View>
      {!isSettingsRoute ? (
        <>
          <BottomNav
            items={navigationItems}
            selectedKey={currentKey}
            onSelect={(key) => {
              const item = navigationItems.find((navigationItem) => navigationItem.key === key);
              if (item) {
                router.navigate(item.href);
              }
            }}
            onAdd={() => setQuickAddVisible(true)}
          />
          <QuickTransactionModal
            visible={quickAddVisible}
            onClose={() => setQuickAddVisible(false)}
          />
        </>
      ) : null}
      <BudgetAlertMonitor />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  route: {
    flex: 1,
  },
});
