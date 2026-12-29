import Constants from 'expo-constants';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDesignSystem } from '@/components/design-system-provider';
import { useToast } from '@/components/toast-provider';
import { CHANGELOG } from '@/constants/changelog';
import { themePalettes, type ThemePalette, type ThemePreference } from '@/constants/design-system';
import { resetFinancialData, updateUserMeta, useAllTransactions, useUserMeta } from '@/db';
import {
  requestNotificationPermission,
  scheduleDailyLoggingReminder,
  sendTestNotification,
} from '@/utils/notifications';
import { exportMonthlyStatement, exportStatementForRange } from '@/utils/monthly-statement';
import { clearFinanceImageStorage } from '@/utils/finance-image-storage';

const paletteOptions: { key: ThemePalette; label: string }[] = [
  { key: 'forest', label: 'Forest' },
  { key: 'ocean', label: 'Ocean' },
  { key: 'warm', label: 'Warm' },
  { key: 'pink', label: 'Pink' },
];

const themeOptions: { key: ThemePreference; label: string; caption: string }[] = [
  { key: 'light', label: 'Light', caption: 'Bright and clear' },
  { key: 'dark', label: 'Dark', caption: 'Easy on the eyes' },
  { key: 'system', label: 'System', caption: 'Follow your device' },
];

