export type ResolvedTheme = 'dark' | 'light';
export type ThemePreference = ResolvedTheme | 'system';
export type ThemePalette = 'forest' | 'ocean' | 'warm' | 'pink';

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

export const themePalettes: Record<ThemePalette, Record<ResolvedTheme, DesignTokenSet>> = {
  forest: {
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
  },
  ocean: {
    dark: {
      bgApp: '#09151B',
      bgCard: '#11232B',
      bgElevated: '#19313B',
      textPrimary: '#F0F7FA',
      textMuted: '#98ADB5',
      accentPrimary: '#62B8C6',
      statusIncome: '#72C99B',
      statusExpense: '#EF8580',
      statusWarning: '#E8C36E',
      border: '#29434C',
    },
    light: {
      bgApp: '#F1F7F8',
      bgCard: '#FFFFFF',
      bgElevated: '#E3F0F2',
      textPrimary: '#17282E',
      textMuted: '#61777F',
      accentPrimary: '#287E8B',
      statusIncome: '#2F8C5C',
      statusExpense: '#C94D47',
      statusWarning: '#A87516',
      border: '#D5E4E7',
    },
  },
  warm: {
    dark: {
      bgApp: '#17120F',
      bgCard: '#241B16',
      bgElevated: '#30231C',
      textPrimary: '#FAF3EC',
      textMuted: '#B3A194',
      accentPrimary: '#D9A36D',
      statusIncome: '#83C28A',
      statusExpense: '#E98272',
      statusWarning: '#E9C36F',
      border: '#44352A',
    },
    light: {
      bgApp: '#FAF5EF',
      bgCard: '#FFFFFF',
      bgElevated: '#F2E8DC',
      textPrimary: '#2B211A',
      textMuted: '#78695C',
      accentPrimary: '#A7652F',
      statusIncome: '#38834B',
      statusExpense: '#C94D47',
      statusWarning: '#A87516',
      border: '#E7D9C9',
    },
  },
  pink: {
    dark: {
      bgApp: '#0D090B',
      bgCard: '#171014',
      bgElevated: 'rgba(236, 72, 153, 0.14)',
      textPrimary: '#FDF2F8',
      textMuted: '#C4A1B3',
      accentPrimary: '#EC4899',
      statusIncome: '#72C58A',
      statusExpense: '#F87171',
      statusWarning: '#E8C36E',
      border: '#831843',
    },
    light: {
      bgApp: '#FFF5F8',
      bgCard: '#FFFFFF',
      bgElevated: '#FCE7F3',
      textPrimary: '#2D1020',
      textMuted: '#7E5469',
      accentPrimary: '#EC4899',
      statusIncome: '#2F8C4B',
      statusExpense: '#C94D47',
      statusWarning: '#A87516',
      border: '#F9A8D4',
    },
  },
};

export const designTokens = themePalettes.forest;

export function getDesignTokens(
  preference: ResolvedTheme,
  palette: ThemePalette = 'forest'
): DesignTokenSet {
  return themePalettes[palette][preference];
}
