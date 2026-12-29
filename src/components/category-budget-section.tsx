import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useSQLiteContext } from 'expo-sqlite';
import { router } from 'expo-router';

import { AppButton } from '@/components/app-button';
import { BudgetDonutChart, type DonutMode, type DonutSegment } from '@/components/budget-donut-chart';
import { useDesignSystem } from '@/components/design-system-provider';
import { useToast } from '@/components/toast-provider';
import {
  deleteCategoryBudget,
  getMonthKey,
  saveCategoryBudget,
  useCategoryBudgetProgress,
  useCategoryBudgetTransactions,
  type BudgetInterval,
  type CategoryBudgetProgress,
  type RecentTransaction,
} from '@/db';
import {
  evaluateAndNotifyBudgetAlert,
  loadBudgetAlertSettings,
  saveBudgetAlertSettings,
  type BudgetAlertSettings,
} from '@/utils/budget-alerts';

type SymbolName = NonNullable<ComponentProps<typeof SymbolView>['name']>;
type FilterKey = 'all' | 'near' | 'over' | 'unbudgeted';
type SortKey = 'pct' | 'spent' | 'name';

type CategoryItem = {
  id: string;
  name: string;
  icon: string;
  color: string;
};

const INTERVAL_LABELS: Record<BudgetInterval, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  biweekly: '2 wks',
  monthly: 'Monthly',
  annual: 'Yearly',
};