function formatTime(hour: number, minute: number): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(
    new Date(2020, 0, 1, hour, minute)
  );
}

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const meta = useUserMeta();
  const allTransactions = useAllTransactions();
  const { tokens, preference, resolvedTheme, palette, setPreference, setPalette } = useDesignSystem();
  const { showToast } = useToast();
  const [selectedMonth, setSelectedMonth] = useState(() => new Date());
  const [exportMode, setExportMode] = useState<'month' | 'range'>('month');
  const [rangeStart, setRangeStart] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [rangeEnd, setRangeEnd] = useState(() => new Date());
  const [rangePickerTarget, setRangePickerTarget] = useState<'start' | 'end' | null>(null);
  const [editedRangeDate, setEditedRangeDate] = useState<Date | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [editedReminderTime, setEditedReminderTime] = useState<Date | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showChangelog, setShowChangelog] = useState(false);
  const settings = meta.data;
  const appVersion = Constants.expoConfig?.version ?? CHANGELOG[0]?.version ?? '1.1.0';
  const monthLabel = useMemo(
    () => new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(selectedMonth),
    [selectedMonth]
  );
  const shortDateFormatter = useMemo(
    () => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }),
    []
  );
  const fullDateFormatter = useMemo(
    () => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    []
  );
  const rangeStartMs = new Date(
    rangeStart.getFullYear(),
    rangeStart.getMonth(),
    rangeStart.getDate(),
    0,
    0,
    0,
    0
  ).getTime();
  const rangeEndMs = new Date(
    rangeEnd.getFullYear(),
    rangeEnd.getMonth(),
    rangeEnd.getDate(),
    23,
    59,
    59,
    999
  ).getTime();
  const isRangeValid = rangeStartMs <= rangeEndMs;
  const rangeLabel = `${shortDateFormatter.format(rangeStart)} – ${shortDateFormatter.format(rangeEnd)}`;
  const monthStartMs = new Date(
    selectedMonth.getFullYear(),
    selectedMonth.getMonth(),
    1,
    0,
    0,
    0,
    0
  ).getTime();
  const monthEndMs = new Date(
    selectedMonth.getFullYear(),
    selectedMonth.getMonth() + 1,
    0,
    23,
    59,
    59,
    999
  ).getTime();
  const rangeTxCount = useMemo(() => {
    if (!isRangeValid) return 0;
    return (allTransactions.data ?? []).filter(
      (tx) => tx.timestamp >= rangeStartMs && tx.timestamp <= rangeEndMs
    ).length;
  }, [allTransactions.data, isRangeValid, rangeEndMs, rangeStartMs]);
  const monthTxCount = useMemo(() => {
    return (allTransactions.data ?? []).filter(
      (tx) => tx.timestamp >= monthStartMs && tx.timestamp <= monthEndMs
    ).length;
  }, [allTransactions.data, monthEndMs, monthStartMs]);
  const activeTxCount = exportMode === 'month' ? monthTxCount : rangeTxCount;
  const exportButtonLabel =
    exportMode === 'month'
      ? `Export ${monthLabel} as PDF`
      : `Export ${rangeLabel} as PDF`;
  const canExport =
    !working && (exportMode === 'month' ? monthTxCount > 0 : isRangeValid && rangeTxCount > 0);

  const runAction = async (action: () => Promise<void>, successMessage: string) => {
    setError(null);
    setWorking(true);
    try {
      await action();
      showToast(successMessage);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      setError(message);
      showToast(message, 'error');
    } finally {
      setWorking(false);
    }
  };

  const changeReminder = async (enabled: boolean) => {
    if (!settings) return;
    await runAction(async () => {
      if (enabled && !(await requestNotificationPermission())) {
        throw new Error('Notification permission is required to enable reminders.');
      }
      await scheduleDailyLoggingReminder(
        enabled,
        settings.dailyReminderHour,
        settings.dailyReminderMinute
      );
      try {
        await updateUserMeta(db, { dailyReminderEnabled: enabled });
      } catch (reason) {
        await scheduleDailyLoggingReminder(
          settings.dailyReminderEnabled,
          settings.dailyReminderHour,
          settings.dailyReminderMinute
        );
        throw reason;
      }
    }, enabled ? 'Daily reminder enabled' : 'Daily reminder turned off');
  };

  const changeBudgetAlerts = async (enabled: boolean) => {
    await runAction(async () => {
      if (enabled && !(await requestNotificationPermission())) {
        throw new Error('Notification permission is required to enable budget alerts.');
      }
      await updateUserMeta(db, { budgetAlertsEnabled: enabled });
    }, enabled ? 'Budget alerts enabled' : 'Budget alerts turned off');
  };

  const saveReminderTime = async (selectedTime: Date) => {
    if (!settings) return;
    await runAction(async () => {
      const hour = selectedTime.getHours();
      const minute = selectedTime.getMinutes();
      if (settings.dailyReminderEnabled) {
        await scheduleDailyLoggingReminder(true, hour, minute);
      }
      try {
        await updateUserMeta(db, { dailyReminderHour: hour, dailyReminderMinute: minute });
      } catch (reason) {
        if (settings.dailyReminderEnabled) {
          await scheduleDailyLoggingReminder(
            true,
            settings.dailyReminderHour,
            settings.dailyReminderMinute
          );
        }
        throw reason;
      }
    }, 'Reminder time updated');
  };

  const openReminderTimePicker = () => {
    const time = new Date();
    time.setHours(settings?.dailyReminderHour ?? 20, settings?.dailyReminderMinute ?? 0, 0, 0);
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: time,
        mode: 'time',
        is24Hour: false,
        onChange: (_event, selectedTime) => {
          if (!selectedTime) return;
          void saveReminderTime(selectedTime);
        },
      });
    } else {
      setEditedReminderTime(time);
      setShowTimePicker(true);
    }
  };

  const resetData = () => {
    Alert.alert(
      'Reset finance data?',
      'This permanently removes your accounts, transactions, budgets, goals, debts, and custom categories. Your nickname and settings will be kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset data',
          style: 'destructive',
          onPress: () => {
            void runAction(async () => {
              await resetFinancialData(db);
              try {
                clearFinanceImageStorage();
              } catch (reason) {
                throw new Error(
                  `Finance data was reset, but saved image files could not be cleared: ${
                    reason instanceof Error ? reason.message : String(reason)
                  }`
                );
              }
            }, 'Finance data reset');
          },
        },
      ]
    );
  };

  const stepMonth = (amount: number) => {
    setSelectedMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
  };

  const openRangeDatePicker = (target: 'start' | 'end') => {
    const initialDate = target === 'start' ? rangeStart : rangeEnd;
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initialDate,
        mode: 'date',
        display: 'calendar',
        onChange: (_event, selectedDate) => {
          if (!selectedDate) return;
          if (target === 'start') {
            setRangeStart(selectedDate);
          } else {
            setRangeEnd(selectedDate);
          }
        },
      });
    } else {
      setEditedRangeDate(initialDate);
      setRangePickerTarget(target);
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: tokens.bgApp }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to home"
            onPress={() => router.replace('/')}
            style={[styles.backButton, { backgroundColor: tokens.bgElevated }]}>
            <SymbolView name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} tintColor={tokens.textPrimary} size={19} />
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={[styles.eyebrow, { color: tokens.textMuted }]}>PREFERENCES</Text>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>Settings</Text>
          </View>
        </View>

        {error ? <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>{error}</Text> : null}
        {meta.error ? <Text accessibilityRole="alert" style={[styles.error, { color: tokens.statusExpense }]}>{meta.error.message}</Text> : null}

        <SettingsSection title="Appearance" subtitle="Make Sinop feel like yours" tokens={tokens}>
          <Text style={[styles.label, { color: tokens.textPrimary }]}>Theme mode</Text>
          <View style={styles.optionRow}>
            {themeOptions.map((option) => (
              <Pressable
                key={option.key}
                accessibilityRole="button"
                accessibilityState={{ selected: preference === option.key }}
                onPress={() => void runAction(() => setPreference(option.key), `${option.label} mode selected`)}
                style={[
                  styles.themeOption,
                  { backgroundColor: tokens.bgElevated, borderColor: preference === option.key ? tokens.accentPrimary : tokens.border },
                ]}>
                <Text style={[styles.optionTitle, { color: tokens.textPrimary }]}>{option.label}</Text>
                <Text numberOfLines={1} style={[styles.optionCaption, { color: tokens.textMuted }]}>{option.caption}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={[styles.label, { color: tokens.textPrimary, marginTop: 20 }]}>Color palette</Text>
          <View style={styles.paletteRow}>
            {paletteOptions.map((option) => {
              const colors = themePalettes[option.key][resolvedTheme];
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: palette === option.key }}
                  onPress={() => void runAction(() => setPalette(option.key), `${option.label} palette selected`)}
                  style={[
                    styles.paletteOption,
                    { backgroundColor: tokens.bgElevated, borderColor: palette === option.key ? tokens.accentPrimary : tokens.border },
                  ]}>
                  <View style={styles.paletteDots}>
                    <View style={[styles.paletteDot, { backgroundColor: colors.bgApp }]} />
                    <View style={[styles.paletteDot, { backgroundColor: colors.accentPrimary }]} />
                    <View style={[styles.paletteDot, { backgroundColor: colors.statusIncome }]} />
                  </View>
                  <Text style={[styles.paletteName, { color: tokens.textPrimary }]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </SettingsSection>

        <SettingsSection title="Reminders & alerts" subtitle="Helpful nudges, always under your control" tokens={tokens}>
          {Platform.OS === 'web' ? (
            <Text style={[styles.rowDescription, { color: tokens.textMuted }]}>
              Local reminders and budget alerts are available in the installed mobile app.
            </Text>
          ) : (
            <>
              <SettingSwitch
                title="Daily logging reminder"
                description="A gentle reminder to log today's expenses."
                value={settings?.dailyReminderEnabled ?? false}
                disabled={!settings || working}
                onValueChange={(value) => void changeReminder(value)}
                tokens={tokens}
              />
              <Pressable
                accessibilityRole="button"
                onPress={openReminderTimePicker}
                style={[styles.timeRow, { borderTopColor: tokens.border }]}
                disabled={!settings || working}>
                <View>
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>Reminder time</Text>
                  <Text style={[styles.rowDescription, { color: tokens.textMuted }]}>Runs at this local time each day</Text>
                </View>
                <Text style={[styles.timeValue, { color: tokens.accentPrimary }]}>
                  {formatTime(settings?.dailyReminderHour ?? 20, settings?.dailyReminderMinute ?? 0)}
                </Text>
              </Pressable>
              {showTimePicker ? (
                <View style={[styles.iosTimePicker, { borderTopColor: tokens.border }]}>
                  <DateTimePicker
                    value={editedReminderTime ?? new Date(2020, 0, 1, settings?.dailyReminderHour ?? 20, settings?.dailyReminderMinute ?? 0)}
                    mode="time"
                    display="spinner"
                    onChange={(_event, selectedTime) => {
                      if (selectedTime) setEditedReminderTime(selectedTime);
                    }}
                  />
                  <Pressable
                    onPress={() => {
                      const selectedTime = editedReminderTime;
                      setShowTimePicker(false);
                      if (selectedTime) void saveReminderTime(selectedTime);
                    }}
                    style={styles.doneButton}>
                    <Text style={[styles.doneText, { color: tokens.accentPrimary }]}>Done</Text>
                  </Pressable>
                </View>
              ) : null}
              <SettingSwitch
                title="Budget threshold alerts"
                description="Get one alert at 80% and another at 100% of each category limit."
                value={settings?.budgetAlertsEnabled ?? false}
                disabled={!settings || working}
                onValueChange={(value) => void changeBudgetAlerts(value)}
                tokens={tokens}
                last
              />
              <Pressable
                accessibilityRole="button"
                disabled={working}
                onPress={() => {
                  void runAction(async () => {
                    if (!(await requestNotificationPermission())) {
                      throw new Error('Notification permission is required to send a test.');
                    }
                    await sendTestNotification();
                  }, 'Test notification scheduled');
                }}
                style={[styles.secondaryAction, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                <SymbolView name={{ ios: 'bell.badge', android: 'notifications_active', web: 'notifications_active' }} tintColor={tokens.accentPrimary} size={17} />
                <Text style={[styles.secondaryActionText, { color: tokens.textPrimary }]}>Test notification</Text>
              </Pressable>
            </>
          )}
        </SettingsSection>

        <SettingsSection title="Monthly statement" subtitle="Export a complete transaction statement as a PDF" tokens={tokens}>
          <View style={[styles.segmentedControl, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
            {(['month', 'range'] as const).map((mode) => {
              const selected = exportMode === mode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setExportMode(mode)}
                  style={[
                    styles.segmentButton,
                    selected && { backgroundColor: tokens.bgCard, borderColor: tokens.border },
                  ]}>
                  <Text
                    style={[
                      styles.segmentText,
                      { color: selected ? tokens.textPrimary : tokens.textMuted },
                    ]}>
                    {mode === 'month' ? 'Month' : 'Custom Range'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {exportMode === 'month' ? (
            <View style={styles.monthPicker}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() => stepMonth(-1)}
                style={[styles.monthArrow, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }} tintColor={tokens.textMuted} size={16} />
              </Pressable>
              <Text style={[styles.monthLabel, { color: tokens.textPrimary }]}>{monthLabel}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                onPress={() => stepMonth(1)}
                style={[styles.monthArrow, { backgroundColor: tokens.bgElevated }]}>
                <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} tintColor={tokens.textMuted} size={16} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.rangePickerContainer}>
              <View style={styles.rangePickerRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose start date"
                  onPress={() => openRangeDatePicker('start')}
                  style={[styles.rangeDateButton, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                  <Text style={[styles.rangeDateLabel, { color: tokens.textMuted }]}>Start date</Text>
                  <Text style={[styles.rangeDateValue, { color: tokens.textPrimary }]}>
                    {fullDateFormatter.format(rangeStart)}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose end date"
                  onPress={() => openRangeDatePicker('end')}
                  style={[styles.rangeDateButton, { backgroundColor: tokens.bgElevated, borderColor: tokens.border }]}>
                  <Text style={[styles.rangeDateLabel, { color: tokens.textMuted }]}>End date</Text>
                  <Text style={[styles.rangeDateValue, { color: tokens.textPrimary }]}>
                    {fullDateFormatter.format(rangeEnd)}
                  </Text>
                </Pressable>
              </View>
              {rangePickerTarget && Platform.OS === 'ios' ? (
                <View style={[styles.iosTimePicker, { borderTopColor: tokens.border }]}>
                  <DateTimePicker
                    value={editedRangeDate ?? (rangePickerTarget === 'start' ? rangeStart : rangeEnd)}
                    mode="date"
                    display="inline"
                    themeVariant={resolvedTheme}
                    onChange={(_event, selectedDate) => {
                      if (selectedDate) setEditedRangeDate(selectedDate);
                    }}
                  />
                  <Pressable
                    onPress={() => {
                      if (editedRangeDate) {
                        if (rangePickerTarget === 'start') setRangeStart(editedRangeDate);
                        else setRangeEnd(editedRangeDate);
                      }
                      setRangePickerTarget(null);
                    }}
                    style={styles.doneButton}>
                    <Text style={[styles.doneText, { color: tokens.accentPrimary }]}>Done</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          )}

          {exportMode === 'range' && !isRangeValid ? (
            <Text style={[styles.validationHint, { color: tokens.statusExpense }]}>
              Start date must be on or before end date.
            </Text>
          ) : activeTxCount === 0 ? (
            <Text style={[styles.validationHint, { color: tokens.textMuted }]}>
              No transactions found for this {exportMode === 'month' ? 'month' : 'date range'}.
            </Text>
          ) : null}

          <Pressable
            accessibilityRole="button"
            disabled={!canExport}
            onPress={() => void runAction(
              () => exportMode === 'month'
                ? exportMonthlyStatement(db, selectedMonth.getFullYear(), selectedMonth.getMonth())
                : exportStatementForRange(db, rangeStart, rangeEnd),
              'Statement exported'
            )}
            style={({ pressed }) => [
              styles.primaryAction,
              { backgroundColor: tokens.accentPrimary },
              pressed && canExport && styles.pressed,
              !canExport && styles.disabled,
            ]}>
            <SymbolView name={{ ios: 'doc.richtext', android: 'picture_as_pdf', web: 'picture_as_pdf' }} tintColor="#FFFFFF" size={18} />
            <Text style={styles.primaryActionText}>{exportButtonLabel}</Text>
          </Pressable>
        </SettingsSection>

        <SettingsSection title="Data management" subtitle="Reset your local finance records" tokens={tokens}>
          <Text style={[styles.rowDescription, { color: tokens.textMuted, marginBottom: 14 }]}>
            Your data stays on this device. Reset keeps your nickname and preferences.
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={working}
            onPress={resetData}
            style={({ pressed }) => [
              styles.dangerAction,
              { borderColor: `${tokens.statusExpense}55`, backgroundColor: tokens.bgElevated },
              pressed && styles.pressed,
              working && styles.disabled,
            ]}>
            <SymbolView name={{ ios: 'trash', android: 'delete_outline', web: 'delete_outline' }} tintColor={tokens.statusExpense} size={17} />
            <Text style={[styles.dangerActionText, { color: tokens.statusExpense }]}>Reset All Data</Text>
          </Pressable>
        </SettingsSection>

        <SettingsSection title="About" subtitle="App version and recent updates" tokens={tokens}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Version ${appVersion}, view changelog`}
            onPress={() => setShowChangelog(true)}
            style={({ pressed }) => [
              styles.aboutRow,
              pressed && styles.pressed,
            ]}>
            <View style={styles.switchCopy}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>Version {appVersion}</Text>
              <Text style={[styles.rowDescription, { color: tokens.textMuted }]}>What&apos;s new in Sinop</Text>
            </View>
            <SymbolView
              name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
              tintColor={tokens.textMuted}
              size={16}
            />
          </Pressable>
        </SettingsSection>
      </ScrollView>

      <Modal
        visible={showChangelog}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowChangelog(false)}>
        <View style={styles.modalRoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close changelog"
            onPress={() => setShowChangelog(false)}
            style={styles.modalBackdrop}
          />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.switchCopy}>
                <Text style={styles.modalEyebrow}>CHANGELOG</Text>
                <Text style={styles.modalTitle}>What&apos;s New</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={() => setShowChangelog(false)}
                style={styles.modalClose}>
                <SymbolView
                  name={{ ios: 'xmark', android: 'close', web: 'close' }}
                  tintColor="#FFFFFF"
                  size={16}
                />
              </Pressable>
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}>
              {CHANGELOG.map((entry, index) => (
                <View
                  key={entry.version}
                  style={[
                    styles.changelogEntry,
                    index > 0 && styles.changelogEntryBorder,
                  ]}>
                  <View style={styles.changelogMeta}>
                    <Text style={styles.changelogVersion}>v{entry.version}</Text>
                    <Text style={styles.changelogDate}>{entry.date}</Text>
                  </View>
                  <View style={styles.changelogList}>
                    {entry.changes.map((change) => (
                      <View key={change} style={styles.changelogItem}>
                        <Text style={styles.changelogBullet}>•</Text>
                        <Text style={styles.changelogText}>{change}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function SettingsSection({
  title,
  subtitle,
  tokens,
  children,
}: {
  title: string;
  subtitle: string;
  tokens: ReturnType<typeof useDesignSystem>['tokens'];
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <Text style={[styles.sectionTitle, { color: tokens.textPrimary }]}>{title}</Text>
        <Text style={[styles.sectionSubtitle, { color: tokens.textMuted }]}>{subtitle}</Text>
      </View>
      <View style={[styles.card, { backgroundColor: tokens.bgCard, borderColor: tokens.border }]}>
        {children}
      </View>
    </View>
  );
}

function SettingSwitch({
  title,
  description,
  value,
  disabled,
  onValueChange,
  tokens,
  last = false,
}: {
  title: string;
  description: string;
  value: boolean;
  disabled: boolean;
  onValueChange: (value: boolean) => void;
  tokens: ReturnType<typeof useDesignSystem>['tokens'];
  last?: boolean;
}) {
  return (
    <View style={[styles.switchRow, !last && { borderBottomColor: tokens.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      <View style={styles.switchCopy}>
        <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>{title}</Text>
        <Text style={[styles.rowDescription, { color: tokens.textMuted }]}>{description}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: tokens.border, true: tokens.accentPrimary }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36, gap: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.8 },
  title: { fontSize: 29, fontWeight: '800', marginTop: 2 },
  error: { fontSize: 13, lineHeight: 18 },
  section: { gap: 11 },
  sectionHeading: { gap: 3 },
  sectionTitle: { fontSize: 17, fontWeight: '800' },
  sectionSubtitle: { fontSize: 12, lineHeight: 17 },
  card: { borderWidth: 1, borderRadius: 22, padding: 16 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 10 },
  optionRow: { flexDirection: 'row', gap: 8 },
  themeOption: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 11 },
  optionTitle: { fontSize: 12, fontWeight: '800' },
  optionCaption: { fontSize: 9, marginTop: 4 },
  paletteRow: { flexDirection: 'row', gap: 9 },
  paletteOption: { flex: 1, borderWidth: 1, borderRadius: 15, padding: 10, gap: 8 },
  paletteDots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  paletteDot: { width: 15, height: 15, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  paletteName: { fontSize: 11, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13 },
  switchCopy: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 13, fontWeight: '700' },
  rowDescription: { fontSize: 11, lineHeight: 16 },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, borderTopWidth: StyleSheet.hairlineWidth },
  timeValue: { fontSize: 13, fontWeight: '800' },
  iosTimePicker: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  doneButton: { alignSelf: 'flex-end', paddingVertical: 8, paddingHorizontal: 12 },
  doneText: { fontWeight: '800', fontSize: 13 },
  secondaryAction: { minHeight: 46, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginTop: 10 },
  secondaryActionText: { fontSize: 13, fontWeight: '700' },
  segmentedControl: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 3, gap: 4, marginBottom: 14 },
  segmentButton: { flex: 1, minHeight: 36, borderRadius: 11, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 12, fontWeight: '700' },
  rangePickerContainer: { marginBottom: 12, gap: 10 },
  rangePickerRow: { flexDirection: 'row', gap: 10 },
  rangeDateButton: { flex: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, gap: 3 },
  rangeDateLabel: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  rangeDateValue: { fontSize: 13, fontWeight: '700' },
  validationHint: { fontSize: 12, lineHeight: 16, marginBottom: 10, textAlign: 'center' },
  monthPicker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 },
  monthArrow: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  monthLabel: { fontSize: 15, fontWeight: '700' },
  primaryAction: { minHeight: 50, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  primaryActionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  dangerAction: { minHeight: 46, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dangerActionText: { fontSize: 13, fontWeight: '800' },
  aboutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.72)' },
  modalCard: {
    backgroundColor: '#0A0A0A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: '#262626',
    maxHeight: '75%',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  modalEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.6, color: '#737373' },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#171717',
    borderWidth: 1,
    borderColor: '#262626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: { flexGrow: 0 },
  modalScrollContent: { gap: 16, paddingBottom: 8 },
  changelogEntry: { gap: 10 },
  changelogEntryBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#262626', paddingTop: 16 },
  changelogMeta: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  changelogVersion: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  changelogDate: { fontSize: 12, fontWeight: '600', color: '#737373' },
  changelogList: { gap: 6 },
  changelogItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  changelogBullet: { fontSize: 13, lineHeight: 19, color: '#737373' },
  changelogText: { flex: 1, fontSize: 13, lineHeight: 19, color: '#D4D4D4' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.55 },
});
