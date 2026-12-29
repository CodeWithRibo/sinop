import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import Animated, { FadeInDown } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { AppButton } from '@/components/app-button';
import { CategoryBudgetSection } from '@/components/category-budget-section';
import { useDesignSystem } from '@/components/design-system-provider';
import { useToast } from '@/components/toast-provider';
import { persistTransactionImage } from '@/utils/transaction-image-storage';
import {
  createCategory,
  deleteCategory,
  deleteCategoryBudget,
  deleteDebt,
  deletePersonalGoal,
  getMonthKey,
  saveCategoryBudget,
  saveDebt,
  savePersonalGoal,
  updateCategory,
  useAccountsWithBalances,
  useCategories,
  useCategoryBudgetFullCycleSpent,
  useCategoryBudgetProgress,
  useDebts,
  usePersonalGoals,
  type BudgetInterval,
  type CategoryBudgetProgress,
  type CategoryKind,
  type DebtRecord,
  type PersonalGoal,
} from '@/db';

type PlanSection = 'overview' | 'budgets' | 'goals' | 'debts';
type EditorState =
  | { kind: 'budget'; categoryId: string | null }
  | { kind: 'category'; categoryId?: string; categoryKind: CategoryKind }
  | { kind: 'goal'; goal?: PersonalGoal }
  | { kind: 'debt'; debt?: DebtRecord }
  | null;
type DeleteState = { kind: 'category' | 'budget' | 'goal' | 'debt'; id: string; label: string } | null;
type SymbolName = NonNullable<ComponentProps<typeof SymbolView>['name']>;
type AccountItem = ReturnType<typeof useAccountsWithBalances>['data'] extends (infer Item)[] | undefined
  ? Item
  : never;
const EMPTY_BUDGETS: CategoryBudgetProgress[] = [];

const INTERVAL_OPTIONS: { label: string; value: BudgetInterval }[] = [
  { label: 'Daily', value: 'daily' },
  { label: 'Weekly', value: 'weekly' },
  { label: '2 weeks', value: 'biweekly' },
  { label: 'Monthly', value: 'monthly' },
  { label: 'Yearly', value: 'annual' },
];
const CATEGORY_COLORS = [
  '#70B77A',
  '#48A99A',
  '#6FA7D8',
  '#A28AD1',
  '#E06D94',
  '#CE7C8B',
  '#E3A858',
  '#7A8B99',
];
const CATEGORY_ICONS = [
  'restaurant',
  'local_cafe',
  'shopping_cart',
  'directions_car',
  'home',
  'bolt',
  'smartphone',
  'wifi',
  'account_balance_wallet',
  'receipt',
  'credit_card',
  'shopping_bag',
  'favorite',
  'school',
  'fitness_center',
  'card_giftcard',
  'pets',
  'headphones',
  'sports_esports',
  'flight',
  'work',
  'local_offer',
  'savings',
  'account_balance',
];
const GOAL_ICONS = ['savings', 'flight', 'home', 'directions_car', 'favorite', 'school', 'work', 'payments'];
const CATEGORY_ICON_NAMES: Record<string, SymbolName> = {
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

function formatMoney(cents: number): string {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function parseCents(value: string): number {
  const amount = Number(value.replace(/,/g, '').trim());
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter a valid amount.');
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents)) throw new Error('Enter a smaller amount.');
  return cents;
}

function formatAmountInput(value: string, complete = false): string {
  const cleaned = value.replace(/,/g, '').replace(/[^\d.]/g, '');
  if (!cleaned) return '';

  const decimalIndex = cleaned.indexOf('.');
  const hasDecimal = decimalIndex >= 0;
  const integerInput = hasDecimal ? cleaned.slice(0, decimalIndex) : cleaned;
  const fractionInput = hasDecimal ? cleaned.slice(decimalIndex + 1).replace(/\./g, '') : '';
  const integer = (integerInput || '0').replace(/^0+(?=\d)/, '');
  const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = fractionInput.slice(0, 2);

  if (complete) return `${groupedInteger}.${fraction.padEnd(2, '0')}`;
  if (hasDecimal) return `${groupedInteger}.${fraction}`;
  return groupedInteger;
}

function parseOptionalDate(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) throw new Error('Use YYYY-MM-DD for the target date.');
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (
    date.getFullYear() !== Number(match[1]) ||
    date.getMonth() !== Number(match[2]) - 1 ||
    date.getDate() !== Number(match[3])
  ) {
    throw new Error('Enter a valid calendar date.');
  }
  return date.getTime();
}

function iconName(key: string): SymbolName {
  return CATEGORY_ICON_NAMES[key] ?? CATEGORY_ICON_NAMES.payments;
}