const ICON_MAP: Record<string, SymbolName> = {
  restaurant: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  local_cafe: { ios: 'cup.and.saucer.fill', android: 'local_cafe', web: 'local_cafe' },
  shopping_cart: { ios: 'cart.fill', android: 'shopping_cart', web: 'shopping_cart' },
  directions_car: { ios: 'car.fill', android: 'directions_car', web: 'directions_car' },
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  bolt: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  smartphone: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
  wifi: { ios: 'wifi', android: 'wifi', web: 'wifi' },
  account_balance_wallet: { ios: 'wallet.bifold.fill', android: 'account_balance_wallet', web: 'account_balance_wallet' },
  receipt: { ios: 'receipt.fill', android: 'receipt_long', web: 'receipt_long' },
  credit_card: { ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' },
  shopping_bag: { ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' },
  favorite: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  school: { ios: 'graduationcap.fill', android: 'school', web: 'school' },
  fitness_center: { ios: 'dumbbell.fill', android: 'fitness_center', web: 'fitness_center' },
  card_giftcard: { ios: 'gift.fill', android: 'card_giftcard', web: 'card_giftcard' },
  pets: { ios: 'pawprint.fill', android: 'pets', web: 'pets' },
  headphones: { ios: 'headphones', android: 'headphones', web: 'headphones' },
  sports_esports: { ios: 'gamecontroller.fill', android: 'sports_esports', web: 'sports_esports' },
  flight: { ios: 'airplane', android: 'flight', web: 'flight' },
  work: { ios: 'briefcase.fill', android: 'work', web: 'work' },
  local_offer: { ios: 'tag.fill', android: 'local_offer', web: 'local_offer' },
  savings: { ios: 'dollarsign.circle.fill', android: 'savings', web: 'savings' },
  account_balance: { ios: 'building.columns.fill', android: 'account_balance', web: 'account_balance' },
  payments: { ios: 'creditcard.fill', android: 'payments', web: 'payments' },
};

function resolveCategoryIcon(name: string, fallbackKey: string): SymbolName {
  if (fallbackKey && fallbackKey !== 'payments' && ICON_MAP[fallbackKey]) {
    return ICON_MAP[fallbackKey];
  }
  const lower = name.toLowerCase();
  if (lower.includes('food') || lower.includes('dining') || lower.includes('grocer') || lower.includes('meal')) {
    return ICON_MAP.restaurant;
  }
  if (lower.includes('trans') || lower.includes('car') || lower.includes('gas') || lower.includes('commut')) {
    return ICON_MAP.directions_car;
  }
  if (lower.includes('bill') || lower.includes('rent') || lower.includes('util') || lower.includes('home')) {
    return ICON_MAP.home;
  }
  if (lower.includes('shop') || lower.includes('cloth') || lower.includes('retail')) {
    return ICON_MAP.shopping_bag;
  }
  if (lower.includes('health') || lower.includes('med') || lower.includes('care')) {
    return ICON_MAP.favorite;
  }
  if (lower.includes('school') || lower.includes('educ') || lower.includes('tuition')) {
    return ICON_MAP.school;
  }
  if (lower.includes('travel') || lower.includes('flight') || lower.includes('trip')) {
    return ICON_MAP.flight;
  }
  if (lower.includes('salary') || lower.includes('work') || lower.includes('freelance') || lower.includes('income')) {
    return ICON_MAP.work;
  }
  if (lower.includes('save') || lower.includes('invest') || lower.includes('bonus')) {
    return ICON_MAP.savings;
  }
  if (lower.includes('bank') || lower.includes('tax') || lower.includes('loan')) {
    return ICON_MAP.account_balance;
  }
  return ICON_MAP[fallbackKey] ?? ICON_MAP.payments;
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function formatCompactMoney(cents: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1 + delta, 1);
  return getMonthKey(date);
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(date);
}

function getMonthPaceInfo(monthKey: string): { elapsedFraction: number; daysLeft: number } {
  const now = new Date();
  const currentKey = getMonthKey(now);
  const [y, m] = monthKey.split('-').map(Number);
  const totalDays = new Date(y, m, 0).getDate();

  if (monthKey < currentKey) {
    return { elapsedFraction: 1, daysLeft: 0 };
  }
  if (monthKey > currentKey) {
    return { elapsedFraction: 0, daysLeft: totalDays };
  }
  const day = now.getDate();
  return {
    elapsedFraction: Math.min(Math.max(day / totalDays, 0), 1),
    daysLeft: Math.max(totalDays - day + 1, 1),
  };
}

function getCycleDaysLeft(
  interval: BudgetInterval,
  monthKey: string,
  effectiveFrom?: number | null
): number {
  const now = new Date();
  const currentKey = getMonthKey(now);
  const [y, m] = monthKey.split('-').map(Number);
  const totalDays = new Date(y, m, 0).getDate();

  if (monthKey < currentKey) return 0;
  if (monthKey > currentKey) {
    if (interval === 'daily') return 1;
    if (interval === 'weekly') return 7;
    if (interval === 'biweekly') return 14;
    if (interval === 'annual') return 365;
    return totalDays;
  }

  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = now.getDate();

  if (interval === 'daily') return 1;
  if (interval === 'weekly') {
    const dayOfWeek = now.getDay(); // 0 = Sun, 6 = Sat
    return Math.max(7 - dayOfWeek, 1);
  }
  if (interval === 'biweekly') {
    const dayMs = 24 * 60 * 60 * 1000;
    const anchorDate = effectiveFrom ? new Date(effectiveFrom) : new Date(now.getFullYear(), now.getMonth(), 1);
    const anchorStart = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate()).getTime();
    const elapsedDays = Math.max(0, Math.floor((todayStart - anchorStart) / dayMs));
    const daysIntoWindow = elapsedDays % 14;
    return Math.max(14 - daysIntoWindow, 1);
  }
  if (interval === 'annual') {
    const yearEnd = new Date(now.getFullYear(), 11, 31).getTime();
    const dayMs = 24 * 60 * 60 * 1000;
    return Math.max(Math.floor((yearEnd - todayStart) / dayMs) + 1, 1);
  }
  return Math.max(totalDays - day + 1, 1);
}

export function CategoryBudgetSection({
  categories,
  onEditBudget,
  onEditCategory,
  onAddCategory,
  alertSettingsOpen,
  onCloseAlertSettings,
  onMonthChange,
}: {
  categories: CategoryItem[];
  onEditBudget: (categoryId: string | null) => void;
  onEditCategory: (categoryId: string) => void;
  onAddCategory: () => void;
  alertSettingsOpen: boolean;
  onCloseAlertSettings: () => void;
  onMonthChange?: (monthKey: string) => void;
}) {
  const db = useSQLiteContext();
  const { tokens, hideBalances } = useDesignSystem();
  const { showToast } = useToast();

  const [monthKey, setMonthKey] = useState(() => getMonthKey());
  const [donutMode, setDonutMode] = useState<DonutMode>('spent');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [sortBy, setSortBy] = useState<SortKey>('pct');
  const [actionTarget, setActionTarget] = useState<{
    category: CategoryItem;
    progress: CategoryBudgetProgress;
  } | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    categoryId: string;
    name: string;
  } | null>(null);
  const [confirmResetTarget, setConfirmResetTarget] = useState<{
    category: CategoryItem;
    progress: CategoryBudgetProgress;
  } | null>(null);
  const [paceBreakdownOpen, setPaceBreakdownOpen] = useState(false);
  const [alertSettings, setAlertSettings] = useState<BudgetAlertSettings>(() =>
    loadBudgetAlertSettings()
  );

  const budgetState = useCategoryBudgetProgress(monthKey, 'all');
  const allBudgets = useMemo(() => budgetState.data ?? [], [budgetState.data]);
  const progressByCategory = useMemo(
    () => new Map(allBudgets.map((item) => [item.categoryId, item])),
    [allBudgets]
  );

  const kindBudgets = useMemo(
    () => allBudgets.filter((item) => item.kind === 'expense'),
    [allBudgets]
  );

  const totalAllocatedCents = useMemo(
    () => kindBudgets.reduce((sum, item) => sum + item.allocatedCents, 0),
    [kindBudgets]
  );
  const totalSpentCents = useMemo(
    () => kindBudgets.reduce((sum, item) => sum + item.spentCents, 0),
    [kindBudgets]
  );
  const remainingCents = totalAllocatedCents - totalSpentCents;
  const isOverallOver = remainingCents < 0;

  const pace = useMemo(() => getMonthPaceInfo(monthKey), [monthKey]);
  const currentMonthKey = getMonthKey();
  const isCurrentMonth = monthKey === currentMonthKey;
  const isPastMonth = monthKey < currentMonthKey;

  useEffect(() => {
    onMonthChange?.(monthKey);
  }, [monthKey, onMonthChange]);

  // Evaluate local budget notifications when viewing the current month
  useEffect(() => {
    if (!isCurrentMonth || !alertSettings.enabled) return;
    allBudgets.forEach((b) => {
      if (b.kind === 'expense' && b.allocatedCents > 0) {
        void evaluateAndNotifyBudgetAlert(
          {
            categoryId: b.categoryId,
            categoryName: b.name,
            allocatedCents: b.allocatedCents,
            spentCents: b.spentCents,
            periodKey: b.effectiveFrom ? `${monthKey}:${b.effectiveFrom}` : monthKey,
            kind: b.kind,
          },
          alertSettings
        );
      }
    });
  }, [allBudgets, isCurrentMonth, monthKey, alertSettings]);

  const updateAlerts = (patch: Partial<BudgetAlertSettings>) => {
    setAlertSettings((prev) => {
      const next = { ...prev, ...patch };
      saveBudgetAlertSettings(next);
      return next;
    });
  };

  const donutSegments = useMemo<DonutSegment[]>(
    () =>
      kindBudgets.map((item) => {
        const valueCents = donutMode === 'spent' ? item.spentCents : item.allocatedCents;
        const pct = item.allocatedCents > 0 ? Math.round((item.spentCents / item.allocatedCents) * 100) : 0;
        return {
          id: item.categoryId,
          label: item.name,
          valueCents,
          limitCents: item.allocatedCents,
          color: item.color,
          pct,
        };
      }),
    [kindBudgets, donutMode]
  );

  const activeItems = useMemo(() => {
    const budgeted = categories
      .map((cat) => ({ category: cat, progress: progressByCategory.get(cat.id) }))
      .filter((x): x is { category: CategoryItem; progress: CategoryBudgetProgress } => Boolean(x.progress));

    const filtered = budgeted.filter(({ progress }) => {
      const pct = progress.allocatedCents > 0 ? (progress.spentCents / progress.allocatedCents) * 100 : 0;
      if (filter === 'over') return pct >= 100;
      if (filter === 'near') return pct >= 75 && pct < 100;
      if (filter === 'unbudgeted') return false;
      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'name') return a.category.name.localeCompare(b.category.name);
      if (sortBy === 'spent') return b.progress.spentCents - a.progress.spentCents;
      const pctA = a.progress.allocatedCents > 0 ? a.progress.spentCents / a.progress.allocatedCents : 0;
      const pctB = b.progress.allocatedCents > 0 ? b.progress.spentCents / b.progress.allocatedCents : 0;
      return pctB - pctA;
    });
  }, [categories, progressByCategory, filter, sortBy]);

  const unbudgetedItems = useMemo(() => {
    if (filter === 'near' || filter === 'over') return [];
    return categories.filter((cat) => !progressByCategory.has(cat.id));
  }, [categories, progressByCategory, filter]);

  const alertCounts = useMemo(() => {
    let over = 0;
    let near = 0;
    kindBudgets.forEach((item) => {
      if (item.kind !== 'expense' || item.allocatedCents <= 0) return;
      const pct = (item.spentCents / item.allocatedCents) * 100;
      if (pct >= 100) over += 1;
      else if (pct >= 75) near += 1;
    });
    return { over, near };
  }, [kindBudgets]);

  const displayAmount = (cents: number) => (hideBalances ? '••••••' : formatMoney(cents));
  const displayCompact = (cents: number) => (hideBalances ? '••••' : formatCompactMoney(cents));

  const safeToSpend = useMemo(() => {
    const activeBudgets = kindBudgets.filter((item) => item.allocatedCents > 0);
    if (activeBudgets.length === 0) {
      return {
        dailyRateCents: 0,
        isMixed: false,
        sharedDaysLeft: pace.daysLeft,
        breakdown: [] as { id: string; name: string; color: string; interval: BudgetInterval; daysLeft: number; remainingCents: number; dailyCents: number }[],
      };
    }

    const intervals = new Set(activeBudgets.map((b) => b.interval));
    const isMixed = intervals.size > 1;
    const breakdown = activeBudgets.map((b) => {
      const daysLeft = getCycleDaysLeft(b.interval, monthKey, b.effectiveFrom);
      const rem = b.allocatedCents - b.spentCents;
      const dailyCents = daysLeft > 0 ? Math.floor(Math.max(0, rem) / daysLeft) : 0;
      return {
        id: b.categoryId,
        name: b.name,
        color: b.color,
        interval: b.interval,
        daysLeft,
        remainingCents: rem,
        dailyCents,
      };
    });
    const dailyRateCents = breakdown.reduce((sum, item) => sum + item.dailyCents, 0);
    const sharedDaysLeft = isMixed ? 0 : breakdown[0]?.daysLeft ?? pace.daysLeft;
    return { dailyRateCents, isMixed, sharedDaysLeft, breakdown };
  }, [kindBudgets, monthKey, pace.daysLeft]);

  const insightLine = useMemo(() => {
    if (totalAllocatedCents <= 0) {
      return 'Set limits on categories to unlock pacing insights';
    }
    if (isOverallOver || remainingCents <= 0) {
      return `Over budget by ${displayCompact(Math.abs(remainingCents))}`;
    }
    if (pace.daysLeft <= 0) {
      return `${displayCompact(remainingCents)} finished under budget`;
    }
    if (safeToSpend.isMixed) {
      return `${displayCompact(safeToSpend.dailyRateCents)}/day safe to spend · Mixed cycles`;
    }
    const days = safeToSpend.sharedDaysLeft;
    return `${displayCompact(safeToSpend.dailyRateCents)}/day safe to spend · ${days} ${days === 1 ? 'day' : 'days'} left`;
  }, [totalAllocatedCents, remainingCents, isOverallOver, pace.daysLeft, safeToSpend, hideBalances]);

  const isInsightAlert = totalAllocatedCents > 0 && (isOverallOver || remainingCents <= 0);

  const handleRemoveBudget = async (categoryId: string, name: string) => {
    if (isPastMonth) {
      showToast('Switch to the current or a future month to edit budgets.', 'error');
      return;
    }
    try {
      await deleteCategoryBudget(db, categoryId);
      setConfirmDeleteTarget(null);
      setActionTarget(null);
      showToast(`${name} budget removed.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not remove budget.', 'error');
    }
  };

  const handleResetCycle = async () => {
    if (!confirmResetTarget) return;
    if (isPastMonth) {
      showToast('Switch to the current or a future month to reset a cycle.', 'error');
      return;
    }
    const { category, progress } = confirmResetTarget;
    try {
      await saveCategoryBudget(db, {
        month: monthKey,
        categoryId: category.id,
        interval: progress.interval,
        allocationType: 'fixed',
        amountCents: progress.allocatedCents,
        allocationValue: 0,
        rollover: progress.rollover,
        effectiveFrom: Date.now(),
      });
      setConfirmResetTarget(null);
      setActionTarget(null);
      showToast(`${category.name} cycle reset from now.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not reset cycle.', 'error');
    }
  };

  return (
    <View style={styles.root}>
      {/* Analytics Hero Card */}
      <View style={[styles.heroCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
        <View style={styles.heroTopRow}>
          <View style={styles.periodStepper}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => {
                setMonthKey((k) => shiftMonthKey(k, -1));
                setSelectedCategoryId(null);
              }}
              style={[styles.stepBtn, { backgroundColor: tokens.bgElevated }]}>
              <SymbolView name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }} tintColor={tokens.textPrimary} size={14} />
            </Pressable>
            <Text style={[styles.periodLabel, { color: tokens.textPrimary }]}>{formatMonthLabel(monthKey)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => {
                setMonthKey((k) => shiftMonthKey(k, 1));
                setSelectedCategoryId(null);
              }}
              style={[styles.stepBtn, { backgroundColor: tokens.bgElevated }]}>
              <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tokens.textPrimary} size={14} />
            </Pressable>
          </View>

          <View style={[styles.modeToggle, { backgroundColor: tokens.bgElevated }]}>
            {(['spent', 'allocated'] as DonutMode[]).map((mode) => {
              const active = donutMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setDonutMode(mode)}
                  style={[
                    styles.modePill,
                    active && { backgroundColor: tokens.bgCard },
                  ]}>
                  <Text style={[styles.modeText, { color: active ? tokens.textPrimary : tokens.textMuted }]}>
                    {mode === 'spent' ? 'Spent' : 'Split'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {isPastMonth ? (
          <View style={[styles.readOnlyPill, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
            <SymbolView
              name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
              tintColor={tokens.textMuted}
              size={11}
            />
            <Text style={[styles.readOnlyPillText, { color: tokens.textMuted }]}>
              Past month · View only
            </Text>
          </View>
        ) : null}

        <BudgetDonutChart
          segments={donutSegments}
          totalAllocatedCents={totalAllocatedCents}
          totalSpentCents={totalSpentCents}
          mode={donutMode}
          selectedId={selectedCategoryId}
          onSelect={setSelectedCategoryId}
          kind="expense"
        />

        {donutSegments.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.legendRow}>
            {donutSegments.map((seg) => {
              const active = selectedCategoryId === seg.id;
              return (
                <Pressable
                  key={seg.id}
                  onPress={() => setSelectedCategoryId(active ? null : seg.id)}
                  style={[
                    styles.legendChip,
                    {
                      backgroundColor: active ? `${seg.color}26` : tokens.bgElevated,
                      borderColor: active ? seg.color : 'transparent',
                    },
                  ]}>
                  <View style={[styles.legendDot, { backgroundColor: seg.color }]} />
                  <Text numberOfLines={1} style={[styles.legendLabel, { color: tokens.textPrimary }]}>
                    {seg.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : categories.length > 0 && !isPastMonth ? (
          <AppButton onPress={() => onEditBudget(null)} style={styles.emptyCta}>
            <Text style={[styles.emptyCtaText, { color: tokens.bgApp }]}>Set your first budget</Text>
          </AppButton>
        ) : null}

        <View style={[styles.kpiRow, { borderTopColor: tokens.border }]}>
          <View style={styles.kpiCell}>
            <Text style={[styles.kpiLabel, { color: tokens.textMuted }]}>
              BUDGETED
            </Text>
            <Text numberOfLines={1} style={[styles.kpiValue, { color: tokens.textPrimary }]}>
              {displayCompact(totalAllocatedCents)}
            </Text>
          </View>
          <View style={[styles.kpiDivider, { backgroundColor: tokens.border }]} />
          <View style={styles.kpiCell}>
            <Text style={[styles.kpiLabel, { color: tokens.textMuted }]}>
              SPENT
            </Text>
            <Text numberOfLines={1} style={[styles.kpiValue, { color: tokens.textPrimary }]}>
              {displayCompact(totalSpentCents)}
            </Text>
          </View>
          <View style={[styles.kpiDivider, { backgroundColor: tokens.border }]} />
          <View style={styles.kpiCell}>
            <Text style={[styles.kpiLabel, { color: tokens.textMuted }]}>
              {isOverallOver ? 'OVER BY' : 'REMAINING'}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.kpiValue,
                { color: isOverallOver ? tokens.statusExpense : tokens.accentPrimary },
              ]}>
              {displayCompact(Math.abs(remainingCents))}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={safeToSpend.breakdown.length === 0}
          onPress={() => setPaceBreakdownOpen(true)}
          style={[
            styles.insightPill,
            { backgroundColor: isInsightAlert ? `${tokens.statusExpense}18` : `${tokens.accentPrimary}14` },
          ]}>
          <SymbolView
            name={{
              ios: isInsightAlert ? 'exclamationmark.triangle.fill' : 'checkmark.circle.fill',
              android: isInsightAlert ? 'warning' : 'check_circle',
              web: isInsightAlert ? 'warning' : 'check_circle',
            }}
            tintColor={isInsightAlert ? tokens.statusExpense : tokens.accentPrimary}
            size={13}
          />
          <Text
            numberOfLines={1}
            style={[
              styles.insightText,
              { color: isInsightAlert ? tokens.statusExpense : tokens.textPrimary },
            ]}>
            {insightLine}
          </Text>
        </Pressable>
      </View>

      {/* Urgency Summary Banner */}
      {alertCounts.over > 0 || alertCounts.near > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setFilter(alertCounts.over > 0 ? 'over' : 'near')}
          style={[
            styles.alertBanner,
            {
              backgroundColor: alertCounts.over > 0 ? `${tokens.statusExpense}18` : `${tokens.statusWarning}18`,
              borderColor: alertCounts.over > 0 ? `${tokens.statusExpense}45` : `${tokens.statusWarning}45`,
            },
          ]}>
          <SymbolView
            name={{ ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' }}
            tintColor={alertCounts.over > 0 ? tokens.statusExpense : tokens.statusWarning}
            size={16}
          />
          <Text style={[styles.alertBannerText, { color: tokens.textPrimary }]}>
            {alertCounts.over > 0
              ? `${alertCounts.over} over budget`
              : ''}
            {alertCounts.over > 0 && alertCounts.near > 0 ? ' · ' : ''}
            {alertCounts.near > 0
              ? `${alertCounts.near} near limit`
              : ''}
          </Text>
          <Text style={[styles.alertBannerAction, { color: alertCounts.over > 0 ? tokens.statusExpense : tokens.statusWarning }]}>
            View
          </Text>
        </Pressable>
      ) : null}

      {/* Filter & Sort Chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'near', label: 'Near limit' },
            { key: 'over', label: 'Over' },
            { key: 'unbudgeted', label: 'Unbudgeted' },
          ] as { key: FilterKey; label: string }[]
        ).map((item) => {
          const active = filter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? `${tokens.accentPrimary}22` : tokens.bgCard,
                  borderColor: active ? tokens.accentPrimary : tokens.border,
                },
              ]}>
              <Text style={[styles.filterText, { color: active ? tokens.accentPrimary : tokens.textMuted }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
        <View style={[styles.filterDivider, { backgroundColor: tokens.border }]} />
        {(
          [
            { key: 'pct', label: '% Used' },
            { key: 'spent', label: 'Highest' },
            { key: 'name', label: 'A–Z' },
          ] as { key: SortKey; label: string }[]
        ).map((item) => {
          const active = sortBy === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setSortBy(item.key)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? tokens.bgElevated : 'transparent',
                  borderColor: active ? tokens.textMuted : tokens.border,
                },
              ]}>
              <Text style={[styles.filterText, { color: active ? tokens.textPrimary : tokens.textMuted }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Active Budgets Section */}
      {filter !== 'unbudgeted' ? (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
              Active Budgets ({activeItems.length})
            </Text>
            {!isPastMonth ? (
              <Pressable onPress={onAddCategory} hitSlop={8}>
                <Text style={[styles.addLink, { color: tokens.accentPrimary }]}>+ Category</Text>
              </Pressable>
            ) : null}
          </View>

          {activeItems.length > 0 ? (
            activeItems.map(({ category, progress }) => {
              const allocated = progress.allocatedCents;
              const spent = progress.spentCents;
              const pct = allocated > 0 ? Math.round((spent / allocated) * 100) : 0;
              const ratio = allocated > 0 ? Math.min(Math.max(spent / allocated, 0), 1) : 0;
              const isOver = pct >= 100;
              const isNear = pct >= 75 && pct < 100;
              const statusColor = isOver
                ? tokens.statusExpense
                : isNear
                  ? tokens.statusWarning
                  : tokens.accentPrimary;
              const statusLabel = isOver
                ? 'Over'
                : isNear
                  ? 'Near limit'
                  : 'On track';
              const diff = allocated - spent;

              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="button"
                  onPress={() => setActionTarget({ category, progress })}
                  style={({ pressed }) => [
                    styles.activeCard,
                    { backgroundColor: tokens.bgCard, borderColor: tokens.border },
                    pressed && styles.pressed,
                  ]}>
                  <View style={styles.activeCardTop}>
                    <View style={[styles.catIconWrap, { backgroundColor: `${category.color}22` }]}>
                      <SymbolView
                        name={resolveCategoryIcon(category.name, category.icon)}
                        tintColor={category.color}
                        size={18}
                      />
                    </View>
                    <View style={styles.activeCardTitleWrap}>
                      <View style={styles.titleCycleRow}>
                        <Text numberOfLines={1} style={[styles.catName, { color: tokens.textPrimary }]}>
                          {category.name}
                        </Text>
                        <View style={[styles.cyclePill, { backgroundColor: tokens.bgElevated }]}>
                          <Text style={[styles.cycleText, { color: tokens.textMuted }]}>
                            {INTERVAL_LABELS[progress.interval] ?? 'Monthly'}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.amountLine, { color: tokens.textMuted }]}>
                        <Text style={{ color: tokens.textPrimary, fontWeight: '700' }}>
                          {displayAmount(spent)}
                        </Text>{' '}
                        / {displayAmount(allocated)}
                      </Text>
                    </View>
                    <View style={styles.statusCol}>
                      <View style={[styles.statusBadge, { backgroundColor: `${statusColor}20` }]}>
                        <Text style={[styles.statusBadgeText, { color: statusColor }]}>{statusLabel}</Text>
                      </View>
                      <Text style={[styles.pctText, { color: statusColor }]}>{pct}%</Text>
                    </View>
                  </View>

                  {/* Progress bar with pace tick mark */}
                  <View style={[styles.paceTrack, { backgroundColor: tokens.bgElevated }]}>
                    <View style={[styles.paceFill, { width: `${ratio * 100}%`, backgroundColor: statusColor }]} />
                    {isCurrentMonth && pace.elapsedFraction > 0 && pace.elapsedFraction < 1 ? (
                      <View
                        style={[
                          styles.paceTick,
                          {
                            left: `${pace.elapsedFraction * 100}%`,
                            backgroundColor: tokens.textPrimary,
                          },
                        ]}
                      />
                    ) : null}
                  </View>

                  <View style={styles.activeCardFoot}>
                    <Text style={[styles.footText, { color: isOver ? tokens.statusExpense : tokens.textMuted }]}>
                      {isOver
                        ? `Over by ${displayCompact(Math.abs(diff))}`
                        : `${displayCompact(Math.max(diff, 0))} left`}
                    </Text>
                    <Text style={[styles.footText, { color: tokens.textMuted }]}>
                      {progress.rollover ? 'Rollover on' : 'Tap for options'}
                    </Text>
                  </View>
                </Pressable>
              );
            })
          ) : (
            <View style={[styles.emptyMini, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <Text style={[styles.footText, { color: tokens.textMuted }]}>
                No active budgets match this filter.
              </Text>
            </View>
          )}
        </View>
      ) : null}

      {/* Unbudgeted Categories (Compact 2-Column Grid) */}
      {unbudgetedItems.length > 0 ? (
        <View style={styles.sectionBlock}>
          <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>
            Unbudgeted ({unbudgetedItems.length})
          </Text>
          <View style={styles.unbudgetedGrid}>
            {unbudgetedItems.map((category) => (
              <Pressable
                key={category.id}
                accessibilityRole={isPastMonth ? 'text' : 'button'}
                disabled={isPastMonth}
                onPress={() => {
                  if (!isPastMonth) onEditBudget(category.id);
                }}
                style={({ pressed }) => [
                  styles.unbudgetedCard,
                  { backgroundColor: tokens.bgCard, borderColor: tokens.border },
                  isPastMonth && { opacity: 0.72 },
                  !isPastMonth && pressed && styles.pressed,
                ]}>
                <View style={[styles.unbudgetedIcon, { backgroundColor: `${category.color}20` }]}>
                  <SymbolView
                    name={resolveCategoryIcon(category.name, category.icon)}
                    tintColor={category.color}
                    size={15}
                  />
                </View>
                <Text numberOfLines={1} style={[styles.unbudgetedName, { color: tokens.textPrimary }]}>
                  {category.name}
                </Text>
                {!isPastMonth ? (
                  <Text style={[styles.setText, { color: tokens.accentPrimary }]}>+ Set</Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {/* Budget Detail Bottom Sheet */}
      <BudgetDetailSheet
        target={actionTarget}
        monthKey={monthKey}
        isPastMonth={isPastMonth}
        displayAmount={displayAmount}
        displayCompact={displayCompact}
        onClose={() => setActionTarget(null)}
        onEditLimit={(id) => {
          setActionTarget(null);
          onEditBudget(id);
        }}
        onEditCategory={(id) => {
          setActionTarget(null);
          onEditCategory(id);
        }}
        onResetCycle={(target) => {
          setConfirmResetTarget(target);
        }}
        onViewHistory={() => {
          setActionTarget(null);
          router.navigate('/history');
        }}
        onRemoveBudget={(target) => {
          setActionTarget(null);
          setConfirmDeleteTarget(target);
        }}
      />

      {/* Confirm Reset Cycle Modal */}
      <Modal
        visible={confirmResetTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmResetTarget(null)}>
        <View style={styles.confirmHost}>
          <Pressable style={styles.modalScrim} onPress={() => setConfirmResetTarget(null)} />
          <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            <Text style={[styles.sheetTitle, styles.confirmTitle, { color: tokens.textPrimary }]}>
              Reset {confirmResetTarget?.category.name} cycle?
            </Text>
            <Text style={[styles.sheetSub, styles.confirmMessage, { color: tokens.textMuted }]}>
              Older expenses in this cycle will be excluded and spending will count from right now onward.
            </Text>
            <View style={styles.confirmActions}>
              <View style={styles.confirmActionCell}>
                <AppButton variant="secondary" onPress={() => setConfirmResetTarget(null)} style={styles.confirmButton}>
                  <Text style={[styles.confirmButtonText, { color: tokens.textPrimary }]}>Cancel</Text>
                </AppButton>
              </View>
              <View style={styles.confirmActionCell}>
                <AppButton
                  onPress={() => void handleResetCycle()}
                  style={[styles.confirmButton, { backgroundColor: tokens.accentPrimary, borderColor: tokens.accentPrimary }]}>
                  <Text style={[styles.confirmButtonText, { color: tokens.bgApp }]}>Reset</Text>
                </AppButton>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Safe to Spend Breakdown Modal */}
      <Modal
        visible={paceBreakdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPaceBreakdownOpen(false)}>
        <View style={styles.confirmHost}>
          <Pressable style={styles.modalScrim} onPress={() => setPaceBreakdownOpen(false)} />
          <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>Daily safe to spend</Text>
            <Text style={[styles.sheetSub, { color: tokens.textMuted }]}>
              Each budget is divided by the days left in its own cycle.
            </Text>
            <View style={{ gap: 8, marginTop: 4 }}>
              {safeToSpend.breakdown.map((item) => (
                <View key={item.id} style={styles.breakdownRow}>
                  <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.breakdownName, { color: tokens.textPrimary }]}>
                      {item.name}
                    </Text>
                    <Text style={[styles.breakdownMeta, { color: tokens.textMuted }]}>
                      {INTERVAL_LABELS[item.interval]} · {item.daysLeft} {item.daysLeft === 1 ? 'day' : 'days'} left
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.breakdownValue,
                      { color: item.remainingCents <= 0 ? tokens.statusExpense : tokens.textPrimary },
                    ]}>
                    {item.remainingCents <= 0
                      ? `Over ${displayCompact(Math.abs(item.remainingCents))}`
                      : `${displayCompact(item.dailyCents)}/day`}
                  </Text>
                </View>
              ))}
            </View>
            <AppButton variant="secondary" onPress={() => setPaceBreakdownOpen(false)} style={{ marginTop: 8 }}>
              <Text style={[styles.confirmButtonText, { color: tokens.textPrimary }]}>Done</Text>
            </AppButton>
          </View>
        </View>
      </Modal>

      {/* Confirm Remove Budget Modal */}
      <Modal
        visible={confirmDeleteTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDeleteTarget(null)}>
        <View style={styles.confirmHost}>
          <Pressable style={styles.modalScrim} onPress={() => setConfirmDeleteTarget(null)} />
          <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            <Text style={[styles.sheetTitle, styles.confirmTitle, { color: tokens.textPrimary }]}>
              Delete {confirmDeleteTarget?.name} budget?
            </Text>
            <Text style={[styles.sheetSub, styles.confirmMessage, { color: tokens.textMuted }]}>
              The budget limit will be removed. Your category and transactions will remain.
            </Text>
            <View style={styles.confirmActions}>
              <View style={styles.confirmActionCell}>
                <AppButton variant="secondary" onPress={() => setConfirmDeleteTarget(null)} style={styles.confirmButton}>
                  <Text style={[styles.confirmButtonText, { color: tokens.textPrimary }]}>Cancel</Text>
                </AppButton>
              </View>
              <View style={styles.confirmActionCell}>
                <AppButton
                  onPress={() => {
                    if (confirmDeleteTarget) {
                      void handleRemoveBudget(confirmDeleteTarget.categoryId, confirmDeleteTarget.name);
                    }
                  }}
                  style={[styles.confirmButton, { backgroundColor: tokens.statusExpense, borderColor: tokens.statusExpense }]}>
                  <Text style={[styles.confirmButtonText, { color: '#FFFFFF' }]}>Delete</Text>
                </AppButton>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Budget Alert Settings Sheet */}
      <Modal
        visible={alertSettingsOpen}
        transparent
        animationType="slide"
        onRequestClose={onCloseAlertSettings}>
        <View style={styles.modalHost}>
          <Pressable style={styles.modalScrim} onPress={onCloseAlertSettings} />
          <View style={[styles.sheet, { backgroundColor: tokens.bgApp, borderColor: tokens.border }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>Budget Alerts</Text>
              <Pressable
                onPress={onCloseAlertSettings}
                style={[styles.closeBtn, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tokens.textMuted} size={15} />
              </Pressable>
            </View>
            <Text style={[styles.sheetSub, { color: tokens.textMuted }]}>
              Get at most one local alert per category, threshold, and month.
            </Text>
            <View style={styles.switchList}>
              <AlertToggleRow
                label="Enable budget alerts"
                description="Master toggle for near-limit & exceeded alerts"
                value={alertSettings.enabled}
                onValueChange={(v) => updateAlerts({ enabled: v })}
              />
              <AlertToggleRow
                label="75% Heads up"
                description="Calm reminder when spending passes three quarters"
                value={alertSettings.warn75}
                disabled={!alertSettings.enabled}
                onValueChange={(v) => updateAlerts({ warn75: v })}
              />
              <AlertToggleRow
                label="90% Near limit"
                description="Warning before reaching the full limit"
                value={alertSettings.warn90}
                disabled={!alertSettings.enabled}
                onValueChange={(v) => updateAlerts({ warn90: v })}
              />
              <AlertToggleRow
                label="100%+ Exceeded"
                description="Alert when a category goes over budget"
                value={alertSettings.warn100}
                disabled={!alertSettings.enabled}
                onValueChange={(v) => updateAlerts({ warn100: v })}
              />
              <AlertToggleRow
                label="Pace alert"
                description="Notify when spending faster than days elapsed"
                value={alertSettings.paceAlert}
                disabled={!alertSettings.enabled}
                onValueChange={(v) => updateAlerts({ paceAlert: v })}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function formatDayHeader(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = today - 86_400_000;
  const txDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  if (txDay === today) return 'Today';
  if (txDay === yesterday) return 'Yesterday';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
}

function BudgetDetailSheet({
  target,
  monthKey,
  isPastMonth,
  displayAmount,
  displayCompact,
  onClose,
  onEditLimit,
  onEditCategory,
  onResetCycle,
  onViewHistory,
  onRemoveBudget,
}: {
  target: { category: CategoryItem; progress: CategoryBudgetProgress } | null;
  monthKey: string;
  isPastMonth: boolean;
  displayAmount: (cents: number) => string;
  displayCompact: (cents: number) => string;
  onClose: () => void;
  onEditLimit: (categoryId: string) => void;
  onEditCategory: (categoryId: string) => void;
  onResetCycle: (target: { category: CategoryItem; progress: CategoryBudgetProgress }) => void;
  onViewHistory: () => void;
  onRemoveBudget: (target: { categoryId: string; name: string }) => void;
}) {
  const { tokens } = useDesignSystem();
  const txState = useCategoryBudgetTransactions(
    target?.category.id ?? null,
    target?.progress.interval ?? 'monthly',
    target?.progress.effectiveFrom ?? null,
    monthKey
  );
  const groupedTransactions = useMemo(() => {
    const groups: { label: string; items: RecentTransaction[] }[] = [];
    const byLabel = new Map<string, RecentTransaction[]>();
    for (const tx of txState.data ?? []) {
      const label = formatDayHeader(tx.timestamp);
      const list = byLabel.get(label);
      if (list) list.push(tx);
      else {
        const next = [tx];
        byLabel.set(label, next);
        groups.push({ label, items: next });
      }
    }
    return groups;
  }, [txState.data]);

  const allocated = target?.progress.allocatedCents ?? 0;
  const spent = target?.progress.spentCents ?? 0;
  const diff = allocated - spent;
  const pct = allocated > 0 ? Math.round((spent / allocated) * 100) : 0;
  const ratio = allocated > 0 ? Math.min(Math.max(spent / allocated, 0), 1) : 0;
  const isOver = pct >= 100;
  const isNear = pct >= 75 && pct < 100;
  const statusColor = isOver
    ? tokens.statusExpense
    : isNear
      ? tokens.statusWarning
      : tokens.accentPrimary;

  return (
    <Modal visible={target !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalHost}>
        <Pressable style={styles.modalScrim} onPress={onClose} />
        {target ? (
          <View style={[styles.detailSheet, { backgroundColor: tokens.bgApp, borderColor: tokens.border }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.detailHeader}>
              <View style={[styles.catIconWrap, { backgroundColor: `${target.category.color}22` }]}>
                <SymbolView
                  name={resolveCategoryIcon(target.category.name, target.category.icon)}
                  tintColor={target.category.color}
                  size={20}
                />
              </View>
              <View style={styles.detailHeaderCopy}>
                <View style={styles.titleCycleRow}>
                  <Text numberOfLines={1} style={[styles.sheetTitle, { color: tokens.textPrimary, flexShrink: 1 }]}>
                    {target.category.name}
                  </Text>
                  <View style={[styles.cyclePill, { backgroundColor: tokens.bgElevated }]}>
                    <Text style={[styles.cycleText, { color: tokens.textMuted }]}>
                      {INTERVAL_LABELS[target.progress.interval] ?? 'Monthly'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.amountLine, { color: tokens.textMuted }]}>
                  <Text style={{ color: tokens.textPrimary, fontWeight: '700' }}>
                    {displayAmount(spent)}
                  </Text>{' '}
                  / {displayAmount(allocated)}
                </Text>
              </View>
              <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tokens.textMuted} size={15} />
              </Pressable>
            </View>

            <View style={[styles.paceTrack, { backgroundColor: tokens.bgElevated }]}>
              <View style={[styles.paceFill, { width: `${ratio * 100}%`, backgroundColor: statusColor }]} />
            </View>

            <View style={styles.activeCardFoot}>
              <Text style={[styles.detailMeta, { color: isOver ? tokens.statusExpense : tokens.textMuted }]}>
                {isOver
                  ? `Over ${displayCompact(Math.abs(diff))}`
                  : `${displayCompact(Math.max(diff, 0))} left`}
                {target.progress.rollover ? ' · Rollover on' : ''}
              </Text>
              <Text style={[styles.pctText, { color: statusColor }]}>{pct}% used</Text>
            </View>

            <View style={styles.quickActionsRow}>
              {!isPastMonth ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onEditLimit(target.category.id)}
                    style={({ pressed }) => [
                      styles.quickActionBtn,
                      { backgroundColor: tokens.bgCard, borderColor: tokens.border },
                      pressed && styles.pressed,
                    ]}>
                    <SymbolView name={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }} tintColor={tokens.accentPrimary} size={15} />
                    <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>Edit limit</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onResetCycle(target)}
                    style={({ pressed }) => [
                      styles.quickActionBtn,
                      { backgroundColor: tokens.bgCard, borderColor: tokens.border },
                      pressed && styles.pressed,
                    ]}>
                    <SymbolView name={{ ios: 'arrow.counterclockwise', android: 'refresh', web: 'refresh' }} tintColor={tokens.textPrimary} size={15} />
                    <Text style={[styles.quickActionText, { color: tokens.textPrimary }]}>Reset cycle</Text>
                  </Pressable>
                </>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={onViewHistory}
                style={({ pressed }) => [
                  styles.quickActionBtn,
                  { backgroundColor: tokens.bgCard, borderColor: tokens.border },
                  pressed && styles.pressed,
                ]}>
                <SymbolView name={{ ios: 'clock.arrow.circlepath', android: 'history', web: 'history' }} tintColor={tokens.textMuted} size={15} />
                <Text style={[styles.quickActionText, { color: tokens.textMuted }]}>History</Text>
              </Pressable>
            </View>

            <ScrollView style={styles.detailScroll} contentContainerStyle={styles.detailScrollContent} showsVerticalScrollIndicator={false}>
              <Text style={[styles.detailSectionLabel, { color: tokens.textMuted }]}>
                THIS CYCLE&apos;S EXPENSES
              </Text>
              {groupedTransactions.length > 0 ? (
                groupedTransactions.map((group) => (
                  <View key={group.label} style={styles.txGroup}>
                    <Text style={[styles.txDayHeader, { color: tokens.textMuted }]}>{group.label}</Text>
                    {group.items.map((tx) => (
                      <View
                        key={tx.id}
                        style={[styles.txRow, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                        <View style={styles.txCopy}>
                          <Text numberOfLines={1} style={[styles.txTitle, { color: tokens.textPrimary }]}>
                            {tx.title || target.category.name}
                          </Text>
                          <View style={styles.txMetaRow}>
                            <Text style={[styles.txTime, { color: tokens.textMuted }]}>
                              {formatTime(tx.timestamp)}
                            </Text>
                            {tx.accountName ? (
                              <View style={[styles.walletBadge, { backgroundColor: tokens.bgElevated }]}>
                                <Text numberOfLines={1} style={[styles.walletBadgeText, { color: tokens.textMuted }]}>
                                  {tx.accountName}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>
                        <Text style={[styles.txAmount, { color: tokens.statusExpense }]}>
                          -{displayAmount(tx.amountCents)}
                        </Text>
                      </View>
                    ))}
                  </View>
                ))
              ) : (
                <View style={[styles.txEmpty, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                  <Text style={[styles.txEmptyTitle, { color: tokens.textPrimary }]}>
                    No expenses logged in this cycle yet
                  </Text>
                  <Text style={[styles.txEmptySub, { color: tokens.textMuted }]}>
                    New expenses in {target.category.name} will appear here automatically.
                  </Text>
                </View>
              )}

              {!isPastMonth ? (
                <View style={styles.secondaryActions}>
                  <ActionRow
                    icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                    label="Edit category icon & color"
                    tint={tokens.textPrimary}
                    onPress={() => onEditCategory(target.category.id)}
                  />
                  <ActionRow
                    icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
                    label="Remove budget limit"
                    tint={tokens.statusExpense}
                    onPress={() =>
                      onRemoveBudget({
                        categoryId: target.category.id,
                        name: target.category.name,
                      })
                    }
                  />
                </View>
              ) : null}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function ActionRow({
  icon,
  label,
  tint,
  onPress,
}: {
  icon: SymbolName;
  label: string;
  tint: string;
  onPress: () => void;
}) {
  const { tokens } = useDesignSystem();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionRow,
        { backgroundColor: tokens.bgCard, borderColor: tokens.border },
        pressed && styles.pressed,
      ]}>
      <SymbolView name={icon} tintColor={tint} size={18} />
      <Text style={[styles.actionLabel, { color: tint }]}>{label}</Text>
      <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tokens.textMuted} size={14} />
    </Pressable>
  );
}

function AlertToggleRow({
  label,
  description,
  value,
  disabled,
  onValueChange,
}: {
  label: string;
  description: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (val: boolean) => void;
}) {
  const { tokens } = useDesignSystem();
  return (
    <View style={[styles.toggleRow, { borderColor: tokens.border, opacity: disabled ? 0.45 : 1 }]}>
      <View style={styles.toggleCopy}>
        <Text style={[styles.toggleLabel, { color: tokens.textPrimary }]}>{label}</Text>
        <Text style={[styles.toggleDesc, { color: tokens.textMuted }]}>{description}</Text>
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ true: tokens.accentPrimary }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 14 },
  heroCard: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 14 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  readOnlyPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  readOnlyPillText: { fontSize: 11, fontWeight: '700' },
  periodStepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  periodLabel: { fontSize: 13, fontWeight: '800', letterSpacing: -0.2 },
  modeToggle: { flexDirection: 'row', borderRadius: 10, padding: 2, gap: 2 },
  modePill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  modeText: { fontSize: 11, fontWeight: '700' },
  legendRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  legendChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { fontSize: 11, fontWeight: '700', maxWidth: 96 },
  emptyCta: { alignSelf: 'center', paddingHorizontal: 18, minHeight: 40 },
  emptyCtaText: { fontSize: 13, fontWeight: '800' },
  kpiRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  kpiCell: { flex: 1, alignItems: 'center', gap: 3 },
  kpiDivider: { width: StyleSheet.hairlineWidth, height: 28 },
  kpiLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  kpiValue: { fontSize: 14, fontWeight: '800' },
  insightPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12 },
  insightText: { fontSize: 11, fontWeight: '700' },
  alertBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 11, borderRadius: 16, borderWidth: 1 },
  alertBannerText: { flex: 1, fontSize: 12, fontWeight: '700' },
  alertBannerAction: { fontSize: 12, fontWeight: '800' },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  filterText: { fontSize: 11, fontWeight: '700' },
  filterDivider: { width: 1, height: 18, marginHorizontal: 2 },
  sectionBlock: { gap: 10 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  addLink: { fontSize: 12, fontWeight: '800' },
  activeCard: { padding: 14, borderRadius: 20, borderWidth: 1, gap: 10 },
  activeCardTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  catIconWrap: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  activeCardTitleWrap: { flex: 1, minWidth: 0, gap: 3 },
  titleCycleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  catName: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  cyclePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  cycleText: { fontSize: 9, fontWeight: '700' },
  amountLine: { fontSize: 11 },
  statusCol: { alignItems: 'flex-end', gap: 3 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusBadgeText: { fontSize: 9, fontWeight: '800' },
  pctText: { fontSize: 11, fontWeight: '800' },
  paceTrack: { height: 7, borderRadius: 99, position: 'relative', overflow: 'visible' },
  paceFill: { height: '100%', borderRadius: 99 },
  paceTick: { position: 'absolute', top: -3, width: 2, height: 13, borderRadius: 1, opacity: 0.7 },
  activeCardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footText: { fontSize: 10, fontWeight: '600' },
  emptyMini: { padding: 16, borderRadius: 16, borderWidth: 1, alignItems: 'center' },
  unbudgetedGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  unbudgetedCard: { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 16, borderWidth: 1 },
  unbudgetedIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  unbudgetedName: { flex: 1, fontSize: 12, fontWeight: '700' },
  setText: { fontSize: 11, fontWeight: '800' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  modalHost: { flex: 1, justifyContent: 'flex-end' },
  modalScrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 32, gap: 10 },
  sheetHandle: { width: 38, height: 4, borderRadius: 3, backgroundColor: '#758078', alignSelf: 'center', marginBottom: 6 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 18, fontWeight: '800' },
  sheetSub: { fontSize: 12, marginBottom: 4 },
  closeBtn: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  actionList: { gap: 8, marginTop: 4 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  actionLabel: { flex: 1, fontSize: 14, fontWeight: '700' },
  switchList: { gap: 4, marginTop: 4 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 12 },
  toggleCopy: { flex: 1, gap: 2 },
  toggleLabel: { fontSize: 14, fontWeight: '700' },
  toggleDesc: { fontSize: 11 },
  confirmHost: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  confirmCard: { width: '100%', maxWidth: 420, borderRadius: 24, borderWidth: 1, padding: 20, gap: 10 },
  confirmTitle: { textAlign: 'center' },
  confirmMessage: { lineHeight: 19, textAlign: 'center' },
  confirmActions: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: 8 },
  confirmActionCell: { flex: 1, minWidth: 0 },
  confirmButton: { width: '100%', minHeight: 46, paddingHorizontal: 8 },
  confirmButtonText: { fontSize: 14, fontWeight: '800', textAlign: 'center' },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  breakdownName: { fontSize: 13, fontWeight: '700' },
  breakdownMeta: { fontSize: 11 },
  breakdownValue: { fontSize: 12, fontWeight: '800' },
  detailSheet: { maxHeight: '82%', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 10 },
  detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  detailHeaderCopy: { flex: 1, minWidth: 0, gap: 2 },
  detailMeta: { fontSize: 11, fontWeight: '600' },
  quickActionsRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  quickActionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1 },
  quickActionText: { fontSize: 12, fontWeight: '700' },
  detailScroll: { maxHeight: 360, marginTop: 2 },
  detailScrollContent: { gap: 10, paddingBottom: 8 },
  detailSectionLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9, marginTop: 2 },
  txGroup: { gap: 6 },
  txDayHeader: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  txCopy: { flex: 1, minWidth: 0, gap: 3 },
  txTitle: { fontSize: 13, fontWeight: '700' },
  txMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  txTime: { fontSize: 11 },
  walletBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, maxWidth: 120 },
  walletBadgeText: { fontSize: 10, fontWeight: '600' },
  txAmount: { fontSize: 13, fontWeight: '800' },
  txEmpty: { padding: 18, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 4 },
  txEmptyTitle: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  txEmptySub: { fontSize: 11, textAlign: 'center' },
  secondaryActions: { gap: 8, marginTop: 6 },
});
