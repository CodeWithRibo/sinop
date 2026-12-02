export type ThemePreference = 'dark' | 'light';

export type DesignTokenSet = {
  bgApp: string;
  bgCard: string;
  bgElevated: string;
  textPrimary: string;
  textMuted: string;
  accentPrimary: string;
  statusIncome: string;
  statusExpense: string;
  statusWarning: string;
  border: string;
};

export const designTokens: Record<ThemePreference, DesignTokenSet> = {
  dark: {
    bgApp: '#0B110D',
    bgCard: '#151D17',
    bgElevated: '#1C271F',
    textPrimary: '#F3F7F1',
    textMuted: '#98A69B',
    accentPrimary: '#71B879',
    statusIncome: '#72C58A',
    statusExpense: '#ED8278',
    statusWarning: '#E8C36E',
    border: '#29382D',
  },
  light: {
    bgApp: '#F4F7F3',
    bgCard: '#FFFFFF',
    bgElevated: '#EAF0EA',
    textPrimary: '#18231B',
    textMuted: '#68766B',
    accentPrimary: '#3F8D50',
    statusIncome: '#2F8C4B',
    statusExpense: '#C94D47',
    statusWarning: '#A87516',
    border: '#DCE5DC',
  },
};

export function getDesignTokens(preference: ThemePreference): DesignTokenSet {
  return designTokens[preference];
}