export default function PlanScreen() {
  const db = useSQLiteContext();
  const { tokens, hideBalances } = useDesignSystem();
  const { showToast } = useToast();
  const expenses = useCategories('expense');
  const incomes = useCategories('income');
  const budgetState = useCategoryBudgetProgress(getMonthKey(), 'all');
  const goalsState = usePersonalGoals();
  const debtsState = useDebts();
  const accountsState = useAccountsWithBalances();
  const params = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<PlanSection>(() =>
    params.section === 'budgets' || params.section === 'goals' || params.section === 'debts'
      ? params.section
      : 'overview'
  );
  useEffect(() => {
    if (params.section === 'budgets' || params.section === 'goals' || params.section === 'debts') {
      setSection(params.section);
    }
  }, [params.section]);
  const [editor, setEditor] = useState<EditorState>(null);
  const [pendingDelete, setPendingDelete] = useState<DeleteState>(null);
  const [alertSettingsOpen, setAlertSettingsOpen] = useState(false);
  const [selectedBudgetMonthKey, setSelectedBudgetMonthKey] = useState(() => getMonthKey());
  const isPastBudgetMonth = selectedBudgetMonthKey < getMonthKey();
  const budgets = budgetState.data ?? EMPTY_BUDGETS;
  const expenseBudgets = budgets.filter((item) => item.kind === 'expense');
  const goals = goalsState.data ?? [];
  const debts = debtsState.data ?? [];
  const accounts = accountsState.data ?? [];
  const selectedCategories = expenses.data ?? [];
  const progressByCategory = useMemo(
    () => new Map(budgets.map((item) => [item.categoryId, item])),
    [budgets]
  );
  const totalBudgetCents = expenseBudgets.reduce((sum, item) => sum + item.allocatedCents, 0);
  const totalSpentCents = expenseBudgets.reduce((sum, item) => sum + item.spentCents, 0);
  const totalGoalCents = goals.reduce((sum, goal) => sum + goal.targetCents, 0);
  const totalSavedCents = goals.reduce((sum, goal) => sum + goal.savedCents, 0);
  const totalDebtCents = debts.reduce((sum, debt) => sum + debt.remainingCents, 0);
  const displayAmount = (value: number) => hideBalances ? '••••••' : formatMoney(value);

  const closeEditor = () => setEditor(null);
  const saveEditor = async (result: () => Promise<void>, successMessage: string) => {
    try {
      await result();
      showToast(successMessage);
      closeEditor();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save your changes.', 'error');
    }
  };

  const removeItem = async () => {
    if (!pendingDelete) return;
    const item = pendingDelete;
    try {
      if (item.kind === 'category') await deleteCategory(db, item.id);
      if (item.kind === 'budget') await deleteCategoryBudget(db, item.id);
      if (item.kind === 'goal') await deletePersonalGoal(db, item.id);
      if (item.kind === 'debt') await deleteDebt(db, item.id);
      showToast(item.kind === 'budget' ? `${item.label} budget removed.` : `${item.label} deleted.`);
      setPendingDelete(null);
      closeEditor();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete this item.', 'error');
    }
  };

  const openSection = (next: PlanSection) => setSection(next);
  const topLabel = section === 'overview'
    ? 'Plan'
    : section === 'budgets'
      ? 'Category budget'
      : section === 'goals'
        ? 'Personal goals'
        : 'Debt tracker';
  const sectionSubtitle = section === 'overview'
    ? 'Budgets, goals, and debt in one place'
    : section === 'budgets'
      ? 'Set clear limits for each category'
      : section === 'goals'
        ? 'Track progress toward what matters'
        : 'Keep balances and due dates in view';

  return (
    <View style={[styles.screen, { backgroundColor: tokens.bgApp }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          {section !== 'overview' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setSection('overview')}
              style={[styles.headerButton, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tokens.textPrimary} size={18} />
            </Pressable>
          ) : null}
          <View style={[styles.headerCopy, section !== 'overview' && styles.headerCopyWithBack]}>
            <Text numberOfLines={1} style={[styles.title, { color: tokens.textPrimary }]}>{topLabel}</Text>
            <Text numberOfLines={1} style={[styles.headerSubtitle, { color: tokens.textMuted }]}>{sectionSubtitle}</Text>
          </View>
          {section === 'budgets' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 36 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Budget alert settings"
                onPress={() => setAlertSettingsOpen(true)}
                style={[styles.headerButton, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                <SymbolView name={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }} tintColor={tokens.textPrimary} size={18} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add category"
                onPress={() => {
                  if (isPastBudgetMonth) {
                    showToast('Switch to the current or a future month to set a budget.');
                    return;
                  }
                  setEditor({ kind: 'category', categoryKind: 'expense' });
                }}
                style={[
                  styles.headerButton,
                  {
                    backgroundColor: tokens.accentPrimary,
                    borderColor: tokens.accentPrimary,
                    opacity: isPastBudgetMonth ? 0.4 : 1,
                  },
                ]}>
                <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={tokens.bgApp} size={19} />
              </Pressable>
            </View>
          ) : null}
        </View>

        {section === 'overview' ? (
          <Animated.View key="overview" entering={FadeInDown.duration(280)} style={styles.overviewContent}>
            <View style={[styles.summaryCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <View style={styles.summaryTop}>
                <View style={[styles.summaryIcon, { backgroundColor: `${tokens.accentPrimary}20` }]}>
                  <SymbolView name={{ ios: 'chart.pie.fill', android: 'pie_chart', web: 'pie_chart' }} tintColor={tokens.accentPrimary} size={22} />
                </View>
                <View style={styles.summaryText}>
                  <Text style={[styles.cardLabel, { color: tokens.textMuted }]}>THIS MONTH&apos;S BUDGETS</Text>
                  <Text style={[styles.summaryAmount, { color: tokens.textPrimary }]}>{displayAmount(totalBudgetCents)}</Text>
                </View>
                <View style={[styles.summaryPill, { backgroundColor: tokens.bgElevated }]}>
                  <Text style={[styles.summaryPillText, { color: tokens.accentPrimary }]}>
                    {expenseBudgets.length} {expenseBudgets.length === 1 ? 'category' : 'categories'}
                  </Text>
                </View>
              </View>
              <ProgressBar value={totalBudgetCents > 0 ? totalSpentCents / totalBudgetCents : 0} color={tokens.accentPrimary} />
              <View style={styles.summaryFoot}>
                <Text style={[styles.smallText, { color: tokens.textMuted }]}>
                  {totalBudgetCents > 0
                    ? `Spent ${displayAmount(totalSpentCents)} · ${displayAmount(Math.max(totalBudgetCents - totalSpentCents, 0))} left`
                    : `Spent ${displayAmount(totalSpentCents)}`}
                </Text>
                {totalBudgetCents > 0 ? (
                  <Text style={[styles.smallText, { color: tokens.textMuted }]}>
                    {Math.round((totalSpentCents / totalBudgetCents) * 100)}% used
                  </Text>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => openSection('budgets')}
                    hitSlop={8}
                    style={({ pressed }) => [styles.summaryCta, pressed && styles.pressed]}>
                    <Text style={[styles.smallText, styles.summaryCtaText, { color: tokens.accentPrimary }]}>
                      Set category limits
                    </Text>
                    <SymbolView
                      name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                      tintColor={tokens.accentPrimary}
                      size={12}
                    />
                  </Pressable>
                )}
              </View>
            </View>

            <View style={styles.overviewSection}>
              <Text style={[styles.sectionHeading, styles.overviewHeading, { color: tokens.textPrimary }]}>Plan your next move</Text>
              <View style={styles.sectionList}>
                <SectionCard
                  title="Category budget"
                  subtitle={expenseBudgets.length ? `${expenseBudgets.length} active limits · ${displayAmount(totalBudgetCents)} allocated` : 'Set flexible limits for spending categories'}
                  metric={expenseBudgets.length ? `${displayAmount(totalSpentCents)} spent` : 'Get started'}
                  icon={{ ios: 'chart.pie.fill', android: 'pie_chart', web: 'pie_chart' }}
                  tint={tokens.accentPrimary}
                  onPress={() => openSection('budgets')}
                />
                <SectionCard
                  title="Personal goals"
                  subtitle={goals.length ? `${goals.length} goals · ${displayAmount(totalSavedCents)} saved` : 'Build toward something that matters to you'}
                  metric={goals.length ? `${displayAmount(totalGoalCents)} target` : 'Create a goal'}
                  icon={{ ios: 'flag.fill', android: 'flag', web: 'flag' }}
                  tint={tokens.statusWarning}
                  onPress={() => openSection('goals')}
                />
                <SectionCard
                  title="Debt"
                  subtitle={debts.length ? `${debts.length} balances to track` : 'Keep e-wallet and bank loans in view'}
                  metric={debts.length ? `${displayAmount(totalDebtCents)} remaining` : 'Add a debt'}
                  icon={{ ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' }}
                  tint={tokens.statusExpense}
                  onPress={() => openSection('debts')}
                />
              </View>
            </View>
          </Animated.View>
        ) : null}

        {section === 'budgets' ? (
          <CategoryBudgetSection
            categories={selectedCategories}
            onEditBudget={(categoryId) => setEditor({ kind: 'budget', categoryId })}
            onEditCategory={(categoryId) => setEditor({ kind: 'category', categoryId, categoryKind: 'expense' })}
            onAddCategory={() => setEditor({ kind: 'category', categoryKind: 'expense' })}
            alertSettingsOpen={alertSettingsOpen}
            onCloseAlertSettings={() => setAlertSettingsOpen(false)}
            onMonthChange={setSelectedBudgetMonthKey}
          />
        ) : null}

        {section === 'goals' ? (
          <>
            <View style={[styles.goalSummary, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <Text style={[styles.cardLabel, { color: tokens.textMuted }]}>SAVED TOWARD GOALS</Text>
              <Text style={[styles.summaryAmount, { color: tokens.textPrimary }]}>{displayAmount(totalSavedCents)}</Text>
              <Text style={[styles.smallText, { color: tokens.textMuted }]}>of {displayAmount(totalGoalCents)} total target</Text>
            </View>
            <AppButton onPress={() => setEditor({ kind: 'goal' })} style={styles.addButton}>
              <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={tokens.bgApp} size={17} />
              <Text style={[styles.buttonText, { color: tokens.bgApp }]}>Create a goal</Text>
            </AppButton>
            {goals.length ? goals.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                displayAmount={displayAmount}
                onPress={() => setEditor({ kind: 'goal', goal })}
                onDelete={() => setPendingDelete({ kind: 'goal', id: goal.id, label: goal.name })}
              />
            )) : (
              <EmptyCard title="Start with a goal" message="Set a target amount and track your progress locally." />
            )}
          </>
        ) : null}

        {section === 'debts' ? (
          <>
            <View style={[styles.debtSummary, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
              <View style={[styles.summaryIcon, { backgroundColor: `${tokens.statusExpense}20` }]}>
                <SymbolView name={{ ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' }} tintColor={tokens.statusExpense} size={22} />
              </View>
              <View style={styles.summaryText}>
                <Text style={[styles.cardLabel, { color: tokens.textMuted }]}>TOTAL REMAINING</Text>
                <Text style={[styles.summaryAmount, { color: tokens.textPrimary }]}>{displayAmount(totalDebtCents)}</Text>
              </View>
            </View>
            <AppButton onPress={() => setEditor({ kind: 'debt' })} style={styles.addButton}>
              <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={tokens.bgApp} size={17} />
              <Text style={[styles.buttonText, { color: tokens.bgApp }]}>Add a debt</Text>
            </AppButton>
            {debts.length ? debts.map((debt) => (
              <DebtCard
                key={debt.id}
                debt={debt}
                displayAmount={displayAmount}
                onPress={() => setEditor({ kind: 'debt', debt })}
                onDelete={() => setPendingDelete({ kind: 'debt', id: debt.id, label: debt.name })}
              />
            )) : (
              <EmptyCard title="No debts to track" message="Add a bank or e-wallet loan to keep its balance visible." />
            )}
          </>
        ) : null}

        {(budgetState.error || goalsState.error || debtsState.error || expenses.error || incomes.error) ? (
          <Text style={[styles.errorText, { color: tokens.statusExpense }]}>
            {budgetState.error?.message ?? goalsState.error?.message ?? debtsState.error?.message ?? expenses.error?.message ?? incomes.error?.message}
          </Text>
        ) : null}
      </ScrollView>

      {editor ? (
        <PlanEditor
          key={editorKey(editor)}
          visible
          editor={editor}
          accounts={accounts}
          categories={expenses.data ?? []}
          progressByCategory={progressByCategory}
          onClose={closeEditor}
          onSave={saveEditor}
          onError={(message) => showToast(message, 'error')}
          onDeleteCategory={(id, label) => setPendingDelete({ kind: 'category', id, label })}
          onDeleteBudget={(id, label) => setPendingDelete({ kind: 'budget', id, label })}
          isPastBudgetMonth={isPastBudgetMonth}
        />
      ) : null}
      <ConfirmDelete
        item={pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={removeItem}
      />
    </View>
  );
}

function editorKey(editor: Exclude<EditorState, null>): string {
  if (editor.kind === 'budget' || editor.kind === 'category') {
    return `${editor.kind}:${editor.categoryId ?? 'new'}`;
  }
  if (editor.kind === 'goal') return `goal:${editor.goal?.id ?? 'new'}`;
  return `debt:${editor.debt?.id ?? 'new'}`;
}

function SectionCard({
  title,
  subtitle,
  metric,
  icon,
  tint,
  onPress,
}: {
  title: string;
  subtitle: string;
  metric: string;
  icon: SymbolName;
  tint: string;
  onPress: () => void;
}) {
  const { tokens } = useDesignSystem();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.sectionCard,
        { backgroundColor: tokens.bgCard, borderColor: tokens.border },
        pressed && styles.cardPressed,
      ]}>
      <View style={[styles.sectionIcon, { backgroundColor: `${tint}20` }]}>
        <SymbolView name={icon} tintColor={tint} size={21} />
      </View>
      <View style={styles.sectionCopy}>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{title}</Text>
        <Text numberOfLines={1} style={[styles.cardSubtitle, { color: tokens.textMuted }]}>{subtitle}</Text>
        <Text style={[styles.sectionMetric, { color: tint }]}>{metric}</Text>
      </View>
      <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tokens.textMuted} size={16} />
    </Pressable>
  );
}

function CategoryBudgetCard({
  category,
  kind,
  progress,
  onPress,
  onEdit,
}: {
  category: { id: string; name: string; icon: string; color: string };
  kind: CategoryKind;
  progress?: CategoryBudgetProgress;
  onPress: () => void;
  onEdit: () => void;
}) {
  const { tokens, hideBalances } = useDesignSystem();
  const allocated = progress?.allocatedCents ?? 0;
  const spent = progress?.spentCents ?? 0;
  const displayAmount = (value: number) => hideBalances ? '••••••' : formatMoney(value);
  return (
    <View style={[styles.categoryCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.categoryMain}>
        <View style={[styles.categoryIcon, { backgroundColor: `${category.color}20` }]}>
          <SymbolView name={iconName(category.icon)} tintColor={category.color} size={18} />
        </View>
        <View style={styles.categoryCopy}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{category.name}</Text>
          {progress ? (
            <>
              <Text style={[styles.categoryAmount, { color: tokens.textMuted }]}>
                {displayAmount(spent)} {kind === 'expense' ? 'spent' : 'earned'} <Text style={{ color: tokens.textMuted }}>of {displayAmount(allocated)}</Text>
              </Text>
              <ProgressBar value={allocated > 0 ? spent / allocated : 0} color={progress.isOverBudget ? tokens.statusExpense : category.color} compact />
              <Text style={[styles.categoryMeta, { color: progress.isOverBudget ? tokens.statusExpense : tokens.textMuted }]}>
                {progress.allocationType === 'percent'
                  ? `${(progress.allocationValue / 100).toFixed(progress.allocationValue % 100 ? 2 : 0)}% of income`
                  : INTERVAL_OPTIONS.find((item) => item.value === progress.interval)?.label ?? 'Monthly'}
                {progress.rollover ? ' · rolls over' : ''}
              </Text>
            </>
          ) : (
            <Text style={[styles.categoryMeta, { color: tokens.textMuted }]}>Tap to set a limit</Text>
          )}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Edit ${category.name}`}
        onPress={onEdit}
        style={[styles.iconButton, { backgroundColor: tokens.bgElevated }]}>
        <SymbolView name={{ ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' }} tintColor={tokens.textMuted} size={18} />
      </Pressable>
    </View>
  );
}

function ProgressBar({ value, color, compact = false }: { value: number; color: string; compact?: boolean }) {
  const { tokens } = useDesignSystem();
  return (
    <View style={[styles.progressTrack, compact && styles.progressTrackCompact, { backgroundColor: tokens.bgElevated }]}>
      <View style={[styles.progressFill, { width: `${Math.min(Math.max(value, 0), 1) * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

function GoalCard({
  goal,
  displayAmount,
  onPress,
  onDelete,
}: {
  goal: PersonalGoal;
  displayAmount: (value: number) => string;
  onPress: () => void;
  onDelete: () => void;
}) {
  const { tokens } = useDesignSystem();
  const progress = Math.min(goal.savedCents / goal.targetCents, 1);
  const remaining = Math.max(goal.targetCents - goal.savedCents, 0);
  return (
    <View style={[styles.goalCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.goalMain}>
        <View style={styles.goalProgressWrap}>
          <Svg width={92} height={92} viewBox="0 0 92 92" style={StyleSheet.absoluteFill}>
            <Circle cx="46" cy="46" r="41" fill="none" stroke={tokens.bgElevated} strokeWidth="4" />
            <Circle
              cx="46"
              cy="46"
              r="41"
              fill="none"
              stroke={goal.color}
              strokeWidth="4"
              strokeDasharray={`${2 * Math.PI * 41}`}
              strokeDashoffset={`${2 * Math.PI * 41 * (1 - progress)}`}
              strokeLinecap="round"
              rotation="-90"
              origin="46, 46"
            />
          </Svg>
          <View style={[styles.goalImageWrap, { backgroundColor: `${goal.color}20` }]}>
            {goal.imageUri ? (
              <Image source={{ uri: goal.imageUri }} style={styles.goalImage} />
            ) : (
              <SymbolView name={iconName(goal.icon)} tintColor={goal.color} size={26} />
            )}
          </View>
          <View style={[styles.goalPercentBadge, { backgroundColor: tokens.bgElevated, borderColor: tokens.bgCard }]}>
            <Text style={[styles.goalPercent, { color: tokens.textPrimary }]}>{Math.round(progress * 100)}%</Text>
          </View>
        </View>
        <View style={styles.goalCopy}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{goal.name}</Text>
          <View style={styles.goalAmountLine}>
            <Text style={[styles.goalAmountLabel, { color: tokens.textMuted }]}>SAVED</Text>
            <Text style={[styles.goalAmountValue, { color: tokens.textPrimary }]}>{displayAmount(goal.savedCents)}</Text>
          </View>
          <View style={styles.goalAmountLine}>
            <Text style={[styles.goalAmountLabel, { color: tokens.textMuted }]}>REMAINING</Text>
            <Text style={[styles.goalAmountValue, { color: tokens.textPrimary }]}>{displayAmount(remaining)}</Text>
          </View>
          <View style={styles.goalAmountLine}>
            <Text style={[styles.goalAmountLabel, { color: tokens.textMuted }]}>GOAL</Text>
            <Text style={[styles.goalAmountValue, { color: tokens.textPrimary }]}>{displayAmount(goal.targetCents)}</Text>
          </View>
          <Text numberOfLines={1} style={[styles.categoryMeta, { color: tokens.textMuted }]}>
            {goal.targetDate
              ? `Target ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(goal.targetDate))}`
              : 'No target date'}
          </Text>
          {goal.accountName ? (
            <Text numberOfLines={1} style={[styles.categoryMeta, { color: tokens.textMuted }]}>
              Saved from {goal.accountName}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${goal.name}`} onPress={onDelete} style={styles.deleteIcon}>
        <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tokens.textMuted} size={17} />
      </Pressable>
    </View>
  );
}

function DebtCard({
  debt,
  displayAmount,
  onPress,
  onDelete,
}: {
  debt: DebtRecord;
  displayAmount: (value: number) => string;
  onPress: () => void;
  onDelete: () => void;
}) {
  const { tokens } = useDesignSystem();
  const paid = Math.max(debt.originalCents - debt.remainingCents, 0);
  const progress = debt.originalCents ? paid / debt.originalCents : 0;
  return (
    <View style={[styles.itemCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.itemMain}>
        <View style={[styles.sectionIcon, { backgroundColor: `${tokens.statusExpense}20` }]}>
          <SymbolView name={debt.accountIcon ? iconName(debt.accountIcon) : iconName('payments')} tintColor={tokens.statusExpense} size={21} />
        </View>
        <View style={styles.sectionCopy}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{debt.name}</Text>
          <Text style={[styles.cardSubtitle, { color: tokens.textMuted }]}>
            {debt.lender}{debt.accountName ? ` · ${debt.accountName}` : ''}
          </Text>
          <ProgressBar value={progress} color={tokens.statusExpense} compact />
          <Text style={[styles.categoryMeta, { color: tokens.textMuted }]}>
            {displayAmount(debt.remainingCents)} remaining of {displayAmount(debt.originalCents)}
            {debt.dueDate ? ` · Due ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(debt.dueDate))}` : ''}
          </Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${debt.name}`} onPress={onDelete} style={styles.deleteIcon}>
        <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tokens.textMuted} size={17} />
      </Pressable>
    </View>
  );
}

function EmptyCard({ title, message }: { title: string; message: string }) {
  const { tokens } = useDesignSystem();
  return (
    <View style={[styles.emptyCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
      <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{title}</Text>
      <Text style={[styles.cardSubtitle, styles.centerText, { color: tokens.textMuted }]}>{message}</Text>
    </View>
  );
}

function PlanEditor({
  visible,
  editor,
  accounts,
  categories,
  progressByCategory,
  onClose,
  onSave,
  onError,
  onDeleteCategory,
  onDeleteBudget,
  isPastBudgetMonth = false,
}: {
  visible: boolean;
  editor: EditorState;
  accounts: AccountItem[];
  categories: { id: string; name: string; icon: string; color: string }[];
  progressByCategory: Map<string, CategoryBudgetProgress>;
  onClose: () => void;
  onSave: (result: () => Promise<void>, message: string) => Promise<void>;
  onError: (message: string) => void;
  onDeleteCategory: (id: string, label: string) => void;
  onDeleteBudget: (id: string, label: string) => void;
  isPastBudgetMonth?: boolean;
}) {
  const db = useSQLiteContext();
  const { tokens, hideBalances } = useDesignSystem();
  const [selectedBudgetCategoryId, setSelectedBudgetCategoryId] = useState<string | null>(
    editor?.kind === 'budget' ? editor.categoryId : null
  );
  const category = editor?.kind === 'budget'
    ? categories.find((item) => item.id === selectedBudgetCategoryId)
    : editor?.kind === 'category'
      ? categories.find((item) => item.id === editor.categoryId)
      : undefined;
  const progress = category ? progressByCategory.get(category.id) : undefined;
  const goal = editor?.kind === 'goal' ? editor.goal : undefined;
  const debt = editor?.kind === 'debt' ? editor.debt : undefined;
  const [name, setName] = useState(category?.name ?? goal?.name ?? debt?.name ?? '');
  const [amount, setAmount] = useState(editor?.kind === 'budget' && progress
    ? formatAmountInput((progress.allocatedCents / 100).toFixed(2), true)
    : goal
      ? formatAmountInput((goal.targetCents / 100).toFixed(2), true)
      : debt
        ? formatAmountInput((debt.originalCents / 100).toFixed(2), true)
        : '');
  const [saved, setSaved] = useState(goal
    ? formatAmountInput((goal.manualSavedCents / 100).toFixed(2), true)
    : debt
      ? formatAmountInput((debt.remainingCents / 100).toFixed(2), true)
      : '');
  const [lender, setLender] = useState(debt?.lender ?? '');
  const [dueDate, setDueDate] = useState(
    goal?.targetDate ? dateInputValue(goal.targetDate) : debt?.dueDate ? dateInputValue(debt.dueDate) : ''
  );
  const [interval, setInterval] = useState<BudgetInterval>(progress?.interval ?? 'monthly');
  const [rollover, setRollover] = useState(progress?.rollover ?? false);
  const [startFresh, setStartFresh] = useState(progress ? progress.effectiveFrom !== null : false);
  const hasSavedReset = progress?.effectiveFrom !== null && progress?.effectiveFrom !== undefined;
  const fullCycleSpentState = useCategoryBudgetFullCycleSpent(
    editor?.kind === 'budget' ? selectedBudgetCategoryId : null,
    interval
  );
  const parsedBudgetAmountCents = useMemo(() => {
    const cleaned = amount.replace(/,/g, '').trim();
    if (!cleaned) return null;
    const value = Number(cleaned);
    if (!Number.isFinite(value) || value <= 0) return null;
    const cents = Math.round(value * 100);
    return Number.isSafeInteger(cents) ? cents : null;
  }, [amount]);
  const previewLimitCents = parsedBudgetAmountCents ?? progress?.allocatedCents ?? 0;
  const previewSpentCents = startFresh
    ? (hasSavedReset && progress ? progress.spentCents : 0)
    : (fullCycleSpentState.data ?? progress?.spentCents ?? 0);
  const [color, setColor] = useState(category?.color ?? goal?.color ?? CATEGORY_COLORS[0]);
  const [icon, setIcon] = useState(
    goal?.icon ?? category?.icon ?? (editor?.kind === 'goal' ? 'savings' : CATEGORY_ICONS[0])
  );
  const [iconsExpanded, setIconsExpanded] = useState(false);
  const [inlineBudgetOpen, setInlineBudgetOpen] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(debt?.accountId ?? null);
  const [linkedGoalAccountId, setLinkedGoalAccountId] = useState<string | null>(goal?.accountId ?? null);
  const [goalImageUri, setGoalImageUri] = useState<string | null>(goal?.imageUri ?? null);
  const [pickingGoalImage, setPickingGoalImage] = useState(false);
  const linkedGoalAccounts = accounts;
  const linkedGoalAccount = linkedGoalAccounts.find((account) => account.id === linkedGoalAccountId);

  const trimmedName = name.trim();
  const normalizedName = trimmedName.toLowerCase();
  const otherCategories = editor?.kind === 'category'
    ? categories.filter((item) => item.id !== editor.categoryId)
    : [];
  const exactDuplicate = normalizedName.length > 0
    ? otherCategories.find((item) => item.name.trim().toLowerCase() === normalizedName)
    : undefined;
  const similarCategory = !exactDuplicate && normalizedName.length >= 3
    ? otherCategories.find((item) => {
        const other = item.name.trim().toLowerCase();
        return other === `${normalizedName}s` || `${other}s` === normalizedName;
      })
    : undefined;

  const rawInlineBudget = amount.replace(/,/g, '').trim();
  const inlineBudgetEntered = editor?.kind === 'category' && !editor.categoryId && rawInlineBudget.length > 0;
  const parsedInlineBudget = inlineBudgetEntered ? Number(rawInlineBudget) : null;
  const inlineBudgetValid = !inlineBudgetEntered || (parsedInlineBudget !== null && Number.isFinite(parsedInlineBudget) && parsedInlineBudget > 0);
  const hasValidInlineBudget = inlineBudgetEntered && inlineBudgetValid && (parsedInlineBudget ?? 0) > 0;

  const saveDisabled =
    (editor?.kind === 'category' && (!trimmedName || Boolean(exactDuplicate) || !inlineBudgetValid)) ||
    (editor?.kind === 'budget' && !selectedBudgetCategoryId);

  const title = editor?.kind === 'budget'
    ? category?.name ?? 'Set category budget'
    : editor?.kind === 'category'
      ? editor.categoryId ? 'Edit category' : 'New category'
      : editor?.kind === 'goal'
        ? goal ? 'Edit goal' : 'New personal goal'
        : debt ? 'Edit debt' : 'Add debt';

  const save = async () => {
    if (!editor) return;
    if (editor.kind === 'budget') {
      if (isPastBudgetMonth) {
        throw new Error('Switch to the current or a future month to set a budget.');
      }
      if (!selectedBudgetCategoryId) throw new Error('Select a category first.');
      const amountCents = parseCents(amount);
      await onSave(
        () => saveCategoryBudget(db, {
          categoryId: selectedBudgetCategoryId,
          interval,
          allocationType: 'fixed',
          amountCents,
          allocationValue: 0,
          rollover,
          effectiveFrom: startFresh
            ? (hasSavedReset && progress ? progress.effectiveFrom : Date.now())
            : null,
        }),
        'Category budget saved.'
      );
      return;
    }
    if (editor.kind === 'category') {
      if (!trimmedName) throw new Error('Enter a category name.');
      if (exactDuplicate) throw new Error('This category already exists.');
      const categoryData = { name: trimmedName, icon, color };
      await onSave(
        async () => {
          if (editor.categoryId) {
            await updateCategory(db, editor.categoryId, categoryData);
          } else {
            const createdCategoryId = await createCategory(db, { ...categoryData, kind: 'expense' });
            if (hasValidInlineBudget) {
              const amountCents = parseCents(amount);
              await saveCategoryBudget(db, {
                categoryId: createdCategoryId,
                interval,
                allocationType: 'fixed',
                amountCents,
                allocationValue: 0,
                rollover: false,
                effectiveFrom: startFresh
            ? (hasSavedReset && progress ? progress.effectiveFrom : Date.now())
            : null,
              });
            }
          }
        },
        editor.categoryId
          ? 'Category updated.'
          : hasValidInlineBudget
            ? 'Category added & budget set.'
            : 'Category added.'
      );
      return;
    }
    if (editor.kind === 'goal') {
      const targetDate = parseOptionalDate(dueDate);
      const targetCents = parseCents(amount);
      const manuallySavedCents = parseCents(saved || '0');
      await onSave(
        async () => {
          await savePersonalGoal(db, {
            id: goal?.id,
            name,
            targetCents,
            savedCents: linkedGoalAccountId ? Math.min(manuallySavedCents, targetCents) : manuallySavedCents,
            targetDate,
            accountId: linkedGoalAccountId,
            icon,
            color,
            imageUri: goalImageUri,
          });
        },
        goal ? 'Goal updated.' : 'Goal created.'
      );
      return;
    }
    const targetDate = parseOptionalDate(dueDate);
    const originalCents = parseCents(amount);
    await onSave(
      async () => {
        await saveDebt(db, {
          id: debt?.id,
          name,
          lender,
          originalCents,
          remainingCents: parseCents(saved || amount),
          dueDate: targetDate,
          accountId,
        });
      },
      debt ? 'Debt updated.' : 'Debt added.'
    );
  };

  const chooseGoalImage = async () => {
    setPickingGoalImage(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled) return;
      const selectedImage = result.assets[0];
      if (!selectedImage?.uri) throw new Error('The selected photo could not be opened.');
      setGoalImageUri(await persistTransactionImage(selectedImage.uri));
    } catch (pickerError) {
      onError(pickerError instanceof Error ? pickerError.message : 'Could not open the selected photo.');
    } finally {
      setPickingGoalImage(false);
    }
  };

  const handleSave = () => {
    void save().catch((error: unknown) => {
      onError(error instanceof Error ? error.message : 'Could not save your changes.');
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalHost}>
        <Pressable style={styles.modalScrim} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: tokens.bgApp, borderColor: tokens.border }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: tokens.textPrimary }]}>{title}</Text>
            <Pressable onPress={onClose} style={[styles.closeButton, { backgroundColor: tokens.bgElevated }]}>
              <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tokens.textMuted} size={16} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.formContent}>
            {editor?.kind === 'budget' ? (
              <>
                <Text style={[styles.formHint, { color: tokens.textMuted }]}>Choose the limit, how often it resets, and whether unused funds carry forward.</Text>
                {editor.categoryId === null ? (
                  <>
                    <FieldLabel>Category</FieldLabel>
                    <View style={styles.chipWrap}>
                      {categories.map((item) => (
                        <ChoiceChip
                          key={item.id}
                          label={item.name}
                          selected={selectedBudgetCategoryId === item.id}
                          onPress={() => setSelectedBudgetCategoryId(item.id)}
                        />
                      ))}
                    </View>
                  </>
                ) : null}
                <FieldLabel>Budget amount (₱)</FieldLabel>
                <TextInput
                  keyboardType="decimal-pad"
                  placeholder="5000.00"
                  placeholderTextColor={tokens.textMuted}
                  value={amount}
                  onChangeText={(value) => setAmount(formatAmountInput(value))}
                  onBlur={() => {
                    if (amount) setAmount(formatAmountInput(amount, true));
                  }}
                  style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]}
                />
                <View style={styles.chipWrap}>
                  {['500', '1000', '2000', '5000'].map((preset) => (
                    <ChoiceChip
                      key={preset}
                      label={`₱${Number(preset).toLocaleString('en-PH')}`}
                      selected={amount.replace(/,/g, '') === `${preset}.00` || amount.replace(/,/g, '') === preset}
                      onPress={() => setAmount(formatAmountInput(preset, true))}
                    />
                  ))}
                </View>
                <FieldLabel>Interval</FieldLabel>
                <View style={styles.chipWrap}>
                  {INTERVAL_OPTIONS.map((item) => (
                    <ChoiceChip key={item.value} label={item.label} selected={interval === item.value} onPress={() => setInterval(item.value)} />
                  ))}
                </View>
                <View style={[styles.switchRow, { borderColor: tokens.border }]}>
                  <View style={styles.switchCopy}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Rollover unused funds</Text>
                    <Text style={[styles.formHint, { color: tokens.textMuted }]}>Carry what remains into the next period</Text>
                  </View>
                  <Switch value={rollover} onValueChange={setRollover} trackColor={{ true: tokens.accentPrimary }} />
                </View>
                <View style={[styles.switchRow, { borderColor: tokens.border }]}>
                  <View style={styles.switchCopy}>
                    <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Start fresh from now</Text>
                    <Text style={[styles.formHint, { color: tokens.textMuted }]}>
                      {startFresh
                        ? 'Reset tracking from right now (older expenses excluded)'
                        : 'Count all expenses across the entire current period'}
                    </Text>
                  </View>
                  <Switch value={startFresh} onValueChange={setStartFresh} trackColor={{ true: tokens.accentPrimary }} />
                </View>
                <Text style={[styles.formHint, { color: tokens.textMuted }]}>
                  Current period: {hideBalances ? '••••••' : formatMoney(previewSpentCents)} used of {hideBalances ? '••••••' : formatMoney(previewLimitCents)}
                </Text>
                {progress && selectedBudgetCategoryId ? (
                  <Pressable
                    onPress={() => onDeleteBudget(selectedBudgetCategoryId, category?.name ?? 'this')}
                    style={styles.deleteAction}>
                    <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tokens.statusExpense} size={17} />
                    <Text style={[styles.deleteText, { color: tokens.statusExpense }]}>Remove budget</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}

            {editor?.kind === 'category' ? (
              <>
                <View style={styles.previewLabelRow}>
                  <FieldLabel>Category name</FieldLabel>
                  {name.length >= 18 ? (
                    <Text style={[styles.charHint, { color: name.length >= 24 ? tokens.statusWarning : tokens.textMuted }]}>
                      {name.length}/24
                    </Text>
                  ) : null}
                </View>
                <View style={styles.namePreviewRow}>
                  <View style={[styles.livePreviewBadge, { backgroundColor: `${color}22`, borderColor: `${color}55` }]}>
                    <SymbolView name={iconName(icon)} tintColor={color} size={20} />
                  </View>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    maxLength={24}
                    placeholder="e.g. Pet care"
                    placeholderTextColor={tokens.textMuted}
                    style={[styles.input, styles.nameInputFlex, { backgroundColor: tokens.bgCard, borderColor: exactDuplicate ? tokens.statusExpense : tokens.border, color: tokens.textPrimary }]}
                  />
                </View>
                {exactDuplicate ? (
                  <Text style={[styles.validationText, { color: tokens.statusExpense }]}>
                    This category already exists
                  </Text>
                ) : similarCategory ? (
                  <Text style={[styles.validationText, { color: tokens.statusWarning }]}>
                    Similar to existing category: {similarCategory.name}
                  </Text>
                ) : null}

                <View style={styles.pickerHeaderRow}>
                  <FieldLabel>Icon</FieldLabel>
                  <Pressable hitSlop={8} onPress={() => setIconsExpanded((prev) => !prev)}>
                    <Text style={[styles.moreLessText, { color: tokens.accentPrimary }]}>
                      {iconsExpanded ? 'Less' : 'More'}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.iconGrid}>
                  {(iconsExpanded ? CATEGORY_ICONS : CATEGORY_ICONS.slice(0, 6)).map((item) => {
                    const selected = icon === item;
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setIcon(item)}
                        style={[
                          styles.iconGridCell,
                          {
                            backgroundColor: selected ? `${color}22` : tokens.bgCard,
                            borderColor: selected ? color : tokens.border,
                          },
                        ]}>
                        <SymbolView name={iconName(item)} tintColor={selected ? color : tokens.textMuted} size={20} />
                      </Pressable>
                    );
                  })}
                </View>

                <FieldLabel>Color</FieldLabel>
                <View style={styles.colorRow}>
                  {CATEGORY_COLORS.map((item) => {
                    const selected = color === item;
                    return (
                      <Pressable
                        key={item}
                        accessibilityLabel={`Select ${item} category color`}
                        accessibilityState={{ selected }}
                        onPress={() => setColor(item)}
                        style={[styles.colorChoice, { backgroundColor: item }]}>
                        {selected ? (
                          <SymbolView
                            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                            tintColor="#FFFFFF"
                            size={15}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>

                {!editor.categoryId ? (
                  <View style={[styles.inlineBudgetCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setInlineBudgetOpen((prev) => !prev)}
                      style={styles.inlineBudgetHeader}>
                      <View style={styles.inlineBudgetCopy}>
                        <Text style={[styles.fieldLabel, { color: tokens.textPrimary, marginTop: 0 }]}>
                          Set a budget now (optional)
                        </Text>
                        <Text style={[styles.formHint, { color: tokens.textMuted }]}>
                          Leave blank to add it as unbudgeted
                        </Text>
                      </View>
                      <SymbolView
                        name={{
                          ios: inlineBudgetOpen ? 'chevron.up' : 'chevron.down',
                          android: inlineBudgetOpen ? 'expand_less' : 'expand_more',
                          web: inlineBudgetOpen ? 'expand_less' : 'expand_more',
                        }}
                        tintColor={tokens.textMuted}
                        size={18}
                      />
                    </Pressable>

                    {inlineBudgetOpen ? (
                      <View style={styles.inlineBudgetBody}>
                        <TextInput
                          keyboardType="decimal-pad"
                          placeholder="₱0.00"
                          placeholderTextColor={tokens.textMuted}
                          value={amount}
                          onChangeText={(value) => setAmount(formatAmountInput(value))}
                          onBlur={() => {
                            if (amount) setAmount(formatAmountInput(amount, true));
                          }}
                          style={[
                            styles.input,
                            {
                              backgroundColor: tokens.bgApp,
                              borderColor: inlineBudgetValid ? tokens.border : tokens.statusExpense,
                              color: tokens.textPrimary,
                            },
                          ]}
                        />
                        {!inlineBudgetValid ? (
                          <Text style={[styles.validationText, { color: tokens.statusExpense }]}>
                            Enter a valid limit greater than 0
                          </Text>
                        ) : null}
                        <View style={styles.chipWrap}>
                          {['500', '1000', '2000', '5000'].map((preset) => (
                            <ChoiceChip
                              key={preset}
                              label={`₱${Number(preset).toLocaleString('en-PH')}`}
                              selected={amount.replace(/,/g, '') === `${preset}.00` || amount.replace(/,/g, '') === preset}
                              onPress={() => setAmount(formatAmountInput(preset, true))}
                            />
                          ))}
                        </View>
                        {hasValidInlineBudget ? (
                          <>
                            <FieldLabel>Interval</FieldLabel>
                            <View style={styles.chipWrap}>
                              {INTERVAL_OPTIONS.map((item) => (
                                <ChoiceChip
                                  key={item.value}
                                  label={item.label}
                                  selected={interval === item.value}
                                  onPress={() => setInterval(item.value)}
                                />
                              ))}
                            </View>
                            <View style={[styles.switchRow, { borderColor: tokens.border }]}>
                              <View style={styles.switchCopy}>
                                <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>Start fresh from today</Text>
                                <Text style={[styles.formHint, { color: tokens.textMuted }]}>
                                  {startFresh
                                    ? 'Earlier transactions will not deduct from this budget'
                                    : 'Include earlier transactions in this period'}
                                </Text>
                              </View>
                              <Switch value={startFresh} onValueChange={setStartFresh} trackColor={{ true: tokens.accentPrimary }} />
                            </View>
                          </>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {editor.categoryId ? (
                  <Pressable onPress={() => onDeleteCategory(editor.categoryId ?? '', name)} style={styles.deleteAction}>
                    <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} tintColor={tokens.statusExpense} size={17} />
                    <Text style={[styles.deleteText, { color: tokens.statusExpense }]}>Delete category</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}

            {editor?.kind === 'goal' ? (
              <>
                <FieldLabel>Goal name</FieldLabel>
                <TextInput value={name} onChangeText={setName} placeholder="e.g. Emergency fund" placeholderTextColor={tokens.textMuted} style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]} />
                <FieldLabel>Target amount (PHP)</FieldLabel>
                <TextInput keyboardType="decimal-pad" value={amount} onChangeText={(value) => setAmount(formatAmountInput(value))} onBlur={() => { if (amount) setAmount(formatAmountInput(amount, true)); }} placeholder="50,000.00" placeholderTextColor={tokens.textMuted} style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]} />
                <FieldLabel>Link account (optional)</FieldLabel>
                <View style={styles.chipWrap}>
                  <ChoiceChip label="Manual savings" selected={!linkedGoalAccountId} onPress={() => setLinkedGoalAccountId(null)} />
                  {linkedGoalAccounts.map((account) => (
                    <ChoiceChip
                      key={account.id}
                      label={account.name}
                      selected={linkedGoalAccountId === account.id}
                      onPress={() => setLinkedGoalAccountId(account.id)}
                    />
                  ))}
                </View>
                {linkedGoalAccount ? (
                  <View style={[styles.linkedBalanceCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                    <View style={styles.linkedBalanceCopy}>
                      <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>{linkedGoalAccount.name} balance</Text>
                      <Text style={[styles.formHint, { color: tokens.textMuted }]}>Updates automatically from this account</Text>
                    </View>
                    <Text style={[styles.linkedBalanceAmount, { color: tokens.textPrimary }]}>
                      {hideBalances ? '••••••' : formatMoney(Math.max(linkedGoalAccount.balanceCents, 0))}
                    </Text>
                  </View>
                ) : (
                  <>
                    <FieldLabel>Already saved (PHP)</FieldLabel>
                    <TextInput keyboardType="decimal-pad" value={saved} onChangeText={(value) => setSaved(formatAmountInput(value))} onBlur={() => { if (saved) setSaved(formatAmountInput(saved, true)); }} placeholder="0.00" placeholderTextColor={tokens.textMuted} style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]} />
                  </>
                )}
                <DateField label="Target date" value={dueDate} onChange={setDueDate} />
                <FieldLabel>Goal image</FieldLabel>
                <View style={[styles.goalPhotoPicker, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
                  <View style={[styles.goalPhotoPreview, { backgroundColor: `${color}20` }]}>
                    {goalImageUri ? (
                      <Image source={{ uri: goalImageUri }} style={styles.goalImage} />
                    ) : (
                      <SymbolView name={iconName(icon)} tintColor={color} size={25} />
                    )}
                  </View>
                  <View style={styles.goalPhotoCopy}>
                    <Text style={[styles.goalPhotoTitle, { color: tokens.textPrimary }]}>
                      {goalImageUri ? 'Photo selected' : 'Choose a photo or an icon'}
                    </Text>
                    <Text style={[styles.formHint, { color: tokens.textMuted }]}>Personalize your goal card</Text>
                  </View>
                  {goalImageUri ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Remove goal photo"
                      onPress={() => setGoalImageUri(null)}
                      style={[styles.closeButton, { backgroundColor: tokens.bgElevated }]}>
                      <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tokens.textMuted} size={14} />
                    </Pressable>
                  ) : null}
                </View>
                <AppButton
                  variant="secondary"
                  disabled={pickingGoalImage}
                  onPress={() => void chooseGoalImage()}
                  style={styles.photoButton}>
                  <SymbolView name={{ ios: 'photo', android: 'image', web: 'image' }} tintColor={tokens.accentPrimary} size={17} />
                  <Text style={[styles.photoButtonText, { color: tokens.textPrimary }]}>
                    {pickingGoalImage ? 'Opening photos…' : goalImageUri ? 'Change photo' : 'Upload image'}
                  </Text>
                </AppButton>
                <FieldLabel>Or choose a preset icon</FieldLabel>
                <View style={styles.chipWrap}>
                  {GOAL_ICONS.map((item) => (
                    <Pressable
                      key={item}
                      accessibilityRole="button"
                      accessibilityState={{ selected: icon === item }}
                      onPress={() => setIcon(item)}
                      style={[
                        styles.iconChoice,
                        {
                          backgroundColor: icon === item ? `${color}25` : tokens.bgCard,
                          borderColor: icon === item ? color : tokens.border,
                        },
                      ]}>
                      <SymbolView name={iconName(item)} tintColor={icon === item ? color : tokens.textMuted} size={18} />
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            {editor?.kind === 'debt' ? (
              <>
                <FieldLabel>Debt name</FieldLabel>
                <TextInput value={name} onChangeText={setName} placeholder="e.g. GCash loan" placeholderTextColor={tokens.textMuted} style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]} />
                <FieldLabel>Lender or provider</FieldLabel>
                <TextInput value={lender} onChangeText={setLender} placeholder="GCash, Maya, bank..." placeholderTextColor={tokens.textMuted} style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]} />
                <FieldLabel>Original amount (PHP)</FieldLabel>
                <TextInput keyboardType="decimal-pad" value={amount} onChangeText={(value) => setAmount(formatAmountInput(value))} onBlur={() => { if (amount) setAmount(formatAmountInput(amount, true)); }} placeholder="10,000.00" placeholderTextColor={tokens.textMuted} style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]} />
                <FieldLabel>Remaining balance (PHP)</FieldLabel>
                <TextInput keyboardType="decimal-pad" value={saved} onChangeText={(value) => setSaved(formatAmountInput(value))} onBlur={() => { if (saved) setSaved(formatAmountInput(saved, true)); }} placeholder="10,000.00" placeholderTextColor={tokens.textMuted} style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]} />
                <DateField label="Due date" value={dueDate} onChange={setDueDate} />
                {accounts.length ? (
                  <>
                    <FieldLabel>Link account (optional)</FieldLabel>
                    <View style={styles.chipWrap}>
                      <ChoiceChip label="No account" selected={!accountId} onPress={() => setAccountId(null)} />
                      {accounts.map((account) => (
                        <ChoiceChip key={account.id} label={account.name} selected={accountId === account.id} onPress={() => setAccountId(account.id)} />
                      ))}
                    </View>
                  </>
                ) : null}
              </>
            ) : null}
            <AppButton
              onPress={handleSave}
              disabled={saveDisabled}
              style={[styles.saveButton, saveDisabled && { opacity: 0.45 }]}>
              <Text style={[styles.buttonText, { color: tokens.bgApp }]}>
                {editor?.kind === 'category' && !editor.categoryId
                  ? hasValidInlineBudget
                    ? 'Save & set budget'
                    : 'Add category'
                  : editor?.kind === 'goal' && goal
                    ? 'Save changes'
                    : editor?.kind === 'debt' && debt
                      ? 'Save changes'
                      : 'Save'}
              </Text>
            </AppButton>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function dateInputValue(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateFromInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getFullYear() === Number(match[1]) &&
    date.getMonth() === Number(match[2]) - 1 &&
    date.getDate() === Number(match[3])
    ? date
    : null;
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { tokens, resolvedTheme } = useDesignSystem();
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerDate, setPickerDate] = useState(() => dateFromInput(value) ?? new Date());
  const selectedDate = dateFromInput(value);

  const openPicker = () => {
    const initialDate = dateFromInput(value) ?? new Date();
    setPickerDate(initialDate);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'date',
        display: 'calendar',
        onChange: (_event, selectedDate) => {
          if (selectedDate) onChange(dateInputValue(selectedDate.getTime()));
        },
      });
    } else {
      setPickerVisible(true);
    }
  };

  return (
    <View style={styles.dateField}>
      <FieldLabel>{label} (optional)</FieldLabel>
      {Platform.OS === 'web' ? (
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={tokens.textMuted}
          style={[styles.input, { backgroundColor: tokens.bgCard, borderColor: tokens.border, color: tokens.textPrimary }]}
        />
      ) : (
        <View style={styles.dateActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={value ? `${label}: ${value}. Change date` : `Choose ${label.toLowerCase()}`}
            onPress={openPicker}
            style={[styles.dateButton, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
            <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} tintColor={tokens.accentPrimary} size={18} />
            <Text style={[styles.dateButtonText, { color: value ? tokens.textPrimary : tokens.textMuted }]}>
              {selectedDate
                ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(selectedDate)
                : 'Choose a date'}
            </Text>
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tokens.textMuted} size={16} />
          </Pressable>
          {value ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Clear ${label.toLowerCase()}`}
              onPress={() => onChange('')}
              style={[styles.clearDateButton, { backgroundColor: tokens.bgElevated }]}>
              <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} tintColor={tokens.textMuted} size={15} />
            </Pressable>
          ) : null}
        </View>
      )}
      {pickerVisible && Platform.OS === 'ios' ? (
        <View style={[styles.datePickerPanel, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
          <DateTimePicker
            mode="date"
            display="spinner"
            value={pickerDate}
            themeVariant={resolvedTheme}
            onChange={(_event, selectedDate) => {
              if (selectedDate) setPickerDate(selectedDate);
            }}
          />
          <View style={[styles.datePickerActions, { borderTopColor: tokens.border }]}>
            <Pressable onPress={() => setPickerVisible(false)} style={styles.datePickerAction}>
              <Text style={[styles.datePickerActionText, { color: tokens.textMuted }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onChange(dateInputValue(pickerDate.getTime()));
                setPickerVisible(false);
              }}
              style={styles.datePickerAction}>
              <Text style={[styles.datePickerActionText, { color: tokens.accentPrimary }]}>Done</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  const { tokens } = useDesignSystem();
  return <Text style={[styles.fieldLabel, { color: tokens.textPrimary }]}>{children}</Text>;
}

function ChoiceChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { tokens } = useDesignSystem();
  return (
    <Pressable onPress={onPress} style={[styles.choiceChip, { backgroundColor: selected ? `${tokens.accentPrimary}22` : tokens.bgCard, borderColor: selected ? tokens.accentPrimary : tokens.border }]}>
      <Text numberOfLines={1} style={[styles.choiceText, { color: selected ? tokens.accentPrimary : tokens.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

function ConfirmDelete({
  item,
  onCancel,
  onConfirm,
}: {
  item: DeleteState;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { tokens } = useDesignSystem();
  return (
    <Modal visible={item !== null} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.confirmHost}>
        <Pressable style={styles.modalScrim} onPress={onCancel} />
        <View style={[styles.confirmCard, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
          <Text style={[styles.sheetTitle, styles.confirmTitle, { color: tokens.textPrimary }]}>
            {item?.kind === 'budget' ? `Delete ${item.label} budget?` : `Delete ${item?.label}?`}
          </Text>
          <Text style={[styles.cardSubtitle, styles.confirmMessage, { color: tokens.textMuted }]}>
            {item?.kind === 'category'
              ? 'The category budget will be removed. Existing transactions will remain in your history.'
              : item?.kind === 'budget'
                ? 'The budget limit will be removed. Your category and transactions will remain.'
                : 'This cannot be undone.'}
          </Text>
          <View style={styles.confirmActions}>
            <View style={styles.confirmActionCell}>
              <AppButton variant="secondary" onPress={onCancel} style={styles.confirmButton}>
                <Text style={[styles.buttonText, styles.confirmButtonText, { color: tokens.textPrimary }]}>Cancel</Text>
              </AppButton>
            </View>
            <View style={styles.confirmActionCell}>
              <AppButton onPress={onConfirm} style={[styles.confirmButton, { backgroundColor: tokens.statusExpense, borderColor: tokens.statusExpense }]}>
                <Text style={[styles.buttonText, styles.confirmButtonText, { color: '#FFFFFF' }]}>Delete</Text>
              </AppButton>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 130, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 58, marginBottom: 4 },
  headerButton: { width: 42, height: 42, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  headerCopy: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 3 },
  headerCopyWithBack: { marginLeft: 12 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 42 },
  headerSubtitle: { fontSize: 12, fontWeight: '500' },
  overviewContent: { gap: 22 },
  overviewSection: { gap: 12 },
  overviewHeading: { paddingHorizontal: 2 },
  sectionList: { gap: 12 },
  summaryCard: { padding: 18, borderRadius: 24, borderWidth: 1, gap: 15 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  summaryIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  summaryText: { flex: 1, gap: 4 },
  cardLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  summaryAmount: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  summaryPill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999 },
  summaryPillText: { fontSize: 11, fontWeight: '700' },
  progressTrack: { height: 8, borderRadius: 99, overflow: 'hidden' },
  progressTrackCompact: { height: 5, marginTop: 7 },
  progressFill: { height: '100%', borderRadius: 99 },
  summaryFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  summaryCta: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  summaryCtaText: { fontWeight: '700' },
  smallText: { fontSize: 12, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  cardPressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  sectionHeading: { fontSize: 17, fontWeight: '800', letterSpacing: -0.25 },
  sectionCard: { minHeight: 96, padding: 16, borderRadius: 22, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  sectionIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sectionCopy: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardSubtitle: { fontSize: 12, lineHeight: 17 },
  sectionMetric: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  budgetHeader: { padding: 17, gap: 12, borderWidth: 1, borderRadius: 23 },
  budgetTotalRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  budgetTotal: { fontSize: 24, fontWeight: '800' },
  budgetSpent: { fontSize: 12, fontWeight: '600' },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 3 },
  textAction: { paddingHorizontal: 8, paddingVertical: 6 },
  actionText: { fontSize: 13, fontWeight: '800' },
  categoryCard: { padding: 13, borderRadius: 20, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  categoryIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  categoryCopy: { flex: 1, gap: 2 },
  categoryAmount: { fontSize: 11, marginTop: 2 },
  categoryMeta: { fontSize: 10, marginTop: 4, fontWeight: '600' },
  iconButton: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  goalSummary: { padding: 18, borderWidth: 1, borderRadius: 24, gap: 7 },
  addButton: { alignSelf: 'stretch' },
  buttonText: { fontSize: 14, fontWeight: '800' },
  goalCard: { padding: 14, borderRadius: 22, borderWidth: 1 },
  goalMain: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  goalProgressWrap: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center' },
  goalImageWrap: { width: 68, height: 68, borderRadius: 34, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  goalImage: { width: '100%', height: '100%', borderRadius: 999 },
  goalPercentBadge: { position: 'absolute', bottom: 1, minWidth: 39, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 9, borderWidth: 2, alignItems: 'center' },
  goalPercent: { fontSize: 10, fontWeight: '800' },
  goalCopy: { flex: 1, minWidth: 0, gap: 5 },
  goalAmountLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  goalAmountLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  goalAmountValue: { fontSize: 11, fontWeight: '700', flexShrink: 1 },
  linkedBalanceCard: { minHeight: 62, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 12 },
  linkedBalanceCopy: { flex: 1, gap: 3 },
  linkedBalanceAmount: { fontSize: 14, fontWeight: '800' },
  itemCard: { padding: 14, borderRadius: 21, borderWidth: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  deleteIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  debtSummary: { padding: 18, borderWidth: 1, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 13 },
  emptyCard: { alignItems: 'center', paddingHorizontal: 22, paddingVertical: 28, borderRadius: 22, borderWidth: 1, gap: 9 },
  emptyIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  centerText: { textAlign: 'center', maxWidth: 260 },
  errorText: { fontSize: 12, lineHeight: 17 },
  modalHost: { flex: 1, justifyContent: 'flex-end' },
  modalScrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.58)' },
  sheet: { maxHeight: '90%', borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, paddingTop: 10, paddingHorizontal: 20 },
  sheetHandle: { width: 38, height: 4, borderRadius: 3, backgroundColor: '#758078', alignSelf: 'center', marginBottom: 13 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14 },
  sheetTitle: { fontSize: 19, fontWeight: '800', flex: 1 },
  closeButton: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  formContent: { paddingBottom: 32, gap: 12 },
  formHint: { fontSize: 12, lineHeight: 17 },
  fieldLabel: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: { maxWidth: '100%', minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, justifyContent: 'center' },
  choiceText: { fontSize: 11, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 9, borderTopWidth: 1 },
  switchCopy: { flex: 1, gap: 3 },
  iconChoice: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  goalPhotoPicker: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 9, borderRadius: 17, borderWidth: 1 },
  goalPhotoPreview: { width: 56, height: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  goalPhotoCopy: { flex: 1, gap: 3 },
  goalPhotoTitle: { fontSize: 13, fontWeight: '700' },
  photoButton: { alignSelf: 'stretch', minHeight: 42 },
  photoButtonText: { fontSize: 13, fontWeight: '700' },
  dateField: { gap: 8 },
  dateActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateButton: { minHeight: 48, flex: 1, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  dateButtonText: { flex: 1, fontSize: 14, fontWeight: '600' },
  clearDateButton: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  datePickerPanel: { overflow: 'hidden', borderWidth: 1, borderRadius: 18, paddingHorizontal: 8, paddingTop: 4 },
  datePickerActions: { minHeight: 46, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  datePickerAction: { minWidth: 68, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  datePickerActionText: { fontSize: 14, fontWeight: '700' },
  colorRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  colorChoice: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  previewLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  charHint: { fontSize: 11, fontWeight: '600', marginTop: 4 },
  namePreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  livePreviewBadge: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' },
  nameInputFlex: { flex: 1 },
  validationText: { fontSize: 11, fontWeight: '600', marginTop: -4 },
  pickerHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moreLessText: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  iconGridCell: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  inlineBudgetCard: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 10, marginTop: 2 },
  inlineBudgetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inlineBudgetCopy: { flex: 1, gap: 2 },
  inlineBudgetBody: { gap: 10 },
  deleteAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 11 },
  deleteText: { fontSize: 13, fontWeight: '700' },
  saveButton: { marginTop: 4 },
  confirmHost: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  confirmCard: { width: '100%', maxWidth: 420, borderRadius: 24, borderWidth: 1, padding: 20, gap: 10 },
  confirmTitle: { textAlign: 'center' },
  confirmMessage: { lineHeight: 19, textAlign: 'center' },
  confirmActions: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: 8 },
  confirmActionCell: { flex: 1, minWidth: 0 },
  confirmButton: { width: '100%', minHeight: 46, paddingHorizontal: 8 },
  confirmButtonText: { textAlign: 'center' },
});
