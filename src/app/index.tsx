import { router } from 'expo-router';

import { HomeDashboard } from '@/components/home-dashboard';

export default function HomeScreen() {
  return (
    <HomeDashboard
      onOpenHistory={() => router.navigate('/history')}
      onOpenSettings={() => router.navigate('/settings')}
      onOpenCategoryBudget={() => router.navigate({ pathname: '/plan', params: { section: 'budgets' } })}
    />
  );
}
