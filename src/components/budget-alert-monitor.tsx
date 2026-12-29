import { useEffect, useRef } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { Platform } from 'react-native';

import { useToast } from '@/components/toast-provider';
import {
  claimBudgetAlert,
  getMonthKey,
  useCategoryBudgetProgress,
  useUserMeta,
} from '@/db';
import { sendBudgetThresholdNotification } from '@/utils/notifications';

export function BudgetAlertMonitor() {
  const db = useSQLiteContext();
  const meta = useUserMeta();
  const budgets = useCategoryBudgetProgress(getMonthKey(), 'expense');
  const { showToast } = useToast();
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    if (Platform.OS === 'web' || !meta.data?.budgetAlertsEnabled || !budgets.data) return;

    for (const budget of budgets.data) {
      for (const threshold of [80, 100] as const) {
        if (budget.percentage < threshold) continue;
        const key = `${budget.categoryId}:${budget.interval}:${budget.effectiveFrom ?? 'period'}:${threshold}`;
        if (inFlight.current.has(key)) continue;
        inFlight.current.add(key);
        void (async () => {
          try {
            const shouldNotify = await claimBudgetAlert(
              db,
              budget.categoryId,
              budget.interval,
              threshold,
              undefined,
              budget.effectiveFrom
            );
            if (shouldNotify) {
              await sendBudgetThresholdNotification(budget.name, threshold);
            }
          } catch (error) {
            showToast(
              `Budget alert could not be scheduled: ${
                error instanceof Error ? error.message : String(error)
              }`,
              'error'
            );
          } finally {
            inFlight.current.delete(key);
          }
        })();
      }
    }
  }, [budgets.data, db, meta.data?.budgetAlertsEnabled, showToast]);

  return null;
}
