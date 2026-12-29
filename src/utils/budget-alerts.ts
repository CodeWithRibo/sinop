import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';

import { sendBudgetThresholdNotification } from '@/utils/notifications';

export type BudgetAlertSettings = {
  enabled: boolean;
  warn75: boolean;
  warn90: boolean;
  warn100: boolean;
  paceAlert: boolean;
};

export const DEFAULT_BUDGET_ALERT_SETTINGS: BudgetAlertSettings = {
  enabled: true,
  warn75: true,
  warn90: true,
  warn100: true,
  paceAlert: false,
};

const SETTINGS_FILE = 'sinop-budget-alert-settings.json';
const SENT_ALERTS_FILE = 'sinop-budget-alerts-sent.json';

function readJsonFile<T>(fileName: string, fallback: T): T {
  if (Platform.OS === 'web') return fallback;
  try {
    const file = new File(Paths.document, fileName);
    if (!file.exists) return fallback;
    const raw = file.textSync().trim();
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(fileName: string, data: unknown): void {
  if (Platform.OS === 'web') return;
  try {
    const file = new File(Paths.document, fileName);
    file.write(JSON.stringify(data));
  } catch {
    // Non-fatal persistence error
  }
}

export function loadBudgetAlertSettings(): BudgetAlertSettings {
  const loaded = readJsonFile<Partial<BudgetAlertSettings>>(SETTINGS_FILE, {});
  return {
    ...DEFAULT_BUDGET_ALERT_SETTINGS,
    ...loaded,
  };
}

export function saveBudgetAlertSettings(settings: BudgetAlertSettings): void {
  writeJsonFile(SETTINGS_FILE, settings);
}

function loadSentAlertKeys(): Record<string, true> {
  return readJsonFile<Record<string, true>>(SENT_ALERTS_FILE, {});
}

function markAlertSent(key: string): void {
  const current = loadSentAlertKeys();
  current[key] = true;
  writeJsonFile(SENT_ALERTS_FILE, current);
}

export type BudgetAlertCandidate = {
  categoryId: string;
  categoryName: string;
  allocatedCents: number;
  spentCents: number;
  periodKey: string;
  kind: 'expense' | 'income';
};

/**
 * Evaluates a category's spend against configured thresholds and fires at most
 * one local notification per category + threshold + period.
 */
export async function evaluateAndNotifyBudgetAlert(
  candidate: BudgetAlertCandidate,
  settings?: BudgetAlertSettings
): Promise<boolean> {
  if (candidate.kind !== 'expense' || candidate.allocatedCents <= 0) return false;
  const activeSettings = settings ?? loadBudgetAlertSettings();
  if (!activeSettings.enabled) return false;

  const pct = (candidate.spentCents / candidate.allocatedCents) * 100;
  const sent = loadSentAlertKeys();

  const thresholds: { value: 100 | 90 | 75; enabled: boolean }[] = [
    { value: 100, enabled: activeSettings.warn100 },
    { value: 90, enabled: activeSettings.warn90 },
    { value: 75, enabled: activeSettings.warn75 },
  ];

  for (const t of thresholds) {
    if (!t.enabled || pct < t.value) continue;
    const key = `${candidate.categoryId}:${t.value}:${candidate.periodKey}`;
    if (sent[key]) return false;

    const notifThreshold: 75 | 90 | 100 = t.value;
    const fmt = (cents: number) =>
      new Intl.NumberFormat('en-PH', {
        style: 'currency',
        currency: 'PHP',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(cents / 100);
    const overCents = Math.max(candidate.spentCents - candidate.allocatedCents, 0);
    const title =
      t.value === 100
        ? `${candidate.categoryName} over budget`
        : t.value === 90
          ? `${candidate.categoryName} near limit`
          : `Heads up: ${candidate.categoryName}`;
    const body =
      t.value === 100
        ? `${candidate.categoryName} exceeded by ${fmt(overCents)} (${fmt(candidate.spentCents)} of ${fmt(candidate.allocatedCents)}).`
        : `${candidate.categoryName} is at ${Math.round(pct)}% (${fmt(candidate.spentCents)} of ${fmt(candidate.allocatedCents)}).`;
    try {
      await sendBudgetThresholdNotification(candidate.categoryName, notifThreshold, { title, body });
      markAlertSent(key);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
